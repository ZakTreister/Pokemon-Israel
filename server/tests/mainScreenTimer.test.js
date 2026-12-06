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

import {readMainScreenState,writeMainScreenState} from '../../shared/mainScreenTimer.js';
const first='507f1f77bcf86cd799439011',second='507f1f77bcf86cd799439012';
test('copied main display URL restores ordered selections, projection, drafts and absolute start time',()=>{
 const original=new URLSearchParams('from=rounds');
 const now=1800000000000;
 const state=readMainScreenState(original,[first]);
 state.selected=[second,first];state.full=true;
 state.timer=changeMainScreenTimer(changeMainScreenTimer(state.timer,'configure',now,120),'start',now);
 state.draftMinutes=3;state.draftSeconds=5;
 const url=writeMainScreenState(original,state);
 assert.equal(url.get('from'),'rounds');
 assert.equal(url.get('startedAt'),String(now));
 assert.deepEqual(readMainScreenState(new URLSearchParams(url.toString())),state);
 assert.equal(mainScreenSecondsLeft(readMainScreenState(url).timer,now+30_000),90);
 assert.equal(mainScreenSecondsLeft(readMainScreenState(url).timer,now+130_000),0);
});
test('pause removes start timestamp and preserves remaining time on URL restore',()=>{
 const now=1800000000000;
 const state=readMainScreenState(new URLSearchParams(),[first]);
 state.timer=changeMainScreenTimer(state.timer,'start',now);
 const running=writeMainScreenState(new URLSearchParams(),state);
 state.timer=changeMainScreenTimer(readMainScreenState(running).timer,'pause',now+10_000);
 const paused=writeMainScreenState(running,state);
 assert.equal(paused.has('startedAt'),false);
 assert.equal(mainScreenSecondsLeft(readMainScreenState(paused).timer,now+3600_000),2990);
});
test('explicit empty selection stays empty and malformed query settings are bounded',()=>{
 assert.deepEqual(readMainScreenState(new URLSearchParams('tournaments='),[first]).selected,[]);
 const params=new URLSearchParams({tournaments:[second,'bad',first,second].join(','),duration:'99999',remaining:'-1',startedAt:'NaN',full:'yes',draftMinutes:'999'});
 const state=readMainScreenState(params);
 assert.deepEqual(state.selected,[second,first]);assert.deepEqual(state.timer,initialMainScreenTimer());
 assert.equal(state.full,false);assert.equal(state.draftMinutes,50);
});
