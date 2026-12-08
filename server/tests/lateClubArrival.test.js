import test from 'node:test';
import assert from 'node:assert/strict';
import {lateRoundChoice,planLateClubArrival} from '../services/lateClubArrival.js';
const bye={winner:'bye',score1:0,score2:0,drawnGames:0};
const match={_id:'m1',table:1,player1:'a',player2:'b',result:null};
test('late arrival converts existing bye and preserves other matches',()=>{
 const old={_id:'m2',table:2,player1:'c',player2:null,result:bye,resultRevision:2};
 const round={number:1,matches:[match,old]};
 const result=planLateClubArrival(round,'d','current');
 assert.equal(result.placement,'current');
 assert.deepEqual(result.matches,[match,{...old,player2:'d',result:null,resultRevision:3}]);
 assert.equal(old.result,bye);
});
test('late arrival adds bye at next table and subsequent arrival fills it',()=>{
 const round={number:2,matches:[match]};
 const first=planLateClubArrival(round,'c','current');
 assert.deepEqual(first.matches[1],{table:2,player1:'c',player2:null,resultRevision:0,result:bye});
 const second=planLateClubArrival({...round,matches:first.matches},'d','current');
 assert.equal(second.matches[1].player2,'d');
 assert.equal(second.matches[1].result,null);
 assert.equal(second.matches[0],match);
});
test('completed round or explicit next leaves pairings untouched',()=>{
 const round={number:2,matches:[{...match,result:{winner:'draw'}}]};
 assert.equal(lateRoundChoice(round),null);
 assert.deepEqual(planLateClubArrival(round,'c','current'),{placement:'next'});
 assert.deepEqual(planLateClubArrival({number:1,matches:[match]},'c','next'),{placement:'next'});
});
test('does not duplicate a player already in current round',()=>{
 const round={number:1,matches:[match]};
 assert.equal(planLateClubArrival(round,'a','current').matches.length,1);
});
