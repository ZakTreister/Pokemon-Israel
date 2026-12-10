import test from 'node:test';
import assert from 'node:assert/strict';
import { completedClubRaffle, raffleRows, raffleEligible, combinedRaffleStartedToday, combinedRaffleCompleted, combinedRaffleReady, combinedRaffleRows, combinedRafflePool, validCombinedRaffleConfig, newCombinedRaffle, readCombinedRaffle, writeCombinedRaffle, drawCombinedRaffle, combinedRandomIndex } from '../../shared/prizeRaffle.js';

const closed = {type:'quarterly',source:'live',engineVersion:'swiss-v1',status:'completed',phase:'completed'};
test('raffle is strictly restricted to completed live club tournaments',()=>{
  assert.equal(completedClubRaffle(closed),true);
  for(const change of [{status:'upcoming'},{phase:'running'},{type:'team_internal'},{type:'inter_team'},{source:'historical'},{engineVersion:null}])
    assert.equal(completedClubRaffle({...closed,...change}),false);
});
test('only actual participants and unique ids in final order',()=>{
  const finalStandings=[{player:'a',playerName:'Same'},{player:'absent',playerName:'Absent'},{player:'b',playerName:'Same'},{player:'a',playerName:'Same'}];
  const rounds=[{matches:[{player1:'a',player2:'b',result:{winner:'player1'}},{player1:'absent',result:null}]}];
  assert.deepEqual(raffleRows({finalStandings,rounds}),[{player:'a',playerName:'Same',position:1},{player:'b',playerName:'Same',position:2}]);
});
test('same eligibility for copy and draw, including winners and manual exclusions',()=>{
  const rows=Array.from({length:12},(_,i)=>({player:String(i+1),playerName:'Player '+(i+1),position:i+1}));
  const config={excludeTop:8,excludedIds:['10'],prizeCount:3};
  assert.deepEqual(raffleEligible(rows,config,[{player:'9'}]).map(r=>r.player),['11','12']);
  assert.equal(raffleEligible(rows,{...config,excludeTop:0}).length,11);
});

test('combined raffle requires at least one selected tournament, all completed and started today in Israel',()=>{
  const now=new Date('2026-12-10T12:00:00Z');
  const t={...closed,rounds:[{number:1,createdAt:'2026-12-09T22:05:00Z'}]};
  assert.equal(combinedRaffleCompleted(t,now),true);
  assert.equal(combinedRaffleCompleted({...t,type:'inter_team'},now),true);
  assert.equal(combinedRaffleCompleted({...t,phase:'running'},now),false);
  assert.equal(combinedRaffleCompleted({...t,source:'historical'},now),false);
  assert.equal(combinedRaffleStartedToday({...t,invalidatedRounds:[{rounds:[{number:1,createdAt:'2026-12-09T21:59:00Z'}]}]},now),false);
  const choices=[{id:'a',phase:'completed',status:'completed',startedToday:true},{id:'b',phase:'running',status:'upcoming',startedToday:true},{id:'c',phase:'completed',status:'completed',startedToday:false}];
  assert.equal(combinedRaffleReady([],choices),false);
  assert.equal(combinedRaffleReady(['a'],choices),true);
  for(const ids of [['a','b'],['a','c'],['a','missing']])assert.equal(combinedRaffleReady(ids,choices),false);
});
test('combined local pool deduplicates players, respects displayed places, and restores URL without names',()=>{
  const t={finalStandings:[{player:'a',playerName:'Alice',position:1},{player:'b',playerName:'Bob',position:2},{player:'c',playerName:'Charlie',position:4},{player:'absent',playerName:'Absent',position:5}],rounds:[{matches:[{player1:'a',player2:'b',result:{}},{player1:'c',result:{}}]}]};
  const rows=combinedRaffleRows(t);
  assert.deepEqual(rows.map(r=>r.position),[1,2,3]);
  const tournaments=[{id:'one',rows},{id:'two',rows:[{player:'a',playerName:'Alice',position:1},{player:'d',playerName:'Dan',position:2}]}];
  const config={positions:{one:[1,2],two:[1,2]},prizeCount:3};
  assert.equal(validCombinedRaffleConfig(tournaments,config),true);
  assert.deepEqual(combinedRafflePool(tournaments,config).map(r=>r.player),['a','b','d']);
  assert.deepEqual(combinedRafflePool(tournaments,config,['a']).map(r=>r.player),['b','d']);
  assert.equal(validCombinedRaffleConfig(tournaments,{...config,positions:{one:[99],two:[1]}}),false);
  const start={...newCombinedRaffle(tournaments),config,stage:'wheel'};
  const now=Date.now()-10000;
  const first=drawCombinedRaffle(tournaments,start,now,()=>0);
  assert.deepEqual(first.winnerIds,['a']);
  assert.equal(drawCombinedRaffle(tournaments,first,now+1,()=>0),first);
  const next=drawCombinedRaffle(tournaments,first,now+7000,()=>0);
  assert.deepEqual(next.winnerIds,['a','b']);
  const params=writeCombinedRaffle(new URLSearchParams('mode=report&tournaments=one,two'),next);
  assert.ok(!params.get('raffle').includes('Alice'));
  assert.deepEqual(readCombinedRaffle(params,tournaments.slice().reverse()),next);
  assert.equal(readCombinedRaffle(params,[tournaments[0]]),null);
  assert.equal(readCombinedRaffle(writeCombinedRaffle(params,{...next,winnerIds:['a','a']}),tournaments),null);
  assert.equal(writeCombinedRaffle(params,null).has('raffle'),false);
  assert.equal(combinedRandomIndex(3,buffer=>{buffer[0]=5;}),2);
});
