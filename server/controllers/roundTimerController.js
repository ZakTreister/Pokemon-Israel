import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import { publicTournament } from '../services/publicTournament.js';
import Tournament from '../models/tournamentModel.js';
import { changeRoundTimer, readRoundTimer, changePresentationTimers } from '../services/roundTimer.js';
import { notifyRoundTimer } from '../services/tournamentLive.js';

const validId = value => typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
const fail = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  throw error;
};

async function loadRound(req) {
  if (!validId(req.params.id)) fail(404, 'הטורניר לא נמצא');
  const tournament = await Tournament.findOne({
    _id: req.params.id,
    type: req.timerType,
    engineVersion: 'swiss-v1',
    source: 'live',
  });
  if (!tournament) fail(404, 'הטורניר לא נמצא');
  const number = Number(req.params.roundNumber);
  if (!Number.isInteger(number) || number < 1) fail(404, 'הסבב לא נמצא');
  const roundIndex = tournament.rounds.findIndex(round => round.number === number);
  if (roundIndex < 0) fail(404, 'הסבב לא נמצא');
  return { tournament, roundIndex, round: tournament.rounds[roundIndex], number };
}

const dto = (number, timer, now) => ({
  roundNumber: number,
  timer: readRoundTimer(timer),
  serverTime: now.toISOString(),
});

export const getRoundTimer = asyncHandler(async (req, res) => {
  const { tournament, number } = await loadRound(req);
  res.json(dto(number, tournament.roundTimers?.get(String(number)), new Date()));
});

export const updateRoundTimer = asyncHandler(async (req, res) => {
  const { tournament, roundIndex, number } = await loadRound(req);
  if (tournament.phase !== 'running' || tournament.status !== 'upcoming' ||
      roundIndex !== tournament.rounds.length - 1)
    fail(409, 'ניתן להפעיל טיימר רק בסבב הפעיל האחרון');

  const storedTimer = tournament.roundTimers?.get(String(number));
  const current = readRoundTimer(storedTimer);
  if (!Number.isInteger(req.body.expectedTimerVersion) ||
      req.body.expectedTimerVersion !== current.version)
    fail(409, 'הטיימר עודכן ממכשיר אחר. יש לרענן את הטיימר');

  const now = new Date();
  let next;
  try {
    next = changeRoundTimer(current, req.body.action, req.body.durationSeconds, now);
  } catch (error) {
    fail(400, error.message);
  }

  const timerPath = `roundTimers.${number}`;
  const storedVersion = storedTimer?.version;
  const updated = await Tournament.findOneAndUpdate({
    _id: tournament._id,
    type: req.timerType,
    engineVersion: 'swiss-v1',
    source: 'live',
    phase: 'running',
    status: 'upcoming',
    [`rounds.${roundIndex}.number`]: number,
    [`rounds.${roundIndex + 1}`]: { $exists: false },
    [`${timerPath}.version`]: storedVersion == null ? { $exists: false } : storedVersion,
  }, {
    $set: { [timerPath]: next },
    // Timer changes must not invalidate open pairing drafts or independent
    // result saves; timer.version is its own optimistic concurrency guard.
  }, { new: true, runValidators: true });

  if (!updated) fail(409, 'הסבב או הטיימר השתנו במקביל. יש לרענן את העמוד');
  const payload = dto(number, updated.roundTimers?.get(String(number)), new Date());
  notifyRoundTimer(req, updated, payload);
  res.json(payload);
});

const presentationTypes=['quarterly','team_internal','inter_team'];
export const getPresentationTournament=asyncHandler(async(req,res)=>{
  if(!validId(req.params.id))fail(404,'הטורניר לא נמצא');
  const t=await Tournament.findOne({_id:req.params.id,engineVersion:'swiss-v1',source:'live',type:{$in:presentationTypes}});
  if(!t)fail(404,'הטורניר לא נמצא');
  const data=publicTournament(t,true);
  data.rounds=data.rounds.map((round,i)=>({...round,roundId:String(t.rounds[i]._id),
    timer:readRoundTimer(t.roundTimers?.get(String(round.number)))}));
  res.set('Cache-Control','no-store').json(data);
});

export const updatePresentationTimers=asyncHandler(async(req,res)=>{
  const {targets,action,durationSeconds}=req.body;
  if(!Array.isArray(targets)||targets.length<1||targets.length>4||
     targets.some(t=>!t||!validId(t.id)||!validId(t.roundId)||!Number.isInteger(t.roundNumber)||t.roundNumber<1||
       !Number.isInteger(t.expectedTimerVersion)||t.expectedTimerVersion<0)||
     new Set(targets.map(t=>t.id.toLowerCase())).size!==targets.length)fail(400,'בחירת טורנירים לא תקינה');
  const updates=await mongoose.connection.transaction(async session=>{
    const docs=await Tournament.find({_id:{$in:targets.map(t=>t.id)},type:{$in:presentationTypes},
      source:'live',engineVersion:'swiss-v1',phase:'running',status:'upcoming'}).session(session);
    if(docs.length!==targets.length)fail(409,'אחד הטורנירים אינו פעיל');
    if(docs.length>1&&docs.some(t=>t.type!=='quarterly'))fail(400,'שליטה קבוצתית זמינה רק לטורנירי חוגים');
    const selected=targets.map(target=>{
      const tournament=docs.find(t=>String(t._id)===target.id.toLowerCase());
      const round=tournament.rounds.at(-1);
      if(!round||String(round._id)!==target.roundId.toLowerCase()||round.number!==target.roundNumber)fail(409,'אחד הסבבים השתנה. יש לרענן');
      const stored=tournament.roundTimers?.get(String(round.number));
      const timer=readRoundTimer(stored);
      if(timer.version!==target.expectedTimerVersion)fail(409,'אחד הטיימרים השתנה. יש לרענן');
      return {tournament,round,stored,timer};
    });
    const now=new Date();
    let next;
    try{next=changePresentationTimers(selected.map(s=>s.timer),action,durationSeconds,now);}
    catch(error){fail(409,error.message);}
    const saved=[];
    for(let i=0;i<selected.length;i++){
      const {tournament,round,stored}=selected[i];
      const index=tournament.rounds.length-1,path='roundTimers.'+round.number;
      const updated=await Tournament.findOneAndUpdate({_id:tournament._id,status:'upcoming',phase:'running',
        ['rounds.'+index+'._id']:round._id,['rounds.'+(index+1)]:{$exists:false},
        [path+'.version']:stored?.version==null?{$exists:false}:stored.version},
        {$set:{[path]:next[i]}},{new:true,runValidators:true,session});
      if(!updated)fail(409,'אחד הטיימרים השתנה. לא בוצע עדכון קבוצתי');
      saved.push({tournament:updated,payload:dto(round.number,next[i],now)});
    }
    return saved;
  });
  for(const {tournament,payload} of updates)notifyRoundTimer(req,tournament,payload);
  res.json(updates.map(({tournament,payload})=>({id:tournament.id,...payload})));
});
