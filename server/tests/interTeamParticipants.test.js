import test from 'node:test';
import assert from 'node:assert/strict';
import { planInterTeamParticipants } from '../services/interTeamParticipants.js';
import { planInterTeamRound } from '../services/interTeamPairings.js';

const snapshot = (player,team) => ({player,team,nameSnapshot:player,citySnapshot:'City'});
const fixture = () => ({
  interTeamSides: [{team:'a'},{team:'b'}],
  playerParticipants: [snapshot('a1','a'),snapshot('a2','a'),snapshot('b1','b'),snapshot('b2','b')],
  nextRoundParticipantIds: ['a1','a2','b1','b2'], rounds: [],
});
const noNewPlayers = () => {throw new Error('Unchecking must not revalidate all existing team memberships');};

test('uncheck, save, draw excludes only the unchecked player and preserves all children for rechecking',async()=>{
  const tournament=fixture();
  const updates=await planInterTeamParticipants(tournament,['a1','b1','b2'],noNewPlayers);
  assert.deepEqual(updates.playerParticipants,tournament.playerParticipants);
  assert.deepEqual(updates.nextRoundParticipantIds,['a1','b1','b2']);
  const plan=planInterTeamRound({participants:updates.playerParticipants,rounds:[],teamIds:['a','b'],eligibleIds:updates.nextRoundParticipantIds,random:()=>0});
  assert.equal(plan.matches.length,1);
  assert.equal(plan.benchPlayerIds.length,1);
  assert.ok(!plan.matches.flatMap(match=>[match.player1,match.player2]).includes('a2'));
  assert.ok(!plan.benchPlayerIds.includes('a2'));
  assert.deepEqual(tournament.nextRoundParticipantIds,['a1','a2','b1','b2']);
});

test('removing a next-round participant preserves prior pairings/results and team snapshots',async()=>{
  const tournament=fixture();
  tournament.rounds=[{number:1,matches:[{player1:'a2',player2:'b2',table:1,result:{winner:'player1',score1:2,score2:0}}]}];
  const original=structuredClone(tournament);
  const updates=await planInterTeamParticipants(tournament,['a1','b1'],noNewPlayers);
  assert.deepEqual(tournament,original);
  assert.deepEqual(updates.playerParticipants,original.playerParticipants);
  assert.equal(Object.hasOwn(updates,'rounds'),false);
});

test('rechecking a child validates that addition but never revalidates unchanged selections',async()=>{
  const tournament=fixture();tournament.nextRoundParticipantIds=['a1','b1','b2'];
  const calls=[];
  const updates=await planInterTeamParticipants(tournament,['a1','a2','b1'],async ids=>{
    calls.push(ids);return [{_id:'a2',team:'a',firstName:'Active',lastName:'Child'}];
  });
  assert.deepEqual(calls,[['a2']]);
  assert.deepEqual(updates.nextRoundParticipantIds,['a1','a2','b1']);
  assert.equal(updates.playerParticipants.length,4);
  await assert.rejects(planInterTeamParticipants(tournament,['a1','a2','b1'],async()=>[]),/שחקנים פעילים/);
  await assert.rejects(planInterTeamParticipants(tournament,['a1','a2','b1'],async()=>[{_id:'a2',team:'b'}]),/שיוך השחקן/);
});

test('one participating player per team is still required',async()=>{
  await assert.rejects(planInterTeamParticipants(fixture(),['a1','a2'],noNewPlayers),/מכל נבחרת/);
});

test('round eligibility intersects current Players with saved selection and historical sides',async()=>{
  const {eligibleInterTeamRoundParticipants}=await import('../services/interTeamParticipants.js');
  const tournament=fixture();tournament.nextRoundParticipantIds=['a1','a2','b1'];
  const before=structuredClone(tournament);
  const selected=await eligibleInterTeamRoundParticipants(tournament,async ids=>{
    assert.deepEqual(ids,['a1','a2','b1']);
    // a2 is disabled/deleted/dismissed (omitted by the eligibility query),
    // b2 is active but unchecked, and a1 has switched teams.
    return [{_id:'a1',team:'b'},{_id:'b1',team:'b'},{_id:'b2',team:'b'}];
  });
  assert.deepEqual(selected,['b1']);
  assert.deepEqual(tournament,before);
});
