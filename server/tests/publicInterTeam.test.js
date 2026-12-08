import test from 'node:test';
import assert from 'node:assert/strict';
import { publicTournament } from '../services/publicTournament.js';

const participants = [
  { player: 'one', nameSnapshot: 'ראשון' },
  { player: 'two', nameSnapshot: 'שני' },
];
const match = result => ({table:1,player1:'one',player2:'two',result});
const win = {winner:'player1',score1:2,score2:0,drawnGames:0,enteredBy:'private-staff'};
const fixture = rounds => ({id:'meeting',type:'inter_team',engineVersion:'swiss-v1',
  source:'live',phase:'running',status:'upcoming',playerParticipants:participants,rounds});

test('public meeting standings appear only after a full round and exclude unfinished rounds', () => {
  const first = {number:1,matches:[match(null)]};
  assert.deepEqual(publicTournament(fixture([first]),true).standings,[]);
  first.matches[0].result = win;
  const finished = publicTournament(fixture([first]),true);
  assert.equal(finished.standings[0].points,3);
  assert.deepEqual(finished.standings.map(row=>row.matchesPlayed),[1,1]);
  assert.deepEqual(finished.standings.map(row=>row.roundsCounted),[1,1]);
  assert.equal(finished.teamPlayers,true);
  const second = {number:2,matches:[match({...win,winner:'player2',score1:0,score2:2}),match(null)]};
  const live = publicTournament(fixture([first,second]),true);
  assert.deepEqual(live.standings,finished.standings);
  assert.equal(live.rounds.length,2);
  assert.equal(JSON.stringify(live).includes('private-staff'),false);
  assert.equal(Object.hasOwn(live.rounds[0].matches[0],'player1'),false);
});

test('LIVE is true only after round one is drawn and before completion',()=>{
  const t=fixture([]);
  assert.equal(publicTournament(t).isLive,false);
  t.rounds=[{number:1,matches:[match(null)]}];
  assert.equal(publicTournament(t).isLive,true);
  t.phase='completed';t.status='completed';
  assert.equal(publicTournament(t).isLive,false);
});

test('public bench uses saved round/team names without leaking Player IDs or staff metadata',()=>{
  const t=fixture([{number:1,matches:[match(null)],benchPlayerIds:['bench-player-private'],createdBy:'private-staff'}]);
  t.interTeamSides=[{team:'team-private',nameSnapshot:'נבחרת א'},{team:'other-private',nameSnapshot:'נבחרת ב'}];
  t.playerParticipants=[...participants,{player:'bench-player-private',team:'team-private',nameSnapshot:'שחקן ספסל',citySnapshot:'private-city'}];
  const data=publicTournament(t,true);
  assert.deepEqual(data.rounds[0].bench,[{teamName:'נבחרת א',playerNames:['שחקן ספסל']}]);
  const round=JSON.stringify(data.rounds[0]);
  for(const value of ['bench-player-private','team-private','private-staff','private-city'])assert.ok(!round.includes(value));
  t.rounds.push({number:2,matches:[match(null)],benchPlayerIds:[]});
  assert.deepEqual(publicTournament(t,true).rounds[1].bench,[]);
  assert.deepEqual(publicTournament(t,true).rounds[0].bench,data.rounds[0].bench);
  t.phase='completed';t.status='completed';t.finalStandings=[];
  assert.deepEqual(publicTournament(t,true).rounds[0].bench,data.rounds[0].bench);
});

test('public team balance reuses the management score, including partial rounds and excluding the bench',()=>{
  const t=fixture([]);
  t.interTeamSides=[{team:'private-a',nameSnapshot:'נבחרת א',logoSnapshot:'/a.png'},{team:'private-b',nameSnapshot:'נבחרת ב',logoSnapshot:'/b.png'}];
  t.playerParticipants=[{player:'one',team:'private-a',nameSnapshot:'ראשון'},{player:'two',team:'private-b',nameSnapshot:'שני'},{player:'bench',team:'private-a',nameSnapshot:'ספסל'}];
  t.phase='setup';
  assert.deepEqual(publicTournament(t,true).teamScore.map(side=>[side.matchWins,side.matchDraws,side.gameWins]),[[0,0,0],[0,0,0]]);
  t.phase='running';
  t.rounds=[{number:1,benchPlayerIds:['bench'],matches:[match(win),match(null)]}];
  const partial=publicTournament(t,true);
  assert.equal(partial.standings.length,0,'team balance is live even before the first complete round');
  assert.deepEqual(partial.teamScore,[
    {name:'נבחרת א',logo:'/a.png',matchWins:1,matchDraws:0,gameWins:2},
    {name:'נבחרת ב',logo:'/b.png',matchWins:0,matchDraws:0,gameWins:0},
  ]);
  t.rounds[0].matches[1].result={winner:'draw',score1:1,score2:1,drawnGames:0};
  const scored=publicTournament(t,true).teamScore;
  assert.deepEqual(scored.map(side=>[side.matchWins,side.matchDraws,side.gameWins]),[[1,1,3],[0,1,1]]);
  assert.ok(!JSON.stringify(scored).includes('private-'));
  assert.equal(Object.hasOwn(publicTournament(t),'teamScore'),false,'summary lists avoid score calculations');
  t.phase='completed';t.status='completed';t.finalStandings=[];
  assert.deepEqual(publicTournament(t,true).teamScore,scored);
});

test('public standings exclude bench-only and unselected children but retain anyone who played',()=>{
  const t=fixture([{number:1,matches:[match(win)],benchPlayerIds:['bench-only']}]);
  t.playerParticipants=[...participants,{player:'bench-only',nameSnapshot:'רק ספסל'},
    {player:'unchecked',nameSnapshot:'לא משתתף'}];
  t.nextRoundParticipantIds=['one']; // two played, then was unchecked for the next round.
  const before=structuredClone(t);
  const data=publicTournament(t,true);
  assert.deepEqual(data.standings.map(row=>row.player),['one','two']);
  assert.deepEqual(data.standings.map(row=>row.position),[1,2]);
  assert.deepEqual(t,before,'public filtering must not edit history or current eligibility');
  t.phase='completed';t.status='completed';
  t.finalStandings=[...data.standings,{player:'bench-only',playerName:'רק ספסל',position:3,points:0}];
  assert.deepEqual(publicTournament(t,true).standings.map(row=>row.player),['one','two']);
  t.type='quarterly';
  assert.deepEqual(publicTournament(t,true).standings.map(row=>row.player),['one','two'],'the shared club page also omits never-played snapshots');
});

test('public timer projection uses persisted clocks without operational metadata',()=>{
  const t=fixture([{number:1,matches:[match(null)]}]);
  const timer={durationSeconds:300,remainingSeconds:270,status:'running',startedAt:'2026-11-29T16:00:00Z',version:3};
  t.roundTimers=new Map([['1',{...timer,privateAudit:'staff-only'}]]);
  const data=publicTournament(t,true);
  assert.deepEqual(data.rounds[0].timer,timer);
  assert.ok(Number.isFinite(Date.parse(data.serverTime)));
  assert.ok(!JSON.stringify(data).includes('staff-only'));
  t.roundTimers.set('1',{...timer,status:'paused',startedAt:null,remainingSeconds:200,version:4});
  assert.equal(publicTournament(t,true).rounds[0].timer.remainingSeconds,200);
});

test('public club match count updates with saved real matches, excluding byes and pending results',()=>{
  const t={...fixture([]),type:'quarterly',playerParticipants:[...participants,{player:'three',nameSnapshot:'שלישי'}]};
  const pending=match(null);
  t.rounds=[{number:1,matches:[pending,{table:2,player1:'three',player2:null,result:{winner:'bye',score1:0,score2:0,drawnGames:0}}]}];
  const counts=()=>Object.fromEntries(publicTournament(t,true).standings.map(row=>[row.player,row.matchesPlayed]));
  const roundsCounted=()=>Object.fromEntries(publicTournament(t,true).standings.map(row=>[row.player,row.roundsCounted]));
  assert.deepEqual(counts(),{one:0,two:0,three:0});
  assert.deepEqual(roundsCounted(),{one:0,two:0,three:1});
  pending.result=win;
  assert.deepEqual(counts(),{one:1,two:1,three:0});
  t.rounds.push({number:2,matches:[match(null)]});
  assert.deepEqual(counts(),{one:1,two:1,three:0});
  t.rounds[1].matches[0].result=win;
  assert.deepEqual(counts(),{one:2,two:2,three:0});
  assert.deepEqual(roundsCounted(),{one:2,two:2,three:1});
});

test('credited bench rounds count only for eligible ranked players and completed inter-team rounds',()=>{
  const t=fixture([
    {number:1,matches:[match(win)],benchPlayerIds:['bench-only']},
    {number:2,matches:[{table:1,player1:'two',player2:'other',result:win}],benchPlayerIds:['one','bench-only']},
    {number:3,matches:[{table:1,player1:'two',player2:'other',result:null}],benchPlayerIds:['one']},
  ]);
  t.playerParticipants=[...participants,{player:'other',nameSnapshot:'נוסף'},{player:'bench-only',nameSnapshot:'רק ספסל'}];
  const row=publicTournament(t,true).standings.find(r=>r.player==='one');
  assert.equal(row.points,6);
  assert.equal(row.matchesPlayed,1);
  assert.equal(row.roundsCounted,2);
  assert.ok(!publicTournament(t,true).standings.some(r=>r.player==='bench-only'));
  t.rounds[2].matches[0].result=win;
  assert.equal(publicTournament(t,true).standings.find(r=>r.player==='one').roundsCounted,3);
});
