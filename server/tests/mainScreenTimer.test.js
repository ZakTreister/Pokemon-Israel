import test from 'node:test';
import assert from 'node:assert/strict';
import {initialMainScreenTimer,mainScreenSecondsLeft,restoreMainScreenTimer,changeMainScreenTimer} from '../../shared/mainScreenTimer.js';

test('main screen timer continues across reload using persisted deadline',()=>{
 const start=1_800_000_000_000;
 const configured=changeMainScreenTimer(initialMainScreenTimer(),'configure',start,120);
 const running=changeMainScreenTimer(configured,'start',start);
 const restored=restoreMainScreenTimer(JSON.stringify(running),start+30_000);
 assert.equal(mainScreenSecondsLeft(restored,start+30_000),90);
 assert.equal(restored.deadline,start+120_000);
 const expired=restoreMainScreenTimer(JSON.stringify(running),start+130_000);
 assert.deepEqual(expired,{duration:120,remaining:0,deadline:null});
 assert.equal(changeMainScreenTimer(expired,'reset').remaining,120);
});
test('paused and configured countdowns restore without losing seconds',()=>{
 const start=1_800_000_000_000;
 const running=changeMainScreenTimer(initialMainScreenTimer(),'start',start);
 const paused=changeMainScreenTimer(running,'pause',start+10_000);
 const restored=restoreMainScreenTimer(JSON.stringify(paused),start+3600_000);
 assert.equal(mainScreenSecondsLeft(restored,start+3600_000),2990);
 assert.equal(changeMainScreenTimer(restored,'start',start+3600_000).deadline,start+6590_000);
 assert.deepEqual(restoreMainScreenTimer(JSON.stringify(changeMainScreenTimer(restored,'configure',start,90))),{duration:90,remaining:90,deadline:null});
});
test('invalid or missing local state safely restores default timer',()=>{
 for(const raw of [null,'broken','{}','{"duration":-1,"remaining":0,"deadline":null}','{"duration":50,"remaining":51,"deadline":null}']){
   assert.deepEqual(restoreMainScreenTimer(raw),initialMainScreenTimer());
 }
});
