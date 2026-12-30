import test from 'node:test';
import assert from 'node:assert/strict';
import {analyticsDay,validateSample,validateRange,increments,summarize} from '../services/siteAnalytics.js';
import {createCollectionRouter} from '../routes/siteAnalyticsRoutes.js';
import express from 'express';

const id='a'.repeat(24);
test('closed sample vocabulary excludes arbitrary URLs/IDs/fields and nonpublic kinds',()=>{
  const base={kind:'guide',contentId:id,event:'view',source:'google'};
  assert.deepEqual(validateSample(base),base);
  for(const bad of [
    {...base,visitorId:'visitor'}, {...base,url:'https://example.com/private'}, {...base,source:'private@email.test'},
    {...base,kind:'player'}, {...base,contentId:'private'}, {...base,contentId:{$ne:null}},
    {...base,kind:'home'}, {...base,event:'custom'}, {...base,event:'cta',cta:'whatsapp'},
    {kind:'home',event:'view',source:'google',contentId:null},
    {kind:'guide',event:'reading',contentId:id,seconds:1805,completed:true},
    {kind:'guide',event:'reading',contentId:id,seconds:6,completed:true},
    {kind:'event',event:'reading',contentId:id,seconds:10,completed:true},
    {kind:'guide',event:'reading',contentId:id,seconds:10,completed:'true'},
    JSON.parse('{"kind":"home","event":"view","source":"google","__proto__":{}}'),
  ])assert.equal(validateSample(bad),null,JSON.stringify(bad));
  assert.deepEqual(validateSample({kind:'home',event:'view',source:'direct_unknown'}),{kind:'home',event:'view',source:'direct_unknown',contentId:''});
  assert.deepEqual(increments(validateSample({kind:'guide',event:'reading',contentId:id,seconds:15,completed:true})),{readingSamples:1,readingSeconds:15,completedSamples:1});
  assert.deepEqual(increments(validateSample(base)),{views:1,'sources.google':1});
  assert.equal(analyticsDay(new Date('2026-12-29T22:00:00Z')),'2026-12-30');
  assert.equal(analyticsDay(new Date('2026-06-29T21:00:00Z')),'2026-06-30');
  assert.equal(validateRange('2026-10-02','2026-12-30','2026-12-30'),true);
  assert.equal(validateRange('2026-10-01','2026-12-30','2026-12-30'),false);
  assert.equal(validateRange('2026-02-30','2026-03-01','2026-12-30'),false);
});
test('report aggregates without disclosing hidden title/ID; weighted metrics and dimensions retained',()=>{
  const hidden='b'.repeat(24);
  const rows=[
    {day:'2026-12-29',kind:'guide',contentId:id,views:3,readingSamples:2,readingSeconds:45,completedSamples:1,sources:{google:3},ctas:{weekly_challenge:2}},
    {day:'2026-12-30',kind:'guide',contentId:id,views:1,readingSamples:1,readingSeconds:15,completedSamples:1,sources:{internal:1}},
    {day:'2026-12-30',kind:'guide',contentId:hidden,views:2,sources:{google:2}},
  ];
  const r=summarize(rows,new Map([['guide|'+id,'Public guide']]));
  assert.deepEqual(r.totals,{views:6,readingSamples:3,readingSeconds:60,completedSamples:2,clicks:2});
  assert.equal(r.pages.length,2);assert.equal(r.pages[0].title,'Public guide');
  assert.equal(r.pages[0].sources.google,3);assert.equal(r.pages[0].ctas.weekly_challenge,2);
  assert.equal(r.sources.google,5);assert.equal(r.days[1].views,3);
  assert.ok(!JSON.stringify(r).includes(hidden));
});
test('collection endpoint defaults off; accepts only bounded anonymous same-origin published samples',async()=>{
  let enabled=false; const records=[];
  const app=express();
  app.use('/api/site-analytics',createCollectionRouter({enabled:()=>enabled,isPublic:s=>s.contentId===id,record:s=>records.push(s)}));
  const server=app.listen(0,'127.0.0.1');
  try{
    await new Promise(resolve=>server.once('listening',resolve));
    const url='http://127.0.0.1:'+server.address().port+'/api/site-analytics/collect';
    const body={event:'view',kind:'guide',contentId:id,source:'google'};
    const post=(data=body,headers={},suffix='')=>fetch(url+suffix,{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://cardschool.co.il','Sec-Fetch-Site':'same-origin',...headers},body:typeof data==='string'?data:JSON.stringify(data)});
    assert.equal((await post()).status,404);
    enabled=true;
    assert.equal((await post()).status,204);
    assert.deepEqual(records,[body]);
    for(const h of [{Cookie:'token=x'},{Authorization:'Bearer x'},{Referer:'https://cardschool.co.il/private?secret=x'},{Origin:'https://evil.test'},{'Sec-Fetch-Site':'cross-site'}])assert.equal((await post(body,h)).status,400);
    assert.equal((await post(body,{'Sec-GPC':'1'})).status,204);
    assert.equal((await post(body,{'DNT':'1'})).status,204);
    assert.equal((await post({...body,contentId:'b'.repeat(24)})).status,400);
    assert.equal((await post(body,{},'?email=private')).status,400);
    assert.equal((await post('invalid')).status,400);
    assert.equal((await post({...body,extra:'x'.repeat(600)})).status,413);
    assert.equal(records.length,1);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
