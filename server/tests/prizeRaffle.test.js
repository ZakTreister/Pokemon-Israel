import test from 'node:test';
import assert from 'node:assert/strict';
import {uniqueRafflePlayers,initialRaffleIds,validateRaffleThresholds,nextRafflePool,drawRaffle,randomRaffleIndex,spinDuration} from '../../shared/prizeRaffle.js';
import {isTournamentDay} from '../../shared/tournamentDomain.js';
const groups=[{id:'a',rows:[{player:'x',playerName:'Same',position:1},{player:'y',playerName:'Same',position:2}]},
  {id:'b',rows:[{player:'x',playerName:'Same',position:3},{player:'z',playerName:'Other',position:1}]}];
const players=uniqueRafflePlayers(groups);
test('rank thresholds are inclusive, independent and deduplicate identity, not names',()=>{
  assert.deepEqual(players.map(r=>r.player),['x','y','z']);
  assert.deepEqual(initialRaffleIds(groups,{a:1,b:1}),['x','y','z']);
  assert.deepEqual(initialRaffleIds(groups,{a:2,b:3}),['y','x']);
  assert.deepEqual(initialRaffleIds(groups,{a:99,b:99}),[]);
});
test('manual membership override includes players outside initial ranks, while no-repeat excludes winners',()=>{
  assert.deepEqual(nextRafflePool(players,['z','x'],[],false).map(r=>r.player),['x','z']);
  assert.deepEqual(nextRafflePool(players,['x','y','z'],[{player:'x'}],false).map(r=>r.player),['y','z']);
  assert.deepEqual(nextRafflePool(players,['x'],[{player:'x'}],true).map(r=>r.player),['x']);
});
test('local draws stop only for spin or empty pool, and exclude winners by default',()=>{
  const initial={selectedIds:['x','y','z'],winners:[],spin:null};
  const first=drawRaffle(players,initial,false,10000,()=>0);
  assert.deepEqual(first.selectedIds,['y','z']);
  assert.equal(first.winners[0].player,'x');
  assert.equal(drawRaffle(players,first,false,10001,()=>0),first);
  const second=drawRaffle(players,first,false,10000+spinDuration,()=>0);
  const third=drawRaffle(players,second,false,10000+2*spinDuration,()=>0);
  assert.deepEqual(third.winners.map(w=>w.player),['x','y','z']);
  assert.equal(drawRaffle(players,third,false,10000+3*spinDuration,()=>0),third);
});
test('repeat wins are permitted indefinitely when enabled',()=>{
  let state={selectedIds:['x'],winners:[],spin:null};
  for(let i=0;i<10;i++)state=drawRaffle(players,state,true,10000+i*spinDuration,()=>0);
  assert.equal(state.winners.length,10);
  assert.ok(state.winners.every(w=>w.player==='x'));
  assert.deepEqual(state.selectedIds,['x']);
});
test('uniform random selection rejects out-of-range samples',()=>{
  const values=[0xffffffff,5];
  assert.equal(randomRaffleIndex(3,buffer=>{buffer[0]=values.shift();}),2);
});
test('actual close day is the Israel calendar day',()=>{
  const now=new Date('2026-12-10T12:00:00Z');
  assert.equal(isTournamentDay('2026-12-09T22:00:00Z',now),true);
  assert.equal(isTournamentDay('2026-12-09T21:59:59Z',now),false);
  assert.equal(isTournamentDay(null,now),false);
});

test('threshold drafts allow clearing but reject empty, invalid and out-of-range places',()=>{
  for(const value of ['', ' ', '0', '-1', '1.5', '3', 'Infinity', 'abc']){
    const result=validateRaffleThresholds(groups,{a:value,b:'1'});
    assert.equal(result.valid,false,value);
    assert.deepEqual(result.invalidIds,['a']);
    assert.equal(result.counts.a,0);
  }
  assert.equal(validateRaffleThresholds(groups,{a:'1',b:'1'}).valid,true);
  assert.equal(validateRaffleThresholds(groups,{a:'2',b:'3'}).valid,true);
  assert.equal(validateRaffleThresholds([groups[0]],{a:'2'}).valid,false);
  const duplicate=[{id:'a',rows:[{player:'x',position:1}]},{id:'b',rows:[{player:'x',position:1}]}];
  const result=validateRaffleThresholds(duplicate,{a:'1',b:'1'});
  assert.deepEqual(result.invalidIds,[]);
  assert.deepEqual(result.selectedIds,['x']);
  assert.equal(result.valid,false);
  assert.equal(validateRaffleThresholds([],{ }).valid,false);
});
