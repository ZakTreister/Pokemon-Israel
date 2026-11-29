import test from 'node:test';
import assert from 'node:assert/strict';
import { planInterTeamParticipants } from '../services/interTeamParticipants.js';
import { planInterTeamRound } from '../services/interTeamPairings.js';

const snapshot = (player,team) => ({player,team,nameSnapshot:player,citySnapshot:'City'});
const fixture = () => ({
  phase:'running',
  interTeamSides: [{team:'a'},{team:'b'}],
  playerParticipants: [snapshot('a1','a'),snapshot('a2','a'),snapshot('b1','b'),snapshot('b2','b')],
  nextRoundParticipantIds: ['a1','a2','b1','b2'], rounds: [],
});
const activePlayers = ids => ids.map(player => ({_id:player,team:player[0]}));

test('uncheck, save, draw excludes only the unchecked player and preserves all children for rechecking',async()=>{
  const tournament=fixture();
  const updates=await planInterTeamParticipants(tournament,['a1','b1','b2'],activePlayers);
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
  const updates=await planInterTeamParticipants(tournament,['a1','b1'],activePlayers);
  assert.deepEqual(tournament,original);
  assert.deepEqual(updates.playerParticipants,original.playerParticipants);
  assert.equal(Object.hasOwn(updates,'rounds'),false);
});

test('rechecking validates additions and uses the same eligibility lookup for retained children',async()=>{
  const tournament=fixture();tournament.nextRoundParticipantIds=['a1','b1','b2'];
  const calls=[];
  const updates=await planInterTeamParticipants(tournament,['a1','a2','b1'],async ids=>{
    calls.push(ids);return activePlayers(ids);
  });
  assert.deepEqual(calls,[['a1','a2','b1']]);
  assert.deepEqual(updates.nextRoundParticipantIds,['a1','a2','b1']);
  assert.equal(updates.playerParticipants.length,4);
  await assert.rejects(planInterTeamParticipants(tournament,['a1','a2','b1'],async()=>[]),/שחקנים פעילים/);
  await assert.rejects(planInterTeamParticipants(tournament,['a1','a2','b1'],async()=>[{_id:'a2',team:'b'}]),/שיוך השחקן/);
});

test('one participating player per team is still required',async()=>{
  await assert.rejects(planInterTeamParticipants(fixture(),['a1','a2'],activePlayers),/מכל נבחרת/);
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

test('saving a deselection cleans hidden unavailable children using exactly the draw eligibility rule',async()=>{
  const {eligibleInterTeamRoundParticipants}=await import('../services/interTeamParticipants.js');
  const tournament=fixture();
  tournament.playerParticipants.push(snapshot('aInactive','a'),snapshot('bMoved','b'));
  tournament.nextRoundParticipantIds.push('aInactive','bMoved');
  const requested=['a1','b1','b2','aInactive','bMoved']; // a2 unchecked, still an active team member.
  const loader=async ids=>activePlayers(ids.filter(player=>player!=='aInactive'))
    .map(player=>player._id==='bMoved'?{...player,team:'a'}:player);
  const before=structuredClone(tournament);
  const saved=await planInterTeamParticipants(tournament,requested,loader);
  assert.deepEqual(saved.nextRoundParticipantIds,['a1','b1','b2']);
  assert.equal(saved.currentParticipants,3);
  assert.deepEqual(saved.playerParticipants,before.playerParticipants);
  assert.deepEqual(tournament,before);
  const eligible=await eligibleInterTeamRoundParticipants({...tournament,nextRoundParticipantIds:requested},loader);
  assert.deepEqual(eligible,saved.nextRoundParticipantIds);
  // Deactivation after saving is checked again, rather than trusting saved IDs.
  const later=await eligibleInterTeamRoundParticipants({...tournament,...saved},async ids=>activePlayers(ids.filter(player=>player!=='b2')));
  assert.deepEqual(later,['a1','b1']);
});

test('cleaning cannot leave a team without an active participant',async()=>{
  const tournament=fixture();
  await assert.rejects(planInterTeamParticipants(tournament,['a1','b1'],async()=>[{_id:'a1',team:'a'}]),/מכל נבחרת/);
  assert.deepEqual(tournament.nextRoundParticipantIds,['a1','a2','b1','b2']);
});

test('setup previews current rosters and persists only checkbox intent until the first draw',async()=>{
  const {previewInterTeamParticipants,planInterTeamDrawParticipants}=await import('../services/interTeamParticipants.js');
  const setup={phase:'setup',rounds:[],interTeamSides:[{team:'a'},{team:'b'}],playerParticipants:[]};
  let roster=activePlayers(['a1','a2','b1','b2']).map(p=>({...p,firstName:p._id,lastName:'Player'}));
  const loader=async ids=>roster.filter(p=>ids===undefined||ids.includes(p._id));
  const preview=await previewInterTeamParticipants(setup,loader);
  assert.equal(preview.playerParticipants.length,4);
  assert.deepEqual(setup.playerParticipants,[]);
  const draft=await planInterTeamParticipants(setup,['a1','b1','b2'],loader);
  assert.deepEqual(draft.playerParticipants,[]);
  assert.deepEqual(draft.nextRoundParticipantIds,['a1','b1','b2']);
  // b2 becomes unavailable and a3 joins after saving. Explicit choices win.
  roster=roster.filter(p=>p._id!=='b2').concat({_id:'a3',team:'a',firstName:'Late',lastName:'Joiner'});
  const drawn=await planInterTeamDrawParticipants({...setup,...draft},loader);
  assert.deepEqual(drawn.nextRoundParticipantIds,['a1','b1']);
  assert.deepEqual(drawn.playerParticipants.map(p=>p.player),['a1','b1']);
  const defaultDraw=await planInterTeamDrawParticipants(setup,loader);
  assert.ok(defaultDraw.nextRoundParticipantIds.includes('a3'),'without a saved draft, include current eligible late joiners');
  assert.ok(!defaultDraw.nextRoundParticipantIds.includes('b2'));
  assert.deepEqual(setup.playerParticipants,[]);
});
