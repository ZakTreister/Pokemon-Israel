import mongoose from 'mongoose';
import asyncHandler from 'express-async-handler';
import Tournament from '../models/tournamentModel.js';
import { changeRoundTimer, readRoundTimer, changeSharedRoundTimers } from '../services/roundTimer.js';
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

/** Update all selected current round clocks in one transaction; no partial timer starts. */
export const updateSharedClubTimer=asyncHandler(async(req,res)=>{
 const {targets,action,durationSeconds}=req.body;
 if(!Array.isArray(targets)||targets.length<1||targets.length>4||
   targets.some(t=>!t||!validId(t.id)||!Number.isInteger(t.roundNumber)||t.roundNumber<1||!Number.isInteger(t.expectedTimerVersion)||t.expectedTimerVersion<0)||
   new Set(targets.map(t=>t.id.toLowerCase())).size!==targets.length)fail(400,'יש לבחור טורנירים וסבבים תקינים');
 const updated=await mongoose.connection.transaction(async session=>{
   const rows=[];
   for(const target of targets){
     const tournament=await Tournament.findOne({_id:target.id,type:'quarterly',engineVersion:'swiss-v1',source:'live',phase:'running',status:'upcoming'}).session(session);
     const index=(tournament?.rounds.length??0)-1;
     if(!tournament||index<0||tournament.rounds[index].number!==target.roundNumber)fail(409,'אחד הסבבים השתנה. יש לרענן את המסך');
     const stored=tournament.roundTimers?.get(String(target.roundNumber));
     const timer=readRoundTimer(stored);
     if(timer.version!==target.expectedTimerVersion)fail(409,'אחד הטיימרים השתנה. יש לרענן את המסך');
     rows.push({tournament,index,number:target.roundNumber,stored,timer});
   }
   const now=new Date();
   let next;
   try{next=changeSharedRoundTimers(rows.map(row=>row.timer),action,durationSeconds,now);}
   catch(error){fail(400,error.message);}
   const results=[];
   for(const [i,row] of rows.entries()){
     const {tournament,index,number,stored}=row;
     const timerPath='roundTimers.'+number;
     const saved=await Tournament.findOneAndUpdate({_id:tournament._id,type:'quarterly',source:'live',engineVersion:'swiss-v1',phase:'running',status:'upcoming',
       ['rounds.'+index+'.number']:number,['rounds.'+(index+1)]:{$exists:false},
       [timerPath+'.version']:stored?.version==null?{$exists:false}:stored.version},
       {$set:{[timerPath]:next[i]}},{new:true,runValidators:true,session});
     if(!saved)fail(409,'אחד הסבבים או הטיימרים השתנה. יש לרענן את המסך');
     results.push({tournament:saved,number});
   }
   return results;
 });
 const now=new Date();
 const result=updated.map(({tournament,number})=>{
   const payload=dto(number,tournament.roundTimers?.get(String(number)),now);
   notifyRoundTimer(req,tournament,payload);
   return {id:tournament.id,...payload};
 });
 res.json(result);
});
