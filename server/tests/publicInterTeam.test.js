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
