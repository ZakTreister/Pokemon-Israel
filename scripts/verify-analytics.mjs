import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error'});
try{
 const {Analytics,ANALYTICS_ENABLED,pageFor,campaignFor,classifyCta,safeReferrer}=await vite.ssrLoadModule('/src/features/analytics/analytics.ts');
 assert.equal(ANALYTICS_ENABLED,false,'CI must not enable measurement by default');
 const id='a'.repeat(24),second='b'.repeat(24),third='c'.repeat(24);
 assert.equal(pageFor('/ticket','#secret'),null);
 for(const path of ['/login','/dashboard','/admin/users','/manage','/manage/main-screen/'+id,'/all-stars/players/'+id,'/teams/'+id,'/tournaments/'+id])assert.equal(pageFor(path,''),null);
 assert.equal(pageFor('/content/'+id,'',{kind:'guide',id:second}),null);
 assert.equal(pageFor('/news','#update-'+id),null);
 assert.deepEqual(pageFor('/news','#update-'+id,{kind:'news_article',id}),{kind:'news_article',path:'/news/article/'+id,contentId:id});
 assert.equal(pageFor('/content/'+id,'',{kind:'guide',id}).contentId,id);
 assert.deepEqual(campaignFor('?utm_source=whatsapp&utm_medium=messaging&utm_campaign=cs_event_202612'),{campaign_source:'whatsapp',campaign_medium:'messaging',campaign_name:'cs_event_202612'});
 assert.deepEqual(campaignFor('?utm_source=private@example.org&utm_medium=messaging&utm_campaign=Secret'),{});
 assert.deepEqual(campaignFor('?utm_source=google&utm_medium=cpc&utm_campaign=0501234567'),{campaign_source:'google',campaign_medium:'cpc'});
 assert.equal(safeReferrer('https://www.google.com/search?q=secret@email.example'),'https://google.com/');
 assert.equal(safeReferrer('https://private.example/user/private'), '');
 assert.equal(classifyCta('click','https://wa.me/123456?text=private'),'whatsapp');
 assert.equal(classifyCta('להרשמה','https://example.org/private',undefined,'event'),'event_registration');
 assert.equal(classifyCta('לאתגר השבוע','/content/'+id),'weekly_challenge');
 assert.equal(classifyCta('לחץ','https://lp.cardschool.co.il','trial_home'),'trial_home');
 function fake(){
   const location=new URL('https://cardschool.co.il/?utm_source=whatsapp&utm_medium=messaging&email=private@example.com');
   const listeners={},scripts=[];
   const browser={location,history:{pushState(_data,_unused,url){if(url)location.href=new URL(url,location.href).href;},replaceState(_data,_unused,url){if(url)location.href=new URL(url,location.href).href;}},addEventListener(name,handler){listeners[name]=handler;}};
   const doc={referrer:'https://www.google.com/search?q=secret',head:{appendChild(script){scripts.push(script)}},createElement(){return {};},cookie:''};
   return {browser,doc,listeners,scripts};
 }
 const disabled=fake(),off=new Analytics(disabled.browser,disabled.doc,'G-TESTONLY99',false);
 off.installNavigationGuard();off.view(pageFor('/',''),'initial');off.cta('trial_home');
 assert.equal(disabled.scripts.length,0);assert.equal(disabled.browser.csAnalyticsDataLayer,undefined);
 const {browser,doc,scripts,listeners}=fake();
 const analytics=new Analytics(browser,doc,'G-TESTONLY99',true);
 analytics.installNavigationGuard();analytics.suspend();
 assert.equal(scripts.length,0);analytics.cta('trial_home');
 assert.equal(browser.csAnalyticsDataLayer,undefined);
 const commands=()=>browser.csAnalyticsDataLayer.map(args=>Array.from(args));
 const events=()=>commands().filter(c=>c[0]==='event');
 analytics.view(pageFor('/',''),'home');
 analytics.view(pageFor('/',''),'home');
 assert.equal(scripts.length,1);assert.equal(scripts[0].referrerPolicy,'no-referrer');
 // The downloaded real Google tag auto-initialized on 'js' with its
 // current URL until safe defaults were set first. Guard the ordering.
 const initial=commands();
 const jsIndex=initial.findIndex(c=>c[0]==='js');
 const safeDefaultsIndex=initial.findIndex(c=>c[0]==='set'&&c[1]?.send_page_view===false);
 assert.ok(safeDefaultsIndex>=0&&safeDefaultsIndex<jsIndex);
 assert.equal(initial[safeDefaultsIndex][1].page_location,'https://cardschool.co.il/');
 assert.equal(initial[safeDefaultsIndex][1].allow_google_signals,false);
 const config=commands().find(c=>c[0]==='config')[2];
 assert.equal(config.send_page_view,false);assert.equal(config.allow_google_signals,false);
 assert.equal(config.page_location,'https://cardschool.co.il/');
 assert.equal(config.campaign_source,'whatsapp');
 analytics.cta('trial_home');analytics.cta('trial_floating');
 assert.deepEqual(events().map(c=>c[1]),['page_view','cta_click','cta_click']);
 assert.deepEqual(events().slice(1).map(c=>c[2].cta_name),['trial_home','trial_floating']);
 for(const item of [id,second]){
   browser.history.pushState({},'', '/news#update-'+item);
   assert.equal(browser['ga-disable-G-TESTONLY99'],true);
   analytics.view(pageFor('/news','#update-'+item,{kind:'news_article',id:item}),item);
   analytics.view(pageFor('/news','#update-'+item,{kind:'news_article',id:item}),item);
   analytics.end();analytics.end();
 }
 browser.history.pushState({},'', '/content/'+third+'?email=secret@private.example');
 analytics.view(pageFor('/content/'+third,'',{kind:'guide',id:third}),'guide');
 analytics.end();
 assert.equal(events().filter(c=>c[1]==='content_view').length,3);
 assert.equal(events().filter(c=>c[1]==='content_end').length,3);
 assert.equal(events().filter(c=>c[1]==='page_view').length,4);
 assert.ok(commands().filter(c=>c[0]==='config').slice(1).every(c=>c[2].update===true&&c[2].send_page_view===false));
 assert.deepEqual(events().filter(c=>c[1]==='content_view').map(c=>c[2].content_id),[id,second,third]);
 for(const path of ['/ticket#secret-ticket-token','/all-stars/players/'+id,'/manage/players?email=private@example.com','/login','/dashboard']){
   const count=events().length;
   browser.history.pushState({},'',path);
   assert.equal(browser['ga-disable-G-TESTONLY99'],true);
   analytics.cta('whatsapp');analytics.end();
   assert.equal(events().length,count);
 }
 browser.location.href='https://cardschool.co.il/';listeners.popstate();
 analytics.setAuthBlocked(true);const authCount=events().length;analytics.view(pageFor('/',''),'auth');assert.equal(events().length,authCount);
 analytics.setAuthBlocked(false);
 analytics.view(pageFor('/',''),'back');analytics.revoke();
 assert.equal(browser['ga-disable-G-TESTONLY99'],true);
 const before=events().length;analytics.cta('trial_home');assert.equal(events().length,before);
 assert.ok(!JSON.stringify(commands()).includes('private@example'));
 assert.ok(!JSON.stringify(commands()).includes('secret'));
 assert.ok(!JSON.stringify(commands()).includes('secret-ticket-token'));
 assert.ok(!events().some(c=>/lead|signup|register|purchase/i.test(c[1])));
 console.log('Analytics: default-off, consent, no raw data, dedupe, three content views/end, CTA placements and private-route transitions passed');
}finally{await vite.close();}
