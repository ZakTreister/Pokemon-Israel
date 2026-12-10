import test from 'node:test';
import assert from 'node:assert/strict';
import {readMainScreenState,writeMainScreenState,writeReportSelection} from '../../shared/mainScreenTimer.js';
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

test('combined report URL restores selected tournaments, not round or fullscreen',()=>{
 const params=new URLSearchParams('mode=report&kind=quarterly&from=rounds&round=2&full=1');
 const next=writeReportSelection(params,[second,first]);
 assert.deepEqual(readMainScreenState(new URLSearchParams(next.toString())),{selected:[second,first],full:false});
 assert.equal(next.get('mode'),'report');assert.equal(next.get('from'),'rounds');assert.equal(next.get('kind'),'quarterly');
 assert.equal(next.has('round'),false);assert.equal(next.has('full'),false);
 assert.deepEqual(readMainScreenState(writeReportSelection(next,[]),[first]).selected,[]);
});

test('reporting strips retired raffle state from old URL links',()=>{
 const params=new URLSearchParams('mode=report&raffle=old');
 assert.equal(writeReportSelection(params,[]).has('raffle'),false);
});
