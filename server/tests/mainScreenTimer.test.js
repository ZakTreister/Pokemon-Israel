import test from 'node:test';
import assert from 'node:assert/strict';
import {readMainScreenState,writeMainScreenState} from '../../shared/mainScreenTimer.js';
const first='507f1f77bcf86cd799439011',second='507f1f77bcf86cd799439012';
test('projection URL preserves selection and full view but discards obsolete local clocks',()=>{
 const params=new URLSearchParams('from=rounds&duration=120&remaining=100&startedAt=123&draftMinutes=2');
 const result=writeMainScreenState(params,{selected:[second,first],full:true});
 assert.deepEqual(readMainScreenState(result),{selected:[second,first],full:true});
 assert.equal(result.get('from'),'rounds');
 for(const key of ['duration','remaining','startedAt','draftMinutes'])assert.equal(result.has(key),false);
});
test('selection is ordered, bounded, unique and explicit empty remains empty',()=>{
 assert.deepEqual(readMainScreenState(new URLSearchParams('tournaments='),[first]).selected,[]);
 assert.deepEqual(readMainScreenState(new URLSearchParams('tournaments='+[second,'bad',first,second].join(','))).selected,[second,first]);
});
