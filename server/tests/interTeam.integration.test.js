import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connectSocket } from 'socket.io-client';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/userModel.js';
import Team from '../models/teamModel.js';
import Event from '../models/eventModel.js';
import Player from '../models/playerModel.js';
import Tournament from '../models/tournamentModel.js';
import '../models/deckModel.js'; // Required by generic tournament result population
import interTeamRoutes from '../routes/interTeamRoutes.js';
import tournamentRoutes from '../routes/tournamentRoutes.js';
import { notifyTournament, configureTournamentLive } from '../services/tournamentLive.js';
import { errorHandler } from '../middleware/errorMiddleware.js';

const dbName = `inter_team_test_${randomUUID().replaceAll('-', '')}`;
const tokens = {};
let server, io, origin, socket;

async function request(path, method = 'GET', body, role = 'judge') {
  const response = await fetch(`${origin}/api/inter-team${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(role ? { Authorization: `Bearer ${tokens[role]}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  let responseBody;
  try { responseBody = JSON.parse(raw); }
  catch { responseBody = { message: raw }; }
  return { status: response.status, body: responseBody };
}
async function ok(path, method = 'GET', body, role = 'judge', status = 200) {
  const result = await request(path, method, body, role);
  assert.equal(result.status, status, JSON.stringify(result.body));
  return result.body;
}
function delayPromise(ms, description) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error(`Timed out: ${description}`)), ms));
}

before(async () => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  await mongoose.connect(process.env.STAGE_A_TEST_MONGO_URI || 'mongodb://127.0.0.1:27017', {
    dbName,
  });
  await Promise.all([User.init(), Team.init(), Player.init(), Tournament.init()]);
  for (const role of ['admin', 'judge']) {
    const user = await User.create({
      username: `meeting-${role}`, name: `Meeting ${role}`,
      role, password: randomBytes(24).toString('hex'),
    });
    tokens[role] = jwt.sign({ id: user.id }, process.env.JWT_SECRET);
  }
  const app = express();
  app.use(express.json());
  app.use('/api/inter-team', interTeamRoutes);
  app.use('/api/tournaments', tournamentRoutes);
  app.use(errorHandler);
  server = createServer(app);
  io = new Server(server);
  configureTournamentLive(io);
  app.set('io', io);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  socket?.disconnect();
  if (io) await new Promise(resolve => io.close(resolve));
  else if (server) await new Promise(resolve => server.close(resolve));
  if (mongoose.connection.readyState) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

test('end-to-end inter-team API, manual swaps, rotating bench, staff live and closure', { timeout: 25000 }, async () => {
  const admin = await User.findOne({ role:'admin' });
  const judge=await User.findOne({role:'judge'});
  const teams = await Team.create([
    { name:'Alpha Club', createdBy:admin._id, teacher:judge._id },
    { name:'Beta Club', createdBy:admin._id },
  ]);
  const players = [];
  for (const [index, team] of teams.entries()) {
    for (let j = 0; j < (index===0 ? 5 : 3); j++) {
      players.push(await Player.create({
        firstName: `Player${index}${j}`, lastName:'Test', playerType:'team',
        city:'Test City', team:team._id, isActive:true,
      }));
    }
  }
  assert.equal((await request('/', 'POST', {teamIds:teams.map(t=>t.id)},null)).status,401);
  assert.equal((await request('/', 'POST', {teamIds:teams.map(t=>t.id)},'judge')).status,403);
  const event=await Event.create({title:'Official meeting',category:'all_stars',createdBy:admin._id});
  const created = await ok('/', 'POST', { teamIds:teams.map(t=>t.id),eventId:event.id,scheduledDate:new Date(Date.now()+86400000).toISOString() }, 'admin', 201);
  await Tournament.updateOne({_id:created.id},{$set:{date:new Date()}});
  assert.equal(created.phase,'setup');
  assert.equal(created.interTeamSides.length,2);
  assert.equal(created.playerParticipants.length,8,'setup response previews the current roster');
  const storedSetup=await Tournament.findById(created.id);
  assert.equal(storedSetup.playerParticipants.length,0);
  assert.equal(storedSetup.nextRoundParticipantIds,undefined);
  assert.ok((await ok('/active')).some(row=>row.id===created.id && row.phase==='setup'),
    'setup meetings can be reopened from the dashboard');
  assert.equal((await request(`/public/${created.id}`, 'GET', undefined, null)).status,401);

  const first = await ok(`/${created.id}/rounds`, 'POST', {
    expectedRevision: created.revision,
  });
  assert.equal(first.phase,'running');
  assert.equal(first.rounds.length,1);
  assert.equal(first.rounds[0].matches.length,3);
  assert.equal(first.rounds[0].benchPlayerIds.length,2);
  assert.ok((await ok('/active')).some(row=>row.id===created.id&&row.phase==='running'&&row.roundNumber===1),
    'running meetings stay on dashboard');
  assert.ok(first.rounds[0].matches.every(m=>m.player2 && String(m.player1)!==String(m.player2)));

  // Clock begins ready after pairing; timer changes do not invalidate match revisions.
  const timerPath = `/${created.id}/rounds/1/timer`;
  assert.equal((await request(timerPath,'GET',undefined,null)).status,401);
  assert.equal((await request(timerPath,'PUT',{action:'start',expectedTimerVersion:0},null)).status,401);
  const readyTimer = await ok(timerPath);
  assert.equal(readyTimer.timer.status,'ready');
  assert.equal(readyTimer.timer.remainingSeconds,3000);
  assert.equal(readyTimer.timer.version,0);
  const startedTimer = await ok(timerPath,'PUT',{action:'start',expectedTimerVersion:0});
  assert.equal(startedTimer.timer.status,'running');
  assert.equal(startedTimer.timer.version,1);
  assert.ok(startedTimer.timer.startedAt);
  assert.equal((await request(timerPath,'PUT',{action:'pause',expectedTimerVersion:0})).status,409);
  const pausedTimer = await ok(timerPath,'PUT',{action:'pause',expectedTimerVersion:1});
  assert.equal(pausedTimer.timer.status,'paused');
  const configuredTimer = await ok(timerPath,'PUT',{
    action:'configure',expectedTimerVersion:2,durationSeconds:45*60,
  });
  assert.equal(configuredTimer.timer.status,'ready');
  assert.equal(configuredTimer.timer.remainingSeconds,2700);
  assert.equal((await ok(`/${created.id}`)).revision,first.revision,
    'timer commands do not conflict with score/pairing revisions');
  assert.equal((await Tournament.findById(created.id)).roundTimers.get('1').durationSeconds,2700);


  assert.equal((await request(`/public/${created.id}`, 'GET', undefined, null)).status,401);
  assert.equal((await request(`/public/${created.id}`, 'GET', undefined, 'judge')).status,404);
  const publicResponse = await fetch(`${origin}/api/tournaments/${created.id}`);
  assert.equal(publicResponse.status,200);
  const publicDetails = await publicResponse.json();
  assert.equal(publicDetails.rounds[0].matches.length,first.rounds[0].matches.length);
  assert.deepEqual(publicDetails.standings,[]);
  assert.equal(JSON.stringify(publicDetails).includes('enteredBy'),false);

  const firstMatches=first.rounds[0].matches;
  const swapped=firstMatches.map((m,index)=>({
    matchId:m._id,
    table:m.table,
    player1:index===0?String(firstMatches[1].player1):index===1?String(firstMatches[0].player1):String(m.player1),
    player2:String(m.player2),
  }));
  const bad=swapped.map((m,index)=>
    index===0 ? {...m,player2:swapped[1].player1} :
    index===1 ? {...m,player1:swapped[0].player2} : m
  );
  assert.equal((await request(`/${created.id}/rounds/1/pairings`,'PUT',{
    matches:bad,expectedRevision:first.revision,
  })).status,400);
  const edited=await ok(`/${created.id}/rounds/1/pairings`,'PUT',{
    matches:swapped,expectedRevision:first.revision,
  });
  assert.equal(String(edited.rounds[0].matches[0].player1),swapped[0].player1);

  // Admin switches one playing child with a benched child. Judges may still
  // swap table pairings, but cannot change who sits on the bench.
  const playerFromBench=String(edited.rounds[0].benchPlayerIds[0]);
  const playerToBench=String(edited.rounds[0].matches[0].player1);
  const firstBenchSwap=edited.rounds[0].matches.map((match,index)=>({
    matchId:match._id, table:match.table,
    player1:index===0?playerFromBench:String(match.player1),
    player2:String(match.player2),
  }));
  const firstNewBench=edited.rounds[0].benchPlayerIds.map(player=>
    String(player)===playerFromBench?playerToBench:String(player));
  assert.equal((await request(`/${created.id}/rounds/1/pairings`,'PUT',{
    expectedRevision:edited.revision,matches:firstBenchSwap,benchPlayerIds:firstNewBench,
  },'judge')).status,403);
  const invalidBench=[...firstNewBench,firstNewBench[0]];
  assert.equal((await request(`/${created.id}/rounds/1/pairings`,'PUT',{
    expectedRevision:edited.revision,matches:firstBenchSwap,benchPlayerIds:invalidBench,
  },'admin')).status,400);
  const benchEdited=await ok(`/${created.id}/rounds/1/pairings`,'PUT',{
    expectedRevision:edited.revision,matches:firstBenchSwap,benchPlayerIds:firstNewBench,
  },'admin');
  assert.equal(String(benchEdited.rounds[0].matches[0].player1),playerFromBench);
  assert.deepEqual(new Set(benchEdited.rounds[0].benchPlayerIds.map(String)),new Set(firstNewBench));
  assert.equal(benchEdited.rounds[0].matches.flatMap(m=>[String(m.player1),String(m.player2)])
    .some(player=>firstNewBench.includes(player)),false,'bench and tables never overlap');

  const anonymous=connectSocket(origin,{transports:['websocket'],reconnection:false,timeout:5000});
  try {
    const subscribed=new Promise((resolve,reject)=>{
      anonymous.on('connect_error',reject);
      anonymous.on('connect',()=>anonymous.emit('tournament:public:subscribe',created.id,resolve));
    });
    assert.deepEqual(await Promise.race([subscribed,delayPromise(5000,'anonymous subscription')]),{ok:true});
    const timerChanged=new Promise(resolve=>anonymous.once('tournament:public:updated',resolve));
    const liveTimer=await ok(timerPath,'PUT',{action:'start',expectedTimerVersion:3});
    assert.deepEqual(await Promise.race([timerChanged,delayPromise(5000,'public timer update')]),{id:created.id});
    const timerPublic=await (await fetch(`${origin}/api/tournaments/${created.id}`)).json();
    assert.deepEqual(timerPublic.rounds[0].timer,liveTimer.timer);
    assert.ok(timerPublic.serverTime);
    await ok(timerPath,'PUT',{action:'pause',expectedTimerVersion:liveTimer.timer.version});
    const updated = new Promise(resolve => anonymous.once('tournament:public:updated',resolve));
    notifyTournament({app:{get:()=>io}},await Tournament.findById(created.id));
    assert.deepEqual(await Promise.race([updated,delayPromise(5000,'public update')]),{id:created.id});
    const staffDenied = await new Promise(resolve => anonymous.emit('tournament:subscribe',created.id,resolve));
    assert.deepEqual(staffDenied,{ok:false});
  } finally {
    anonymous.disconnect();
  }

  socket=connectSocket(origin,{
    transports:['websocket'],reconnection:false,timeout:5000,
    auth:{token:tokens.judge},
  });
  const subscription=new Promise((resolve,reject)=>{
    socket.on('connect_error',reject);
    socket.on('connect',()=>socket.emit('tournament:subscribe',created.id,ack=>{
      if(ack?.ok)resolve(); else reject(new Error('Authenticated staff subscription rejected'));
    }));
  });
  await Promise.race([subscription,delayPromise(5000,'staff Socket.IO subscription')]);

  let latest=benchEdited;
  for(const [index, match] of latest.rounds[0].matches.entries()) {
    const event=index===0?new Promise((resolve,reject)=>{
      socket.once('tournament:updated',resolve);
      setTimeout(()=>reject(new Error('No staff live event')),5000);
    }):null;
    latest=await ok(`/${created.id}/rounds/1/matches/${match._id}`,'PUT',{
      expectedRevision:latest.revision,
      result:{winner:index===0?'player1':'draw',score1:index===0?2:1,score2:index===0?0:1,drawnGames:0},
    });
    if(event)await event;
  }
  const ranked = await (await fetch(`${origin}/api/tournaments/${created.id}`)).json();
  assert.ok(ranked.standings.length > 0);
  assert.equal(ranked.teamPlayers,true);
  const playedIds=new Set(latest.rounds.flatMap(round=>round.matches.flatMap(match=>[String(match.player1),String(match.player2)])));
  assert.deepEqual(new Set(ranked.standings.map(row=>row.player)),playedIds);
  assert.deepEqual(ranked.standings.map(row=>row.position),ranked.standings.map((_,index)=>index+1));
  assert.deepEqual(ranked.teamScore.map(side=>[side.matchWins,side.matchDraws,side.gameWins]),latest.teamScore.map(side=>[side.matchWins,side.matchDraws,side.gameWins]));
  assert.deepEqual(ranked.teamScore.map(side=>side.name),latest.interTeamSides.map(side=>side.nameSnapshot));
  assert.equal(latest.teamScore[0].matchWins,1);
  assert.equal(latest.teamScore[1].matchWins,0);
  assert.equal(latest.teamScore[0].gameWins,4);

  const second=await ok(`/${created.id}/rounds`,'POST',{
    expectedRevision:latest.revision,
  });
  assert.equal(second.rounds.length,2);
  const firstBench=new Set(benchEdited.rounds[0].benchPlayerIds.map(String));
  assert.ok(second.rounds[1].benchPlayerIds.every(player=>!firstBench.has(String(player))));

  // A manager can override the automatic rotation directly and deliberately
  // keep a child on the bench in consecutive rounds, with no extra approval.
  const recurringBenchPlayer=[...firstBench][0];
  const secondBenchPlayer=String(second.rounds[1].benchPlayerIds[0]);
  const repeatedMatch=second.rounds[1].matches.find(m=>String(m.player1)===recurringBenchPlayer);
  assert.ok(repeatedMatch,'previously benched child should play in round two');
  const repeatedMatches=second.rounds[1].matches.map(match=>({
    matchId:match._id,table:match.table,
    player1:String(match.player1)===recurringBenchPlayer?secondBenchPlayer:String(match.player1),
    player2:String(match.player2),
  }));
  const repeatedBench=second.rounds[1].benchPlayerIds.map(player=>
    String(player)===secondBenchPlayer?recurringBenchPlayer:String(player));
  assert.equal((await request(`/${created.id}/rounds/2/pairings`,'PUT',{
    expectedRevision:second.revision,matches:repeatedMatches,benchPlayerIds:repeatedBench,
  },'judge')).status,403);
  const secondEdited=await ok(`/${created.id}/rounds/2/pairings`,'PUT',{
    expectedRevision:second.revision,matches:repeatedMatches,benchPlayerIds:repeatedBench,
  },'admin');
  assert.ok(secondEdited.rounds[1].manualBenchOverride.repeatedPlayerIds
    .map(String).includes(recurringBenchPlayer));
  assert.equal(String(secondEdited.rounds[1].manualBenchOverride.approvedBy),String(admin._id));
  assert.ok(secondEdited.rounds[1].benchPlayerIds.map(String).includes(recurringBenchPlayer));
  assert.equal((await request(`/${created.id}/rounds/2/pairings`,'PUT',{
    expectedRevision:second.revision,matches:repeatedMatches,benchPlayerIds:repeatedBench,
  },'admin')).status,409,'stale revision must not overwrite a bench decision');
  assert.equal((await request(`/${created.id}/rounds/1/matches/${firstMatches[0]._id}`,'PUT',{
    expectedRevision:secondEdited.revision,
    result:{winner:'draw',score1:1,score2:1,drawnGames:0},
  })).status,409);
  assert.equal((await request(`/${created.id}/close`,'POST',{expectedRevision:secondEdited.revision})).status,409);

  latest=secondEdited;
  for(const match of secondEdited.rounds[1].matches) {
    latest=await ok(`/${created.id}/rounds/2/matches/${match._id}`,'PUT',{
      expectedRevision:latest.revision,
      result:{winner:'player2',score1:1,score2:2,drawnGames:0},
    });
  }
  const done=await ok(`/${created.id}/close`,'POST',{
    expectedRevision:latest.revision,
  });
  assert.equal(done.phase,'completed');
  assert.equal(done.status,'completed');
  assert.equal(done.teamScore[1].matchWins,3);
  assert.equal((await ok('/active')).some(row=>row.id===created.id),false,
    'completed meetings disappear from active dashboard');
  assert.equal((await request(`/${created.id}/rounds`,'POST',{expectedRevision:done.revision})).status,409);
  const completedPublic = await fetch(`${origin}/api/tournaments/${created.id}`);
  assert.equal(completedPublic.status, 200, 'completed results can remain public without live viewing');
  assert.equal((await completedPublic.json()).lifecycle,'completed');
  assert.equal((await request(`/${created.id}`,'GET',undefined,'judge')).body.phase,'completed');
  const formerlyActive=String(done.rounds[0].matches[0].player1);
  await Player.updateOne({_id:formerlyActive},{$set:{isActive:false}});
  const retained=await (await fetch(`${origin}/api/tournaments/${created.id}`)).json();
  assert.ok(retained.standings.some(row=>row.player===formerlyActive),'a child who played retains results regardless of later activation status');
});

test('unchecking a participant saves next-round selection and permits drawing without changing team membership',async()=>{
  const admin=await User.findOne({role:'admin'});
  const teams=await Team.create([{name:'Checkbox Alpha',createdBy:admin._id},{name:'Checkbox Beta',createdBy:admin._id}]);
  const players=await Player.create(teams.flatMap(team=>Array.from({length:3},(_,index)=>({
    firstName:`Checkbox${index}`,lastName:team.name,playerType:'team',city:'Test',team:team._id,isActive:true,
  }))));
  const event=await Event.create({title:'Checkbox meeting',category:'all_stars',createdBy:admin._id});
  let doc=await ok('/','POST',{teamIds:teams.map(team=>team.id),eventId:event.id,scheduledDate:new Date(Date.now()+86400000).toISOString()},'admin',201);
  await Tournament.updateOne({_id:doc.id},{$set:{date:new Date()}});
  const first=await ok(`/${doc.id}/rounds`,'POST',{expectedRevision:doc.revision},'admin');
  doc=first;
  for(const match of first.rounds[0].matches)doc=await ok(`/${doc.id}/rounds/1/matches/${match._id}`,'PUT',{
    expectedRevision:doc.revision,result:{winner:'player1',score1:2,score2:0},
  },'admin');
  const oldRounds=structuredClone(doc.rounds);
  const unchecked=players[0];
  const selected=players.filter(player=>player.id!==unchecked.id).map(player=>player.id);
  const saved=await ok(`/${doc.id}/participants`,'PUT',{playerIds:selected,expectedRevision:doc.revision},'admin');
  assert.deepEqual(saved.nextRoundParticipantIds,selected);
  assert.equal(saved.playerParticipants.length,6);
  assert.deepEqual(saved.rounds,oldRounds);
  const rosterPlayer=await Player.findById(unchecked.id);
  assert.equal(String(rosterPlayer.team),String(unchecked.team));
  assert.equal(rosterPlayer.isActive,true);
  const next=await ok(`/${doc.id}/rounds`,'POST',{expectedRevision:saved.revision},'admin');
  assert.equal(next.rounds.length,2);
  assert.deepEqual(next.rounds[0],oldRounds[0]);
  const nextPlayers=[...next.rounds[1].matches.flatMap(match=>[String(match.player1),String(match.player2)]),...next.rounds[1].benchPlayerIds.map(String)];
  assert.ok(!nextPlayers.includes(unchecked.id));
  assert.equal(nextPlayers.length,5);
  const rechecked=await ok(`/${doc.id}/participants`,'PUT',{playerIds:players.map(player=>player.id),expectedRevision:next.revision},'admin');
  assert.ok(rechecked.nextRoundParticipantIds.includes(unchecked.id));
  assert.deepEqual(rechecked.rounds,next.rounds);
});

test('creation excludes already disabled Players and round draws repair stale saved eligibility',async()=>{
  const admin=await User.findOne({role:'admin'});
  const teams=await Team.create([{name:'Eligibility Alpha',createdBy:admin._id},{name:'Eligibility Beta',createdBy:admin._id}]);
  const players=await Player.create(teams.flatMap(team=>Array.from({length:3},(_,index)=>({
    firstName:`Eligible${index}`,lastName:team.name,playerType:'team',city:'Test',team:team._id,isActive:true,
  }))));
  const disabled=await Player.create({firstName:'Disabled',lastName:'Before creation',playerType:'team',team:teams[0]._id,isActive:false});
  const dismissed=await Player.create({firstName:'Dismissed',lastName:'Before creation',playerType:'team',team:teams[0]._id,isActive:true,teamMembershipStatus:'dismissed'});
  const event=await Event.create({title:'Current eligibility',category:'all_stars',createdBy:admin._id});
  const created=await ok('/','POST',{teamIds:teams.map(team=>team.id),eventId:event.id,scheduledDate:new Date(Date.now()+86400000).toISOString()},'admin',201);
  assert.equal(created.playerParticipants.length,6);
  assert.ok(!created.nextRoundParticipantIds.includes(disabled.id));
  assert.ok(!created.nextRoundParticipantIds.includes(dismissed.id));
  // Legacy/imported/cached meeting state can still contain obsolete snapshots.
  await Tournament.updateOne({_id:created.id},{$set:{date:new Date(),nextRoundParticipantIds:[...created.nextRoundParticipantIds,disabled.id]},$push:{
    playerParticipants:{player:disabled._id,team:disabled.team,nameSnapshot:'Disabled Before creation'},
  }});
  const cleaned=await ok(`/${created.id}/participants`,'PUT',{
    playerIds:[...created.nextRoundParticipantIds,disabled.id],expectedRevision:created.revision,
  },'admin');
  assert.equal(cleaned.currentParticipants,6);
  assert.ok(!cleaned.nextRoundParticipantIds.includes(disabled.id));
  assert.equal((await Tournament.findById(created.id)).playerParticipants.length,0);
  const first=await ok(`/${created.id}/rounds`,'POST',{expectedRevision:cleaned.revision},'admin');
  assert.ok(!first.nextRoundParticipantIds.includes(disabled.id));
  assert.equal(first.playerParticipants.length,6,'first draw freezes only actual eligible participants');
  assert.equal(first.currentParticipants,6);
  let saved=first;
  for(const match of first.rounds[0].matches)saved=await ok(`/${created.id}/rounds/1/matches/${match._id}`,'PUT',{
    expectedRevision:saved.revision,result:{winner:'player1',score1:2,score2:0},
  },'admin');
  const original=structuredClone(saved.rounds[0]);
  await Player.updateOne({_id:players[0]._id},{$set:{isActive:false}});
  const next=await ok(`/${created.id}/rounds`,'POST',{expectedRevision:saved.revision},'admin');
  const ids=next.rounds[1].matches.flatMap(match=>[String(match.player1),String(match.player2)]).concat(next.rounds[1].benchPlayerIds.map(String));
  assert.ok(!ids.includes(disabled.id));
  assert.ok(!ids.includes(players[0].id));
  assert.equal(ids.length,5);
  assert.deepEqual(next.rounds[0],original);
});

test('a new meeting stores teams only, previews later rosters and freezes explicit choices on the first draw',async()=>{
  const admin=await User.findOne({role:'admin'});
  const teams=await Team.create([{name:'Deferred Alpha',createdBy:admin._id},{name:'Deferred Beta',createdBy:admin._id}]);
  const event=await Event.create({title:'Deferred meeting',category:'all_stars',createdBy:admin._id});
  const created=await ok('/','POST',{teamIds:teams.map(team=>team.id),eventId:event.id,scheduledDate:new Date(Date.now()+86400000).toISOString()},'admin',201);
  const raw=await Tournament.findById(created.id);
  assert.equal(raw.playerParticipants.length,0);
  assert.equal(raw.nextRoundParticipantIds,undefined);
  assert.equal(raw.currentParticipants,0);
  const players=await Player.create(teams.flatMap(team=>Array.from({length:2},(_,index)=>({firstName:`Deferred${index}`,lastName:team.name,playerType:'team',team:team._id,isActive:true}))));
  await Tournament.updateOne({_id:created.id},{$set:{date:new Date()}});
  const preview=await ok(`/${created.id}`,'GET',undefined,'admin');
  assert.equal(preview.playerParticipants.length,4);
  assert.equal((await Tournament.findById(created.id)).playerParticipants.length,0,'GET is only a preview');
  const selected=[players[0].id,players[2].id,players[3].id];
  const draft=await ok(`/${created.id}/participants`,'PUT',{playerIds:selected,expectedRevision:created.revision},'admin');
  assert.equal((await Tournament.findById(created.id)).playerParticipants.length,0,'checkbox save is not participant history');
  const late=await Player.create({firstName:'Late',lastName:'Deferred',playerType:'team',team:teams[0]._id,isActive:true});
  await Player.updateOne({_id:players[3]._id},{$set:{isActive:false}});
  const first=await ok(`/${created.id}/rounds`,'POST',{expectedRevision:draft.revision},'admin');
  assert.deepEqual(first.nextRoundParticipantIds.slice().sort(),[players[0].id,players[2].id].sort());
  assert.equal(first.playerParticipants.length,2);
  assert.equal(first.rounds[0].matches.length,1);
  assert.ok(!first.nextRoundParticipantIds.includes(players[1].id),'active unchecked child is not re-added');
  assert.ok(!first.nextRoundParticipantIds.includes(late.id),'explicit draft is not widened by later roster additions');
  assert.equal((await Tournament.findById(created.id)).playerParticipants.length,2);
});
