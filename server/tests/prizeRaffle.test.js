import test from 'node:test';
import assert from 'node:assert/strict';
import { completedClubRaffle, raffleRows, raffleEligible } from '../../shared/prizeRaffle.js';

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
