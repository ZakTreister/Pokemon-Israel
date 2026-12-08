import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import {createHash} from 'node:crypto';
import {ExternalRegistration} from '../models/registrationIntegrationModel.js';
import ClubParticipantRemoval from '../models/clubParticipantRemovalModel.js';
import {withRegistrationLock} from '../services/registrationSync.js';
import Tournament from '../models/tournamentModel.js';
import Player from '../models/playerModel.js';
import User from '../models/userModel.js';
import { clubRegistrationOpen, isClubTournament, isTournamentDay } from '../../shared/tournamentDomain.js';
import { notifyTournament } from '../services/tournamentLive.js';
import {lateRoundChoice,planLateClubArrival} from '../services/lateClubArrival.js';

function fail(statusCode, message, code) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (code) error.code = code;
  throw error;
}
const isId = value => typeof value === 'string' &&
  /^[a-f0-9]{24}$/i.test(value) && mongoose.isValidObjectId(value);

async function getClub(id,session=null) {
  if (!isId(id)) fail(404, 'טורניר לא נמצא');
  const tournament = await Tournament.findById(id).session(session);
  if (!tournament) fail(404, 'טורניר לא נמצא');
  if (!isClubTournament(tournament)) fail(409, 'ניהול משתתפי חוגים בלבד');
  return tournament;
}

// Legacy User signups and Player signups are one logical list in the UI.
// Neither route nor source is part of a child's displayed identity.
async function registeredRoster(tournament,session=null) {
  const userIds = tournament.participants.map(entry => String(entry.user));
  const users = await User.find({ _id: { $in: userIds } })
    .select('name username player role').session(session);
  const userById = new Map(users.map(user => [String(user._id), user]));
  const reverseLinks = await Player.find({ user: { $in: userIds } })
    .select('firstName lastName city user playerType').session(session);
  const reverseByUser = new Map(reverseLinks.map(p => [String(p.user), p]));
  const playerIds = [
    ...tournament.clubRegistrations.map(entry => entry.player),
    ...users.map(user => user.player).filter(Boolean),
  ];
  const players = await Player.find({ _id: { $in: playerIds } })
    .select('firstName lastName city playerType user').session(session);
  const byPlayerId = new Map([...players, ...reverseLinks].map(p => [String(p._id), p]));
  const registered = tournament.participants.map(entry => {
    const user = userById.get(String(entry.user));
    const linkedPlayer = (user?.player && byPlayerId.get(String(user.player))) ||
      reverseByUser.get(String(entry.user));
    return {
      key: 'user:' + entry.user, source: 'user', registrationId: String(entry.user),
      playerId: linkedPlayer ? String(linkedPlayer._id) : null,
      name: linkedPlayer ? (linkedPlayer.firstName + ' ' + linkedPlayer.lastName).trim() :
        (user?.name || user?.username || 'משתתף ישן ללא שחקן מקושר'),
      city: linkedPlayer?.city || '',
      registeredAt: entry.registeredAt,
      checkedInAt: entry.checkedInAt || null,
      needsPlayerLink: !linkedPlayer,
    };
  });
  for (const entry of tournament.clubRegistrations) {
    const player = byPlayerId.get(String(entry.player));
    registered.push({
      key: 'player:' + entry.player, source: 'player', registrationId: String(entry.player),
      playerId: String(entry.player),
      name: player ? (player.firstName + ' ' + player.lastName).trim() : entry.nameSnapshot,
      city: player?.city || entry.citySnapshot || '',
      registeredAt: entry.registeredAt,
      checkedInAt: entry.checkedInAt || null,
      needsPlayerLink: false,
    });
  }
  registered.sort((a, b) => new Date(a.registeredAt) - new Date(b.registeredAt));
  const registeredPlayerIds = new Set(registered.map(row => row.playerId).filter(Boolean));
  return { registered, registeredPlayerIds };
}

// Registration may open in advance, but attendance can only be recorded on the event day.
export function assertClubEventDay(t, now = new Date()) {
  if (!isTournamentDay(t.date, now)) {
    const date = new Date(t.date);
    const display = Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('he-IL', {timeZone:'Asia/Jerusalem',day:'numeric',month:'numeric',year:'numeric'}).format(date) : 'תאריך לא תקין';
    fail(409, 'ניתן לסמן הגעה רק ביום הטורניר ('+display+'). ההגעה לא סומנה.', 'CHECK_IN_WRONG_DAY');
  }
}
const lateAddOpen = t => isTournamentDay(t.date) && t.status === 'upcoming' && t.phase === 'running' && t.source === 'live' && t.engineVersion === 'swiss-v1';
const lateCheckInOpen = t => t.requireCheckIn && lateAddOpen(t);

// Shared pairing and participant changes for both registered and walk-in late arrivals.
function lateParticipantUpdates(req,tournament,playerId,name,city){
  const choice=req.body.lateRound??'next';
  if(!['current','next'].includes(choice))fail(400,'בחירת סבב לא תקינה');
  const latest=tournament.rounds.at(-1);
  if(choice==='current' && req.body.expectedRoundNumber!==latest?.number)
    fail(409,'הסבב השתנה. רעננו ובחרו שוב','STALE_ROUND');
  const id=String(playerId);
  const existing=tournament.playerParticipants.some(row=>String(row.player)===id);
  const nextIds=tournament.nextRoundParticipantIds??tournament.playerParticipants.map(row=>row.player);
  const set={nextRoundParticipantIds:[...new Set([...nextIds.map(String),id])]};
  if(!existing)set.currentParticipants=tournament.playerParticipants.length+1;
  const plan=planLateClubArrival(latest?.toObject(),playerId,choice);
  if(plan.matches)set['rounds.'+(tournament.rounds.length-1)+'.matches']=plan.matches;
  const push=existing?{}:{playerParticipants:{player:playerId,nameSnapshot:name,citySnapshot:city}};
  return {set,push,placement:plan.placement};
}

// Admit a registered player without redrawing any existing matches.
async function admitLateArrival(req, tournament, person) {
  if (!person.playerId) fail(409, 'יש לשייך את המשתתף לפרופיל שחקן לפני קליטה');
  const { registered } = await registeredRoster(tournament);
  if (registered.filter(row => row.playerId === person.playerId).length !== 1)
    fail(409, 'קיימים רישומים כפולים לשחקן');
  const player = await Player.findOne({_id:person.playerId,isActive:true,playerType:{$in:['quarterly','team']}});
  if (!player) fail(409, 'ניתן לצרף רק שחקן פעיל');
  const [path,identity] = rosterPath(person);
  const plan=lateParticipantUpdates(req,tournament,player._id,person.name,person.city);
  const set = {...plan.set,[path+'.$.checkedInAt']:new Date(),[path+'.$.checkedInBy']:req.user._id};
  const updated = await Tournament.findOneAndUpdate({_id:tournament._id,revision:tournament.revision,status:'upcoming',phase:'running',engineVersion:'swiss-v1',source:'live',requireCheckIn:true,[path+'.'+identity]:person.registrationId}, {
    $set:set,$inc:{revision:1,__v:1},
    ...(Object.keys(plan.push).length?{$push:plan.push}:{}),
  },{new:true,runValidators:true});
  if (!updated) fail(409, 'הטורניר השתנה. יש לרענן ולנסות שוב','STALE_REVISION');
  notifyTournament(req,updated);
  return {updated,placement:plan.placement};
}

export const getClubParticipants = asyncHandler(async (req, res) => {
  const tournament = await getClub(req.params.id);
  const { registered, registeredPlayerIds } = await registeredRoster(tournament);
  const removed=await ClubParticipantRemoval.find({tournamentId:tournament._id,restoredAt:null}).select('source registrationId playerId name city registeredAt removedAt').sort({removedAt:-1}).lean();
  const staffUsers = await User.find({ role: { $in: ['admin', 'judge'] } })
    .select('_id player');
  const excludedUsers = new Set(staffUsers.map(user => String(user._id)));
  const excludedPlayerIds = new Set(staffUsers.map(user => user.player ? String(user.player) : null).filter(Boolean));
  const availablePlayers = await Player.find({
    playerType: { $in: ['quarterly', 'team'] }, isActive: true,
    _id: { $nin: [...registeredPlayerIds, ...excludedPlayerIds, ...removed.map(row=>row.playerId).filter(Boolean)] },
  }).select('firstName lastName city user').sort({ firstName: 1, lastName: 1, _id: 1 });
  res.set('Cache-Control', 'no-store');
  res.json({
    registered,
    removed:removed.map(row=>({id:String(row._id),source:row.source,registrationId:String(row.registrationId),playerId:row.playerId?String(row.playerId):null,name:row.name,city:row.city,removedAt:row.removedAt})),
    requireCheckIn: !!tournament.requireCheckIn,
    isEventDay: isTournamentDay(tournament.date),
    available: (clubRegistrationOpen(tournament)||lateAddOpen(tournament)) ? availablePlayers
      .filter(player => !player.user || !excludedUsers.has(String(player.user)))
      .map(player => ({
        id: String(player._id),
        name: (player.firstName + ' ' + player.lastName).trim(),
        city: player.city || '',
      })) : [],
    canAdd: clubRegistrationOpen(tournament),
    canLateCheckIn: lateCheckInOpen(tournament),
    canLateAdd: lateAddOpen(tournament),
    lateCurrentRound: lateAddOpen(tournament)?lateRoundChoice(tournament.rounds.at(-1)):null,
  });
});

export const addClubParticipant = asyncHandler(async (req, res) => {
  const tournament = await getClub(req.params.id);
  const now=new Date();
  const late=lateAddOpen(tournament);
  if (!clubRegistrationOpen(tournament,now)&&!late) fail(409, 'ההרשמה לטורניר נסגרה');
  const { playerId } = req.body;
  // Staff walk-ins on the event day arrive immediately; advance signups do not.
  const arrived=isTournamentDay(tournament.date,now);
  if (!isId(playerId)) fail(400, 'מזהה שחקן לא תקין');
  const player = await Player.findById(playerId);
  if (!player || !player.isActive || !['quarterly', 'team'].includes(player.playerType))
    fail(409, 'ניתן להוסיף רק שחקן פעיל');
  const linkedUsers = await User.find({
    $or: [{ player: player._id }, ...(player.user ? [{ _id: player.user }] : [])],
  }).select('_id role');
  if (linkedUsers.some(user => ['admin', 'judge'].includes(user.role)))
    fail(409, 'לא ניתן לרשום אנשי צוות כשחקנים');
  if(await ClubParticipantRemoval.exists({tournamentId:tournament._id,restoredAt:null,$or:[{playerId:player._id},{source:'user',registrationId:{$in:linkedUsers.map(user=>user._id)}}]}))
    fail(409,'השחקן הוסר ידנית. יש לשחזר אותו מרשימת המשתתפים שהוסרו','MANUALLY_REMOVED');
  if (tournament.clubRegistrations.some(entry => String(entry.player) === playerId) ||
      tournament.participants.some(entry => linkedUsers.some(user => String(user._id) === String(entry.user))))
    fail(409, 'השחקן כבר רשום לטורניר', 'ALREADY_REGISTERED');
  if(late){
    const {registered}=await registeredRoster(tournament);
    if(registered.some(row=>row.playerId===String(player._id)))fail(409,'השחקן כבר רשום לטורניר','ALREADY_REGISTERED');
    const name=(player.firstName+' '+player.lastName).trim();
    const city=player.city||'';
    const plan=lateParticipantUpdates(req,tournament,player._id,name,city);
    const updated=await Tournament.findOneAndUpdate({
      _id:tournament._id,revision:tournament.revision,type:{$in:[null,'quarterly']},status:'upcoming',phase:'running',engineVersion:'swiss-v1',source:'live',
      'clubRegistrations.player':{$ne:player._id},'participants.user':{$nin:linkedUsers.map(user=>user._id)},
    },{$set:plan.set,$push:{...plan.push,clubRegistrations:{player:player._id,nameSnapshot:name,citySnapshot:city,registeredAt:now,checkedInAt:now,checkedInBy:req.user._id}},$inc:{revision:1,__v:1}},{new:true,runValidators:true});
    if(!updated)fail(409,'הטורניר השתנה. יש לרענן ולנסות שוב','STALE_REVISION');
    notifyTournament(req,updated);
    return res.status(201).json({message:'השחקן צורף לטורניר',arrived:true,lateArrival:true,placement:plan.placement});
  }
  const updated = await Tournament.findOneAndUpdate({
    _id: tournament._id, revision: tournament.revision,
    type: { $in: [null, 'quarterly'] },
    engineVersion: { $ne: 'swiss-v1' }, phase: { $nin: ['running', 'completed'] },
    status: 'upcoming',
    'clubRegistrations.player': { $ne: player._id },
    'participants.user': { $nin: linkedUsers.map(user => user._id) },
  }, {
    $push: { clubRegistrations: {
      player: player._id,
      nameSnapshot: (player.firstName + ' ' + player.lastName).trim(),
      citySnapshot: player.city || '', registeredAt: now,
      checkedInAt: arrived?now:null, checkedInBy: arrived?req.user._id:null,
    } },
    $inc: { currentParticipants: 1, revision: 1, __v: 1 },
  }, { new: true, runValidators: true });
  if (!updated) fail(409, 'רשימת המשתתפים השתנתה. רעננו ונסו שוב', 'STALE_REVISION');
  notifyTournament(req, updated);
  res.status(201).json({ message: 'השחקן צורף לטורניר',arrived });
});

// Serialize staff membership changes with import and email jobs, and commit roster,
// audit history and external ledger together. No mail is sent by either action.
export const removeClubParticipant = asyncHandler(async (req,res)=>{
  const {source,registrationId}=req.params;
  if(!isId(registrationId)||!['user','player'].includes(source))fail(400,'מזהה רישום לא תקין');
  const updated=await withRegistrationLock(()=>mongoose.connection.transaction(async session=>{
    const tournament=await getClub(req.params.id,session);
    if(!clubRegistrationOpen(tournament))fail(409,'לא ניתן להסיר משתתפים לאחר תחילת הטורניר');
    const {registered}=await registeredRoster(tournament,session);
    const person=registered.find(row=>row.source===source&&row.registrationId===registrationId);
    if(!person)fail(404,'משתתף לא נמצא בטורניר');
    const path=source==='user'?'participants':'clubRegistrations',identity=source==='user'?'user':'player';
    const now=new Date();
    const result=await Tournament.findOneAndUpdate({
      _id:tournament._id,revision:tournament.revision,status:'upcoming',engineVersion:{$ne:'swiss-v1'},phase:{$nin:['running','completed']},
      [path+'.'+identity]:registrationId,
    },{$pull:{[path]:{[identity]:registrationId}},$inc:{currentParticipants:-1,revision:1,__v:1}},
    {new:true,runValidators:true,session});
    if(!result)fail(409,'רשימת המשתתפים השתנתה. יש לנסות שוב','STALE_REVISION');
    await ClubParticipantRemoval.create([{tournamentId:tournament._id,source,registrationId,playerId:person.playerId,name:person.name||'משתתף ללא שם',city:person.city,registeredAt:person.registeredAt,removedAt:now,removedBy:req.user._id}],{session});
    if(person.playerId)await ExternalRegistration.updateMany({tournamentId:tournament._id,playerId:person.playerId,state:'registered'},{$set:{state:'removed',removedAt:now,removedBy:req.user._id},$unset:{restoredAt:1,restoredBy:1}},{session});
    return result;
  }));
  notifyTournament(req,updated);res.json({message:'המשתתף הוסר מהטורניר'});
});

export const restoreClubParticipant=asyncHandler(async(req,res)=>{
  if(!isId(req.params.removalId))fail(400,'מזהה הסרה לא תקין');
  const updated=await withRegistrationLock(()=>mongoose.connection.transaction(async session=>{
    const tournament=await getClub(req.params.id,session);
    if(!clubRegistrationOpen(tournament))fail(409,'לא ניתן לשחזר משתתפים לאחר תחילת הטורניר');
    const removal=await ClubParticipantRemoval.findOne({_id:req.params.removalId,tournamentId:tournament._id,restoredAt:null}).session(session);
    if(!removal)fail(404,'רישום שהוסר לא נמצא או שכבר שוחזר');
    let playerId=removal.playerId;
    if(removal.source==='user'){
      const user=await User.findById(removal.registrationId).select('role player').session(session);
      if(!user||['admin','judge'].includes(user.role))fail(409,'המשתתף אינו כשיר לרישום');
      if(!playerId)playerId=user.player||(await Player.findOne({user:user._id}).select('_id').session(session))?._id;
    }
    if(playerId){
      const player=await Player.findById(playerId).session(session);
      if(!player||!player.isActive||!['quarterly','team'].includes(player.playerType))fail(409,'ניתן לשחזר רק שחקן פעיל');
      const linked=await User.find({$or:[{player:player._id},...(player.user?[{_id:player.user}]:[])]}).select('role').session(session);
      if(linked.some(u=>['admin','judge'].includes(u.role)))fail(409,'לא ניתן לרשום אנשי צוות כשחקנים');
    }
    const {registered}=await registeredRoster(tournament,session);
    if(registered.some(row=>(playerId&&String(row.playerId)===String(playerId))||(row.source===removal.source&&row.registrationId===String(removal.registrationId))))
      fail(409,'השחקן כבר רשום לטורניר','ALREADY_REGISTERED');
    const path=removal.source==='user'?'participants':'clubRegistrations';
    const entry=removal.source==='user'?{user:removal.registrationId}:{player:removal.registrationId,nameSnapshot:removal.name,citySnapshot:removal.city};
    const result=await Tournament.findOneAndUpdate({_id:tournament._id,revision:tournament.revision,status:'upcoming',engineVersion:{$ne:'swiss-v1'},phase:{$nin:['running','completed']}},{
      $push:{[path]:{...entry,registeredAt:removal.registeredAt||new Date(),checkedInAt:null,checkedInBy:null}},$inc:{currentParticipants:1,revision:1,__v:1}
    },{new:true,runValidators:true,session});
    if(!result)fail(409,'רשימת המשתתפים השתנתה. יש לנסות שוב','STALE_REVISION');
    const now=new Date();
    removal.restoredAt=now;removal.restoredBy=req.user._id;await removal.save({session});
    if(playerId)await ExternalRegistration.updateMany({tournamentId:tournament._id,playerId,state:'removed'},{$set:{state:'registered',restoredAt:now,restoredBy:req.user._id}},{session});
    return result;
  }));
  notifyTournament(req,updated);res.json({message:'המשתתף שוחזר לטורניר'});
});

export const setClubCheckIn = asyncHandler(async (req,res)=>{
  const tournament=await getClub(req.params.id);
  const {source,registrationId}=req.params;
  if(!isId(registrationId)||!['user','player'].includes(source)||typeof req.body.arrived!=='boolean') fail(400,'נתוני הגעה לא תקינים');
  // Allow removing an erroneous advance check-in while registration is open.
  if (req.body.arrived) assertClubEventDay(tournament);
  if (lateCheckInOpen(tournament) && req.body.arrived) {
    const {registered}=await registeredRoster(tournament);
    const person=registered.find(row=>row.source===source&&row.registrationId===registrationId);
    if(!person)fail(404,'משתתף לא נמצא בטורניר');
    if(person.checkedInAt)return res.json({ok:true,alreadyArrived:true});
    const {placement}=await admitLateArrival(req,tournament,person);
    return res.json({ok:true,lateArrival:true,placement});
  }
  if(!clubRegistrationOpen(tournament)) fail(409,'לא ניתן לשנות נוכחות לאחר תחילת הטורניר');
  const path=source==='user'?'participants':'clubRegistrations';
  const identity=source==='user'?'user':'player';
  const updated=await Tournament.findOneAndUpdate({_id:tournament._id,revision:tournament.revision,status:'upcoming',engineVersion:{$ne:'swiss-v1'},phase:{$nin:['running','completed']},[path+'.'+identity]:registrationId},{
    $set:{[path+'.$.checkedInAt']:req.body.arrived?new Date():null,[path+'.$.checkedInBy']:req.body.arrived?req.user._id:null},
    $inc:{revision:1,__v:1},
  },{new:true,runValidators:true});
  if(!updated)fail(409,'הרשימה השתנתה. יש לנסות שוב');
  notifyTournament(req,updated);res.json({ok:true});
});

// The token identifies the current registration independently of any originating page.
async function findTicket(token,session=null){
  const code=typeof token==='string'?token.trim().toUpperCase():'';
  if(!/^CS:[A-F0-9]{32}$/.test(code))fail(400,'כרטיס כניסה אינו תקין');
  const records=await ExternalRegistration.find({ticketHash:createHash('sha256').update(code).digest('hex'),state:'registered'}).limit(2).session(session);
  if(records.length!==1)fail(404,'כרטיס כניסה לא נמצא או שאינו פעיל');
  return records[0];
}
const rosterPath=person=>person.source==='user'?['participants','user']:['clubRegistrations','player'];
const openRevision=t=>({_id:t._id,revision:t.revision,status:'upcoming',engineVersion:{$ne:'swiss-v1'},phase:{$nin:['running','completed']}});
export function canTransferTicket(from,to,now=new Date()){
  return String(from._id)!==String(to._id)&&isTournamentDay(from.date,now)&&isTournamentDay(to.date,now)&&clubRegistrationOpen(from,now)&&clubRegistrationOpen(to,now);
}
async function ticketPerson(record,tournament,session=null){
  const {registered}=await registeredRoster(tournament,session);
  const matches=registered.filter(r=>r.playerId&&String(r.playerId)===String(record.playerId));
  if(matches.length!==1)fail(409,'המשתתף אינו רשום באופן חד-משמעי לטורניר');
  return matches[0];
}
async function ticketResult(tournament,person,alreadyArrived,extra={}){
  const {registered}=await registeredRoster(tournament);
  // Use an Israel calendar-day comparison, not UTC midnight.
  const date=new Date(tournament.date);
  const candidates=await Tournament.find({type:{$in:[null,'quarterly']},status:'upcoming',engineVersion:{$ne:'swiss-v1'},phase:{$nin:['running','completed']},date:{$gte:new Date(+date-86400000),$lte:new Date(+date+86400000)}}).select('title date location type status phase engineVersion requireCheckIn').lean();
  return {ok:true,alreadyArrived,name:person.name,city:person.city,tournamentId:String(tournament._id),tournamentTitle:tournament.title,
    registered:registered.length,arrived:registered.filter(r=>r.checkedInAt).length,
    lateArrival:lateCheckInOpen(tournament)&&!alreadyArrived,
    ...extra,
    alternatives:candidates.filter(t=>canTransferTicket(tournament,t)).map(t=>({id:String(t._id),title:t.title,location:t.location||'',date:t.date,requireCheckIn:!!t.requireCheckIn}))};
}
export const checkInTicket=asyncHandler(async(req,res)=>{
  const record=await findTicket(req.body.token);
  const tournament=await getClub(String(record.tournamentId));
  assertClubEventDay(tournament);
  if(!tournament.requireCheckIn||(!clubRegistrationOpen(tournament)&&!lateCheckInOpen(tournament)))fail(409,'אין אפשרות לסמן הגעה לטורניר זה כעת');
  const person=await ticketPerson(record,tournament);
  const alreadyArrived=!!person.checkedInAt;
  let updated=tournament,extra={};
  if(!alreadyArrived&&lateCheckInOpen(tournament)){
    const currentRound=lateRoundChoice(tournament.rounds.at(-1));
    if(req.body.chooseLateRound===true&&req.body.lateRound===undefined&&currentRound){
      res.set('Cache-Control','no-store');
      return res.json(await ticketResult(tournament,person,false,{choiceRequired:true,currentRound}));
    }
    const result=await admitLateArrival(req,tournament,person);
    updated=result.updated;extra={placement:result.placement};
  }else if(!alreadyArrived){
    const [path,identity]=rosterPath(person);
    updated=await Tournament.findOneAndUpdate({...openRevision(tournament),[path+'.'+identity]:person.registrationId},{
      $set:{[path+'.$.checkedInAt']:new Date(),[path+'.$.checkedInBy']:req.user._id},$inc:{revision:1,__v:1},
    },{new:true,runValidators:true});
    if(!updated)fail(409,'הרשימה השתנתה. יש לסרוק שוב');
    notifyTournament(req,updated);
  }
  res.set('Cache-Control','no-store');
  res.json(await ticketResult(updated,person,alreadyArrived,extra));
});
export const transferTicket=asyncHandler(async(req,res)=>{
  const {token,targetTournamentId,expectedTournamentId}=req.body;
  if(!isId(targetTournamentId)||!isId(expectedTournamentId))fail(400,'מזהה טורניר אינו תקין');
  const result=await withRegistrationLock(()=>mongoose.connection.transaction(async session=>{
    const record=await findTicket(token,session);
    if(String(record.tournamentId)!==expectedTournamentId)fail(409,'שיוך הכרטיס השתנה. יש לסרוק שוב');
    const from=await getClub(String(record.tournamentId),session);
    const to=await getClub(targetTournamentId,session);
    assertClubEventDay(from);
    assertClubEventDay(to);
    if(!canTransferTicket(from,to))fail(409,'ניתן להעביר רק בין טורנירי חוגים פתוחים באותו יום');
    const person=await ticketPerson(record,from,session);
    if(!person.checkedInAt)fail(409,'יש לסמן הגעה לפני העברה');
    const player=await Player.findById(record.playerId).session(session);
    if(!player?.isActive)fail(409,'ניתן להעביר רק שחקן פעיל');
    const linked=await User.find({$or:[{player:player._id},...(player.user?[{_id:player.user}]:[])]}).select('_id role').session(session);
    if(linked.some(u=>['admin','judge'].includes(u.role)))fail(409,'לא ניתן לרשום אנשי צוות כשחקנים');
    if(await ClubParticipantRemoval.exists({tournamentId:to._id,restoredAt:null,$or:[{playerId:player._id},{source:'user',registrationId:{$in:linked.map(u=>u._id)}}]}).session(session))fail(409,'השחקן הוסר ידנית מהטורניר המבוקש; יש לשחזר אותו תחילה');
    const {registered:targetRoster}=await registeredRoster(to,session);
    if(targetRoster.some(r=>String(r.playerId)===String(player._id)))fail(409,'השחקן כבר רשום לטורניר המבוקש; אין לבצע רישום כפול');
    const [path,identity]=rosterPath(person);
    const now=new Date();
    const source=await Tournament.findOneAndUpdate({...openRevision(from),[path+'.'+identity]:person.registrationId},
      {$pull:{[path]:{[identity]:person.registrationId}},$inc:{currentParticipants:-1,revision:1,__v:1}},{new:true,runValidators:true,session});
    if(!source)fail(409,'רשימת המשתתפים השתנתה. יש לסרוק שוב');
    const entry=person.source==='user'?{user:person.registrationId}:{player:player._id,nameSnapshot:person.name,citySnapshot:person.city};
    const destination=await Tournament.findOneAndUpdate({...openRevision(to),'clubRegistrations.player':{$ne:player._id},'participants.user':{$nin:linked.map(u=>u._id)}},
      {$set:{requireCheckIn:true},$push:{[path]:{...entry,registeredAt:person.registeredAt||now,checkedInAt:now,checkedInBy:req.user._id}},$inc:{currentParticipants:1,revision:1,__v:1}},{new:true,runValidators:true,session});
    if(!destination)fail(409,'רשימת המשתתפים השתנתה. יש לסרוק שוב');
    // All issued tickets for this roster identity continue to point at the new roster.
    const records=await ExternalRegistration.find({tournamentId:from._id,playerId:player._id,state:'registered'}).session(session);
    for(const item of records){
      item.sourceTournamentId=item.sourceTournamentId||from._id;
      item.tournamentId=to._id;
      item.transfers.push({from:from._id,to:to._id,at:now,by:req.user._id});
      await item.save({session});
    }
    return {source,destination,person};
  }));
  notifyTournament(req,result.source);notifyTournament(req,result.destination);
  res.set('Cache-Control','no-store');
  res.json(await ticketResult(result.destination,result.person,false));
});
