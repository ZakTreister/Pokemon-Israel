import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import express from 'express';
import reports from '../routes/siteAnalyticsRoutes.js';
import Daily from '../models/siteAnalyticsDailyModel.js';
import {recordSample,analyticsDay,isPublicSample} from '../services/siteAnalytics.js';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import User from '../models/userModel.js';
import userRoutes from '../routes/userRoutes.js';
import authRoutes from '../routes/authRoutes.js';
import galleryRoutes from '../routes/galleryRoutes.js';
import staticPageTextRoutes from '../routes/staticPageTextRoutes.js';
import playerRoutes from '../routes/playerRoutes.js';
import {hashApiToken} from '../services/apiToken.js';
import Event from '../models/eventModel.js';
import Tournament from '../models/tournamentModel.js';
import {RegistrationIntegration,ExternalRegistration} from '../models/registrationIntegrationModel.js';
import {allMappedTournamentsCompleted,syncRegistrationIntegration} from '../services/registrationSync.js';
import Update from '../models/updateModel.js';
import '../models/deckModel.js';
import Team from '../models/teamModel.js';
import Player from '../models/playerModel.js';
import interTeamRoutes from '../routes/interTeamRoutes.js';
import allStarsPublicRoutes from '../routes/allStarsPublicRoutes.js';
import eventRoutes from '../routes/eventRoutes.js';
import siteSettingsRoutes from '../routes/siteSettingsRoutes.js';
import {defaultSiteSettings} from '../../shared/siteSettings.js';
import contentPageRoutes from '../routes/contentPageRoutes.js';
import ContentPage from '../models/contentPageModel.js';
import updateRoutes from '../routes/updateRoutes.js';
import mediaRoutes from '../routes/mediaRoutes.js';
import MediaUpload from '../models/mediaUploadModel.js';
import tournamentRoutes from '../routes/tournamentRoutes.js';
import { errorHandler } from '../middleware/errorMiddleware.js';
import { fileURLToPath } from 'node:url';
import {registerSeoEndpoints,createSpaSeoHandler} from '../services/seoRoutes.js';
let server, origin, tokens = {};
const dbName = 'events_integration_' + randomUUID().replaceAll('-', '');
const call = async (path, method='GET', body, role=null) => {
 const res=await fetch(origin+'/api'+path,{method,headers:{
   'Content-Type':'application/json',
   ...(role?{Authorization:'Bearer '+tokens[role]}:{})},
   body:body===undefined?undefined:JSON.stringify(body)});
 return {status:res.status,body:await res.json()};
};
const ok = async (path,method='GET',body,role=null,status=200)=>{
 const response=await call(path,method,body,role);
 assert.equal(response.status,status,JSON.stringify(response.body));
 return response.body;
};
before(async()=>{
 process.env.JWT_SECRET=randomBytes(32).toString('hex');
 await mongoose.connect(process.env.STAGE_A_TEST_MONGO_URI||'mongodb://127.0.0.1:27017',{dbName});
 await Promise.all([User.init(),Event.init(),Tournament.init(),Update.init()]);
 for(const role of ['admin','judge','content_editor']) {
  const u=await User.create({username:'event-'+role,name:'Event '+role,password:'secret-event-123',role});
  tokens[role]=jwt.sign({id:u.id},process.env.JWT_SECRET);
 }
 const app=express();app.use(express.json());
 const png=Buffer.from([137,80,78,71,13,10,26,10]);
 const staged=new Map();
 app.set('mediaStorage',{
  presign:async ({key,contentType,size})=>{staged.set(key,{contentType,size});return {url:'https://upload.example.test',fields:{key}};},
  inspect:async key=>({...staged.get(key),prefix:png,etag:'fixture-etag'}),
  promote:async (key)=>{assert.ok(staged.has(key));},
  remove:async key=>{staged.delete(key);}
 });app.use('/api/site-analytics',reports);app.use('/api/users',userRoutes);app.use('/api/auth',authRoutes);app.use('/api/gallery',galleryRoutes);app.use('/api/static-page-texts',staticPageTextRoutes);app.use('/api/players',playerRoutes);app.use('/api/events',eventRoutes);
 app.use('/api/site-settings',siteSettingsRoutes);app.use('/api/content-pages',contentPageRoutes);app.use('/api/updates',updateRoutes);app.use('/api/tournaments',tournamentRoutes);
 app.use('/api/all-stars',allStarsPublicRoutes);app.use('/api/inter-team',interTeamRoutes);app.use('/api/media',mediaRoutes);
 registerSeoEndpoints(app);
 const serveSpa=createSpaSeoHandler(fileURLToPath(new URL('../../index.html',import.meta.url)));
 app.get(['/', '/rankings','/gallery','/events','/tournaments','/deck-stats','/about','/events/:id', '/content/:id', '/news', '/news/:id', '/manage', '/all-stars/players/:id'],serveSpa);
 app.use(errorHandler);
 server=createServer(app);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
});
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));
 if(mongoose.connection.readyState===1){await mongoose.connection.dropDatabase();await mongoose.disconnect();}
});
test('event permission, publication and linked news are unified',async()=>{
 const bad=await call('/events','POST',{title:'חנוכה',category:'club'},'judge');
 assert.equal(bad.status,403);
 const draft=await ok('/events','POST',{title:'חנוכה',category:'club',description:'מפגשים',status:'draft'},'admin',201);
 assert.equal(draft.status,'draft');
 assert.equal((await ok('/events')).total,0);
 assert.equal((await call('/events/'+draft.id)).status,404);
 const published=await ok('/events/'+draft.id,'PUT',{status:'published'},'admin');
 assert.equal(published.status,'published');
 assert.equal((await ok('/events')).total,1);
 const ordinary=await ok('/updates','POST',{title:'חדשות רגילות',description:'כללי'},'admin',201);
 const linked=await ok('/updates','POST',{title:'חנוכה מתחיל',description:'עדכון האירוע',eventId:draft.id},'admin',201);
 assert.equal(linked.eventId,draft.id);
 const feed=await ok('/updates');
 assert.equal(feed.filter(u=>u.id===linked.id).length,1);
 assert.equal(feed.length,2);
 const detail=await ok('/events/'+draft.id);
 assert.equal(detail.updates.length,1);
 assert.equal(detail.updates[0].id,linked.id);
 const managed=await ok('/updates/management','GET',undefined,'admin');
 assert.equal(managed.length,2);
 assert.equal((await call('/updates/management','GET',undefined,'judge')).status,403);
 await ok('/events/'+draft.id,'PUT',{status:'draft'},'admin');
 assert.equal((await ok('/updates')).length,1);
 assert.equal((await call('/updates/'+linked.id)).status,404);
 assert.equal((await ok('/updates/management','GET',undefined,'admin')).length,2);
 assert.equal((await call('/events/'+draft.id,'DELETE',undefined,'admin')).status,409);
 await ok('/updates/'+linked.id,'DELETE',undefined,'admin');
 await ok('/events/'+draft.id,'DELETE',undefined,'admin');
 assert.equal((await ok('/updates')).length,1);
 await ok('/updates/'+ordinary.id,'DELETE',undefined,'admin');
});
test('tournaments have at most one event; weekly internal and wrong categories rejected',async()=>{
 const a=await ok('/events','POST',{title:'חוגים א',category:'club',status:'published'},'admin',201);
 const b=await ok('/events','POST',{title:'חוגים ב',category:'club',status:'published'},'admin',201);
 const allStars=await ok('/events','POST',{title:'מפגשי נבחרות',category:'all_stars',status:'published'},'admin',201);
 const mk=async(type)=>Tournament.create({
  title:'טורניר בדיקה',description:'בדיקת שיוך',date:new Date('2026-12-01'),
  location:'תל אביב',registrationDeadline:new Date('2026-12-01'),
  image:'/pokemon.png',type,source:'historical',status:'completed',
  ...(type==='team_internal'?{team:new mongoose.Types.ObjectId(),maxParticipants:32}:{})
 });
 const club=await mk('quarterly');
 const internal=await mk('team_internal');
 const url=(event,tournament)=>'/events/'+event.id+'/tournaments/'+tournament.id;
 await ok(url(a,club),'PUT',{},'admin');
 assert.equal((await ok('/events/'+a.id)).tournaments.length,1);
 assert.equal((await call(url(b,club),'PUT',{},'admin')).status,409);
 assert.equal((await call(url(allStars,club),'PUT',{},'admin')).status,400);
 assert.equal((await call(url(a,internal),'PUT',{},'admin')).status,400);
 await ok(url(a,club),'DELETE',{},'admin');
 await ok(url(b,club),'PUT',{},'admin');
 assert.equal((await ok('/events/'+b.id)).tournaments.length,1);
 await ok(url(b,club),'DELETE',{},'admin');
 assert.equal((await ok('/events/'+b.id)).tournaments.length,0);
 // Legacy events still have directly reachable tournament records.
 assert.equal((await ok('/tournaments/'+club.id)).id,club.id);
 assert.equal((await ok('/tournaments/'+internal.id)).id,internal.id);
});

test('event summaries expose registered counts separately from checked-in players drawn into rounds',async()=>{
 const event=await ok('/events','POST',{title:'Registration count event',category:'club',status:'published'},'admin',201);
 const date=new Date(Date.now()+86400000*3);
 const roster=Array.from({length:4},(_,i)=>({player:new mongoose.Types.ObjectId(),nameSnapshot:'Registration '+i,checkedInAt:i<2?new Date():null}));
 const tournament=await Tournament.create({title:'Registration count',description:'Count test',date,location:'Hall',registrationDeadline:date,type:'quarterly',status:'upcoming',eventId:event.id,requireCheckIn:true,clubRegistrations:roster,currentParticipants:4});
 try{
  let summary=(await ok('/events/'+event.id)).tournaments[0];
  assert.equal(summary.registeredParticipants,4);
  assert.equal(summary.currentParticipants,4);
  await Tournament.updateOne({_id:tournament._id},{$set:{engineVersion:'swiss-v1',source:'live',phase:'running',currentParticipants:2}});
  summary=(await ok('/events/'+event.id)).tournaments[0];
  assert.equal(summary.registeredParticipants,4);
  assert.equal(summary.currentParticipants,2);
  await Tournament.updateOne({_id:tournament._id},{$set:{phase:'completed',status:'completed'}});
  summary=(await ok('/events/'+event.id)).tournaments[0];
  assert.equal(summary.registeredParticipants,4);
  assert.equal(summary.currentParticipants,2);
 }finally{await Tournament.deleteOne({_id:tournament._id});await Event.deleteOne({_id:event.id});}
});

test('planned All-Stars fixture launches exactly one official inter-team tournament',async()=>{
 const admin=await User.findOne({role:'admin'});
 const [first,second]=await Team.create([
  {name:'Planned Alpha',createdBy:admin._id},
  {name:'Planned Beta',createdBy:admin._id},
 ]);
 await Player.create([
  {firstName:'Alpha',lastName:'Test',playerType:'team',team:first._id,city:'City',isActive:true},
  {firstName:'Beta',lastName:'Test',playerType:'team',team:second._id,city:'City',isActive:true},
 ]);
 const ev=await ok('/events','POST',{title:'מחזור פתיחה',category:'all_stars',status:'published'},'admin',201);
 // Seed a legacy fixture directly; the public API no longer allows creating one.
 const legacy=await Event.findById(ev.id);
 legacy.fixtures.push({firstTeam:first.id,secondTeam:second.id,date:new Date('2026-11-29T10:00:00.000Z'),location:'תל אביב'});
 await legacy.save();
 const planned=legacy.toJSON();
 assert.equal(planned.fixtures.length,1);
 const input={teamIds:[first.id,second.id],eventId:ev.id,fixtureId:planned.fixtures[0].id};
 const created=await ok('/inter-team','POST',input,'admin',201);
 assert.equal(created.eventId,ev.id);
 assert.equal(created.phase,'setup');
 const repeated=await ok('/inter-team','POST',input,'admin',200);
 assert.equal(repeated.id,created.id);
 const detail=await ok('/events/'+ev.id);
 assert.equal(detail.fixtures[0].tournamentId,created.id);
 assert.equal(detail.tournaments.length,1);
 assert.equal((await Tournament.countDocuments({eventId:ev.id,type:'inter_team'})),1);
});


test('event and update videos use YouTube links only; S3 video upload grants are rejected',async()=>{
 const admin=await User.findOne({role:'admin'});
 const event=await ok('/events','POST',{title:'מדיה לאירוע',category:'club',status:'published'},'admin',201);
 const update=await ok('/updates','POST',{title:'עדכון וידאו',description:'עדכון',eventId:event.id},'admin',201);
 for(const purpose of ['event-media','update-media']) {
  const target=purpose==='event-media'?event.id:update.id;
  for(const contentType of ['video/mp4','video/webm']) {
   const r=await call('/media/presign','POST',{purpose,entityId:target,contentType,size:1024},'admin');
   assert.equal(r.status,400,JSON.stringify(r.body));
  }
 }
 assert.equal((await call('/updates/'+update.id+'/media','POST',{youtubeUrl:'https://fake-youtube.com/watch?v=AbCdEf123_-'},'admin')).status,400);
 const updated=await ok('/updates/'+update.id+'/media','POST',{youtubeUrl:'https://youtu.be/AbCdEf123_-'},'admin',201);
 assert.equal(updated.mediaItems[0].kind,'youtube');
 assert.equal(updated.mediaItems[0].youtubeId,'AbCdEf123_-');
 const gallery=await ok('/events/'+event.id+'/media','POST',{youtubeUrl:'https://www.youtube.com/watch?v=AbCdEf123_-'},'admin',201);
 assert.equal(gallery.mediaItems[0].kind,'youtube');
 const news=await ok('/updates');
 assert.equal(news.find(item=>item.id===update.id)?.mediaItems[0]?.kind,'youtube');
 const legacy=await MediaUpload.create({purpose:'update-media',entityId:update.id,createdBy:admin._id,
  uploadKey:'private/uploads/old-video.mp4',storageKey:`public/updates/${update.id}/old-video.mp4`,
  contentType:'video/mp4',size:1024,status:'verified',expiresAt:new Date(Date.now()+300000)});
 const forbidden=await call('/updates/'+update.id+'/media','POST',{uploadId:legacy.id},'admin');
 assert.equal(forbidden.status,400,JSON.stringify(forbidden.body));
 await ok('/updates/'+update.id,'DELETE',undefined,'admin');
 await ok('/events/'+event.id,'DELETE',undefined,'admin');
});

test('event-scoped creation persists club association and rejects standalone fixtures',async()=>{
 const club=await ok('/events','POST',{title:'Club creation',category:'club'},'admin',201);
 const stars=await ok('/events','POST',{title:'Fixture creation',category:'all_stars'},'admin',201);
 const date=new Date(Date.now()+86400000*10).toISOString();
 const input={date:date.slice(0,10),location:'Test',eventId:club.id};
 assert.equal((await call('/tournaments','POST',input,'judge')).status,403);
 assert.equal((await call('/tournaments','POST',{...input,eventId:stars.id},'admin')).status,400);
 const created=await ok('/tournaments','POST',input,'admin',201);
 assert.equal(created.eventId,club.id);
 assert.equal(created.status,'upcoming');
 assert.equal((await ok('/events/management/'+club.id,'GET',undefined,'admin')).tournaments.length,1);
 const url='/events/'+stars.id+'/fixtures';
 assert.equal((await call(url,'POST',{},'judge')).status,403);
 assert.equal((await call(url,'POST',{},'admin')).status,410);
 assert.equal((await call(url,'PUT',{fixtures:[]},'admin')).status,410);
 assert.equal(await Tournament.countDocuments({eventId:stars.id}),0);
});

test('scheduled inter-team creation creates a real upcoming tournament without rounds',async()=>{
 const event=await ok('/events','POST',{title:'Scheduled meeting',category:'all_stars',status:'published'},'admin',201);
 const admin=await User.findOne({role:'admin'});
 const [a,b]=await Team.create([{name:'Scheduled Alpha',createdBy:admin._id},{name:'Scheduled Beta',createdBy:admin._id}]);
 await Player.create([{firstName:'A',lastName:'Scheduled',playerType:'team',team:a._id,city:'City',isActive:true},{firstName:'B',lastName:'Scheduled',playerType:'team',team:b._id,city:'City',isActive:true}]);
 const scheduledDate=new Date(Date.now()+86400000*10).toISOString();
 const input={eventId:event.id,teamIds:[a.id,b.id],scheduledDate,location:'Test venue'};
 assert.equal((await call('/inter-team','POST',input,'judge')).status,403);
 const created=await ok('/inter-team','POST',input,'admin',201);
 assert.equal(created.status,'upcoming');
 assert.equal(created.phase,'setup');
 assert.equal(created.date,scheduledDate);
 assert.equal(created.eventId,event.id);
 assert.equal(created.rounds.length,0);
 assert.equal((await ok('/events/management/'+event.id,'GET',undefined,'admin')).tournaments.length,1);
 const overview=await ok('/all-stars/overview');
 assert.ok('lastUpdatedAt' in overview);
 assert.equal(overview.fixtures.filter(f=>f.eventId===event.id).length,1);
 assert.equal(overview.fixtures.find(f=>f.eventId===event.id).tournamentId,created.id);
 assert.equal((await ok('/inter-team/active','GET',undefined,'admin')).some(t=>t.id===created.id),false);
 assert.equal((await call('/inter-team/'+created.id+'/rounds','POST',{expectedRevision:created.revision},'admin')).status,400);
});


test('next ranking event skips empty, draft, past and All-Stars events and respects date rather than featured order',async()=>{
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const date=offset=>new Date(Date.parse(today+'T00:00:00Z')+offset*86400000);
 const make=async(title,offset,category='club',status='published',featured=false)=>ok('/events','POST',{title,category,status,featured,startDate:date(offset).toISOString()},'admin',201);
 const past=await make('Past ranking event',-1);
 const empty=await make('Empty ranking event',0);
 const draft=await make('Draft ranking event',0,'club','draft');
 const stars=await make('Stars ranking event',0,'all_stars');
 const next=await make('Next ranking event',1);
 const later=await make('Later featured ranking event',2,'club','published',true);
 const tournaments=[];
 try{
  for(const ev of [past,draft,next,later]) tournaments.push(await Tournament.create({title:'Ranking '+ev.title,description:'test',date:ev.startDate,location:'Test',registrationDeadline:ev.startDate,image:'/pokemon.png',type:'quarterly',source:'historical',status:'upcoming',eventId:ev.id}));
  assert.equal((await ok('/events/next-ranking-event')).id,next.id);
  await Tournament.updateMany({eventId:next.id},{$set:{eventId:null}});
  assert.equal((await ok('/events/next-ranking-event')).id,later.id);
  await Tournament.updateMany({eventId:later.id},{$set:{eventId:null}});
  assert.equal(await ok('/events/next-ranking-event'),null);
 }finally{
  await Tournament.deleteMany({_id:{$in:tournaments.map(t=>t._id)}});
  await Event.deleteMany({_id:{$in:[past,empty,draft,stars,next,later].map(e=>e.id)}});
 }
});


test('admin can open a draft directly in the content editor without exposing it publicly',async()=>{
 const page=await ContentPage.create({title:'Draft editor route',status:'draft'});
 try {
  assert.equal((await call('/content-pages/'+page.id)).status,404);
  assert.equal((await call('/content-pages/management/'+page.id)).status,401);
  assert.equal((await call('/content-pages/management/'+page.id,'GET',undefined,'judge')).status,403);
  const managed=await ok('/content-pages/management/'+page.id,'GET',undefined,'admin');
  assert.equal(managed.title,page.title);assert.equal(managed.status,'draft');
  assert.equal((await call('/content-pages/management/not-a-page','GET',undefined,'admin')).status,404);
 }finally{await page.deleteOne();}
});

test('production-style SEO HTML and sitemap respect publication and exclude personal pages',async()=>{
 const published=await ok('/events','POST',{title:'SEO public event',description:'Public event description',category:'club',status:'published'},'admin',201);
 const draft=await ok('/events','POST',{title:'SEO private event',category:'club',status:'draft'},'admin',201);
 const [page,hiddenPage]=await ContentPage.create([{title:'SEO public page',status:'published'},{title:'SEO private page',status:'draft'}]);
 const publicNews=await ok('/updates','POST',{title:'SEO public news',description:'Public news',eventId:published.id},'admin',201);
 const hiddenNews=await ok('/updates','POST',{title:'SEO private news',description:'Private news',eventId:draft.id},'admin',201);
 const get=async path=>{const res=await fetch(origin+path);assert.equal(res.status,200,path);return {html:await res.text(),res};};
 try {
  const home=await get('/');
  assert.match(home.html,/קארדסקול.*חוגי פוקימון/);
  assert.equal(home.res.headers.get('x-robots-tag'),null);
  for(const [path,title] of [['/events/'+published.id,'SEO public event'],['/content/'+page.id,'SEO public page']]){
   const {html,res}=await get(path);
   assert.ok(html.includes('<title>'+title+' | קארדסקול</title>'),path);
   assert.ok(html.includes('https://cardschool.co.il'+path));
   assert.equal(res.headers.get('x-robots-tag'),null);
  }
  for(const [path,title] of [['/news/'+publicNews.id,'SEO public news'],['/events/'+draft.id,'SEO private event'],['/content/'+hiddenPage.id,'SEO private page'],['/news/'+hiddenNews.id,'SEO private news'],['/manage',''],['/all-stars/players/'+page.id,'']]){
   const {html,res}=await get(path);
   assert.equal(res.headers.get('x-robots-tag'),'noindex, follow',path);
   assert.ok(html.includes('name="robots" content="noindex, follow"'));
   assert.ok(!html.includes('rel="canonical"'));
   if(title)assert.ok(!html.includes(title));
  }
  const sitemap=await get('/sitemap.xml');
  assert.match(sitemap.res.headers.get('content-type'),/application\/xml/);
  for(const path of ['/events/'+published.id,'/content/'+page.id,'/news'])assert.ok(sitemap.html.includes(path));
  for(const path of ['/events/'+draft.id,'/content/'+hiddenPage.id,'/news/'+publicNews.id,'/news/'+hiddenNews.id,'/manage','/all-stars/players/'])assert.ok(!sitemap.html.includes(path));
  const robots=await get('/robots.txt');
  assert.ok(robots.html.includes('Sitemap: https://cardschool.co.il/sitemap.xml'));
 }finally{
  await Update.deleteMany({_id:{$in:[publicNews.id,hiddenNews.id]}});
  await Event.deleteMany({_id:{$in:[published.id,draft.id]}});
  await ContentPage.deleteMany({_id:{$in:[page.id,hiddenPage.id]}});
 }
});


test('public live discovery includes running club and inter-team competitions, with compact canonical leaders from round two',async()=>{
 const playerParticipants=Array.from({length:4},(_,i)=>({player:new mongoose.Types.ObjectId(),nameSnapshot:'Player '+i}));
 const match=(a,b,finished)=>({table:a+1,player1:playerParticipants[a].player,player2:playerParticipants[b].player,result:finished?{winner:'player1',score1:2,score2:0,drawnGames:0}:null});
 const first={number:1,matches:[match(0,1,true),match(2,3,true)]};
 const second={number:2,matches:[match(0,2,false),match(1,3,false)]};
 const fixture={title:'Live home fixture',description:'Test',location:'Hall',image:'/event.png',date:new Date(),registrationDeadline:new Date(),maxParticipants:20,engineVersion:'swiss-v1',status:'upcoming',phase:'running',type:'quarterly',playerParticipants,rounds:[first]};
 const rows=await Tournament.create([
  fixture,{...fixture,title:'Second live',rounds:[first,second]},
  {...fixture,title:'Setup',phase:'setup'},
  {...fixture,title:'Completed',phase:'completed',status:'completed'},
  {...fixture,title:'Old legacy',engineVersion:null,phase:null,date:'2020-01-01'},
  {...fixture,title:'Inter-team meeting',type:'inter_team',rounds:[first,second]},
  {...fixture,title:'Training',type:'team_internal'},
  {...fixture,title:'Practice',type:'inter_team',practiceOnly:true},
  {...fixture,title:'Deleted',deletedAt:new Date()},
 ]);
 try{
  const ids=new Set(rows.map(row=>row.id));
  const live=(await ok('/tournaments/live')).filter(row=>ids.has(row.id));
  assert.deepEqual(live.map(row=>row.id),[rows[0].id,rows[1].id,rows[5].id]);
  assert.deepEqual(Object.keys(live[0]).sort(),['currentRound','date','description','id','image','leaders','location','title']);
  assert.equal(live[0].currentRound,1);
  assert.equal(live[0].description,'Test');
  assert.equal(live[0].image,'/event.png');
  assert.deepEqual(live[0].leaders,[]);
  for(const row of live.slice(1)){
   assert.equal(row.currentRound,2);
   const detail=await ok('/tournaments/'+row.id);
   assert.equal(row.leaders.length,3);
   assert.deepEqual(row.leaders,detail.standings.slice(0,3).map(({position,playerName,points})=>({position,playerName,points})));
  }
  await Tournament.updateOne({_id:rows[0]._id},{$set:{phase:'completed',status:'completed'}});
  assert.deepEqual((await ok('/tournaments/live')).filter(row=>ids.has(row.id)).map(row=>row.id),[rows[1].id,rows[5].id]);
 }finally{await Tournament.deleteMany({_id:{$in:rows.map(row=>row._id)}}).setOptions({includeDeleted:true});}
});


test('content-page footer buttons validate target selection, expose only published links and clean deleted hosts',async()=>{
 const root='/content-pages';
 const published=await ok(root,'POST',{title:'Host published',status:'published'},'admin',201);
 const draft=await ok(root,'POST',{title:'Host draft'},'admin',201);
 const targets=['/all-stars','/events','/tournaments','/content/'+published.id,'/content/'+draft.id];
 const input={title:'Related rules',status:'published',showAsButton:true,buttonLabel:'Rules',buttonTargets:targets};
 const source=await ok(root,'POST',input,'admin',201);
 const hidden=await ok(root,'POST',{...input,title:'Draft rules',status:'draft'},'admin',201);
 const disabled=await ok(root,'POST',{...input,title:'Disabled rules',showAsButton:false},'admin',201);
 const links=target=>ok(root+'/buttons?target='+encodeURIComponent(target));
 try{
  const expected=[{id:source.id,label:'Rules'}];
  assert.deepEqual(source.buttonTargets,['/all-stars','/tournaments','/content/'+published.id,'/content/'+draft.id]);
  assert.deepEqual(await links('/all-stars'),expected);
  assert.deepEqual(await links('/events'),expected);
  assert.deepEqual(await links('/content/'+published.id),expected);
  assert.deepEqual(await links('/content/'+draft.id),[]);
  assert.deepEqual(await links('/news'),[]);
  assert.equal((await call(root+'/buttons?target=/manage')).status,400);
  assert.equal((await call(root+'/buttons?target=')).status,400);
  assert.equal((await call(root,'POST',{...input,buttonTargets:['/manage']},'admin')).status,400);
  assert.equal((await call(root,'POST',{...input,buttonTargets:['/content/ffffffffffffffffffffffff']},'admin')).status,400);
  assert.equal((await call(root,'POST',{...input,buttonLabel:''},'admin')).status,400);
  assert.equal((await call(root,'POST',{...input,buttonTargets:[]},'admin')).status,400);
  assert.equal((await call(root+'/'+source.id,'PUT',{buttonTargets:['/content/'+source.id]},'admin')).status,400);
  assert.equal((await call(root+'/'+source.id,'PUT',{buttonLabel:'Denied'},'judge')).status,403);
  assert.ok(!('buttonTargets' in await ok(root+'/'+source.id)));
  await ok(root+'/'+source.id,'PUT',{title:'Renamed rules'},'admin');
  assert.deepEqual(await links('/all-stars'),expected);
  await ok(root+'/'+source.id,'PUT',{status:'draft'},'admin');
  assert.deepEqual(await links('/all-stars'),[]);
  await ok(root+'/'+source.id,'PUT',{status:'published',buttonTargets:['/content/'+published.id]},'admin');
  await ok(root+'/'+published.id,'DELETE',undefined,'admin');
  const cleaned=await ok(root+'/management/'+source.id,'GET',undefined,'admin');
  assert.deepEqual(cleaned.buttonTargets,[]);assert.equal(cleaned.showAsButton,false);
  assert.deepEqual(await links('/content/'+published.id),[]);
  await ok(root+'/'+source.id,'PUT',{title:'Still editable'},'admin');
 }finally{await ContentPage.deleteMany({_id:{$in:[published.id,draft.id,source.id,hidden.id,disabled.id]}});}
});


test('site settings preserve defaults, authorize writes and synchronize fixed routes, sitemap and CMS buttons',async()=>{
 const root='/site-settings',management=root+'/management';
 const defaults=defaultSiteSettings();
 const initial=await ok(root);
 assert.deepEqual(initial.pages,defaults.pages);assert.deepEqual(initial.socials,defaults.socials);assert.deepEqual(initial.logos,defaults.logos);
 for(const path of ['/deck-stats','/about']){assert.ok(!defaults.pages.some(p=>p.path===path));const res=await fetch(origin+path);assert.equal(res.status,404);assert.equal(res.headers.get('x-robots-tag'),'noindex, follow');assert.equal((await call('/content-pages/buttons?target='+encodeURIComponent(path))).status,400);}
 assert.equal((await call(management)).status,401);
 assert.equal((await call(management,'GET',undefined,'judge')).status,403);
 assert.equal((await call(management,'PUT',defaults,'judge')).status,403);
 const next=structuredClone(defaults);
 next.pages.find(p=>p.path==='/tournaments').active=false;
 next.pages.find(p=>p.path==='/rankings').menu=false;
 next.socials.find(s=>s.key==='instagram').url='https://www.instagram.com/cardschool/';
 next.socials.find(s=>s.key==='instagram').enabled=true;
 next.socials.find(s=>s.key==='facebook').url='https://www.facebook.com/cardschool/';
 const source=await ok('/content-pages','POST',{title:'Settings rules',status:'published',showAsButton:true,buttonLabel:'Rules',buttonTargets:['/tournaments']},'admin',201);
 try{
  const invalid=structuredClone(next);invalid.pages.find(p=>p.path==='/').active=false;
  assert.equal((await call(management,'PUT',invalid,'admin')).status,400);
  const unsafe=structuredClone(next);unsafe.socials.find(s=>s.key==='instagram').url='https://instagram.com.evil.example/';
  assert.equal((await call(management,'PUT',unsafe,'admin')).status,400);
  const saved=await ok(management,'PUT',next,'admin');
  assert.deepEqual(saved.pages,next.pages);assert.deepEqual(saved.socials,next.socials);assert.deepEqual(saved.logos,next.logos);
  assert.ok(saved.contentPages.some(p=>p.path==='/content/'+source.id));
  assert.deepEqual(await ok(management,'GET',undefined,'admin'),saved);
  const publicData=await ok(root);
  assert.equal(publicData.socials.find(s=>s.key==='facebook').url,'');
  assert.equal(publicData.socials.find(s=>s.key==='instagram').url,'https://www.instagram.com/cardschool/');
  for(const path of ['/events','/tournaments','/EVENTS']){const res=await fetch(origin+path);assert.equal(res.status,404,path);assert.equal(res.headers.get('x-robots-tag'),'noindex, follow');}
  assert.equal((await fetch(origin+'/rankings')).status,200,'menu-hidden page remains accessible');
  const xml=await (await fetch(origin+'/sitemap.xml')).text();assert.ok(!xml.includes('<loc>https://cardschool.co.il/tournaments</loc>'));assert.ok(xml.includes('<loc>https://cardschool.co.il/rankings</loc>'));
  assert.deepEqual(await ok('/content-pages/buttons?target=/events'),[]);
  await ok(management,'PUT',defaults,'admin');
  assert.equal((await fetch(origin+'/events')).status,200);
  assert.deepEqual(await ok('/content-pages/buttons?target=/events'),[{id:source.id,label:'Rules'}]);
 }finally{await ok(management,'PUT',defaults,'admin');await ContentPage.deleteOne({_id:source.id});}
});


test('content editors independently save and remove homepage league banner images',async()=>{
 const root='/site-settings',home=root+'/homepage',role='content_editor';
 const original=await ok(root);
 assert.equal(original.homepage.kidsBannerUrl,'');
 assert.equal(original.homepage.allStarsBannerUrl,'');
 const getImage=async(purpose,entityId)=>{
  const grant=await ok('/media/presign','POST',{purpose,entityId,contentType:'image/png',size:8},role,201);
  return ok('/media/'+grant.uploadId+'/complete','POST',undefined,role);
 };
 const kidsId='000000000000000000000005',starsId='000000000000000000000006';
 assert.equal((await call('/media/presign','POST',{purpose:'homepage-kids-banner',entityId:starsId,contentType:'image/png',size:8},role)).status,400);
 const kids=await getImage('homepage-kids-banner',kidsId);
 const stars=await getImage('homepage-all-stars-banner',starsId);
 try{
  assert.equal((await call(home,'PUT',{mode:'auto',kidsBannerUploadId:kids.uploadId},'judge')).status,403);
  assert.equal((await call(home,'PUT',{mode:'auto',kidsBannerUploadId:stars.uploadId},role)).status,400);
  const saved=await ok(home,'PUT',{mode:'auto',kidsBannerUploadId:kids.uploadId,allStarsBannerUploadId:stars.uploadId},role);
  assert.equal(saved.kidsBannerUrl,kids.url);
  assert.equal(saved.allStarsBannerUrl,stars.url);
  assert.deepEqual((await ok(root)).logos,original.logos);
  await ok(home,'PUT',{mode:'auto',kidsBannerUploadId:null,allStarsBannerUrl:'https://example.test/not-an-upload.png'},role);
  const publicHome=(await ok(root)).homepage;
  assert.equal(publicHome.kidsBannerUrl,'');
  assert.equal(publicHome.allStarsBannerUrl,stars.url);
  assert.equal(publicHome.imageUrl,original.homepage.imageUrl);
 }finally{await ok(home,'PUT',{...original.homepage,kidsBannerUploadId:null,allStarsBannerUploadId:null},role);}
});

test('CMS All Stars hero flag persists, defaults off, and validates boolean input',async()=>{
 const root='/content-pages';
 const regular=await ok(root,'POST',{title:'Regular page',status:'published'},'admin',201);
 const stars=await ok(root,'POST',{title:'All Stars rules',status:'published',isAllStars:true},'admin',201);
 try{
  assert.equal(regular.isAllStars,false);
  assert.equal((await ok(root+'/'+stars.id)).isAllStars,true);
  assert.equal((await ok(root+'/management/'+stars.id,'GET',undefined,'admin')).isAllStars,true);
  assert.equal((await call(root,'POST',{title:'Invalid flag',isAllStars:'true'},'admin')).status,400);
  assert.equal((await call(root+'/'+stars.id,'PUT',{isAllStars:1},'admin')).status,400);
  assert.equal((await call(root+'/'+stars.id,'PUT',{isAllStars:false},'judge')).status,403);
  await ok(root+'/'+stars.id,'PUT',{title:'Changed'},'admin');
  assert.equal((await ok(root+'/'+stars.id)).isAllStars,true);
  await ok(root+'/'+stars.id,'PUT',{isAllStars:false},'admin');
  assert.equal((await ok(root+'/'+stars.id)).isAllStars,false);
 }finally{await ContentPage.deleteMany({_id:{$in:[regular.id,stars.id]}});}
});


test('published event-only updates remain in event cards, drafts are excluded everywhere',async()=>{
 const event=await ok('/events','POST',{title:'Club updates visibility',category:'club',status:'published'},'admin',201);
 const draft=await ok('/updates','POST',{title:'Private draft',eventId:event.id,published:false,showInNews:true},'admin',201);
 const local=await ok('/updates','POST',{title:'Event only',eventId:event.id,published:true,showInNews:false},'admin',201);
 const global=await ok('/updates','POST',{title:'Public everywhere',eventId:event.id,published:true,showInNews:true},'admin',201);
 try{
  const detail=await ok('/events/'+event.id);
  assert.deepEqual(new Set(detail.updates.map(u=>u.id)),new Set([local.id,global.id]));
  const managed=await ok('/events/management/'+event.id,'GET',undefined,'admin');
  assert.equal(managed.updates.length,3);
  const news=await ok('/updates');assert.ok(news.some(u=>u.id===global.id));assert.ok(!news.some(u=>[draft.id,local.id].includes(u.id)));
  assert.equal((await call('/updates/'+draft.id)).status,404);assert.equal((await call('/updates/'+local.id)).status,200);
  assert.equal((await call('/updates/'+draft.id,'PUT',{published:'yes'},'admin')).status,400);
  const sitemap=await (await fetch(origin+'/sitemap.xml')).text();assert.ok(sitemap.includes('https://cardschool.co.il/news</loc>'));assert.ok(!sitemap.includes('/news/'+global.id));assert.ok(!sitemap.includes('/news/'+local.id));assert.ok(!sitemap.includes('/news/'+draft.id));
  await ok('/updates/'+draft.id,'PUT',{published:true,showInNews:false},'admin');
  assert.equal((await ok('/events/'+event.id)).updates.length,3);
  await ok('/updates/'+global.id,'PUT',{published:false},'admin');
  assert.equal((await call('/updates/'+global.id)).status,404);
 }finally{await Update.deleteMany({eventId:event.id});await Event.deleteOne({_id:event.id});}
});

test('server navigation orders fixed and CMS pages together and hides drafts',async()=>{
 const management='/site-settings/management';
 const original=await ok(management,'GET',undefined,'admin');
 const page=await ok('/content-pages','POST',{title:'Visible navigation page',status:'published'},'admin',201);
 const draft=await ok('/content-pages','POST',{title:'Private navigation page',status:'draft',showInNavigation:true,navigationLabel:'Secret'},'admin',201);
 try{
  const next=await ok(management,'GET',undefined,'admin');
  const row=next.contentPages.find(p=>p.path==='/content/'+page.id);
  row.menu=true;row.footer=true;row.order=1;
  next.pages.find(p=>p.path==='/news').order=2;
  const saved=await ok(management,'PUT',next,'admin');
  const menu=saved.navigation.menu.map(p=>p.to);
  assert.deepEqual(menu.slice(0,2),[row.path,'/news']);assert.deepEqual(menu.slice(-2),['/store','/birthday']);
  assert.ok(!menu.includes('/content/'+draft.id));
  const publicSettings=await ok('/site-settings');
  assert.deepEqual(publicSettings.navigation,saved.navigation);
  assert.ok(!JSON.stringify(publicSettings).includes('Private navigation page'));
  assert.equal((await ok('/content-pages/management/'+page.id,'GET',undefined,'admin')).showInNavigation,true);
  assert.ok((await ok('/content-pages/navigation')).some(p=>p.id===page.id));
  const invalid=structuredClone(saved);invalid.contentPages.find(p=>p.path===row.path).order=0;
  assert.equal((await call(management,'PUT',invalid,'admin')).status,400);
 }finally{await ContentPage.deleteMany({_id:{$in:[page.id,draft.id]}});await ok(management,'PUT',original,'admin');}
});

test('content editor token lifecycle and editorial authorization are enforced by the server',async()=>{
 const user=await User.findOne({role:'content_editor'});
 const path='/users/'+user.id+'/api-token';
 assert.equal((await call(path,'POST',{},'judge')).status,403);
 assert.equal((await call(path,'POST',{},'content_editor')).status,403);
 const first=await ok(path,'POST',{},'admin',201);
 assert.match(first.token,/^cs_live_[a-f0-9]{64}$/);
 assert.equal(first.suffix,first.token.slice(-4));
 const stored=await User.findById(user.id).select('+apiTokenHash');
 assert.equal(stored.apiTokenHash,hashApiToken(first.token));
 assert.equal(stored.toJSON().apiTokenHash,undefined);
 const listed=await ok('/users','GET',undefined,'admin');
 assert.equal(listed.find(u=>u.id===user.id).apiTokenHash,undefined);
 tokens.editorApi=first.token;
 assert.equal((await call('/site-analytics/report?from='+analyticsDay()+'&to='+analyticsDay(),'GET',undefined,'editorApi')).status,403);
 const news=await ok('/updates','POST',{title:'Editor news',descriptionHtml:'<p>News</p>',published:false},'editorApi',201);
 const page=await ok('/content-pages','POST',{title:'Editor page',bodyHtml:'<p>Page</p>',status:'draft'},'editorApi',201);
 const event=await ok('/events','POST',{title:'Editor event',category:'club',status:'published'},'admin',201);
 try{
  const authorization=await ok('/media/presign','POST',{purpose:'update-image',entityId:news.id,contentType:'image/png',size:8},'editorApi',201);
  assert.equal(authorization.upload.url,'https://upload.example.test');
  const image=await ok('/media/'+authorization.uploadId+'/complete','POST',undefined,'editorApi');
  assert.equal(image.entityId,news.id);
  const publishedNews=await ok('/updates/'+news.id,'PUT',{imageUploadId:image.uploadId,published:true},'editorApi');
  assert.equal(publishedNews.image,image.url);
  const publicNews=await ok('/updates/'+news.id,'GET');
  assert.equal(publicNews.image,image.url);
  assert.equal(publicNews.published,true);
  await ok('/content-pages/'+page.id,'PUT',{status:'published'},'content_editor');
  await ok('/events/'+event.id,'PUT',{description:'Editorial text'},'editorApi');
  assert.equal((await ok('/events/management/'+event.id,'GET',undefined,'editorApi')).tournaments.length,0);
  assert.equal((await call('/events/'+event.id,'PUT',{title:'Not saved',status:'draft'},'editorApi')).status,403);
  assert.equal((await Event.findById(event.id)).title,'Editor event');
  await ok('/gallery/management','GET',undefined,'editorApi');
  await ok('/static-page-texts/rankings','PUT',{title:'Rankings',subtitle:'',bodyHtml:'<p>Text</p>'},'editorApi');
  for(const [p,m,b] of [
   ['/updates/'+news.id,'DELETE'],['/updates/'+news.id,'PUT',{imageUploadId:null}],
   ['/content-pages/'+page.id,'DELETE'],['/events','POST',{title:'No',category:'club'}],
   ['/events/'+event.id,'DELETE'],['/players','GET'],['/users','GET'],
   ['/site-settings/management','GET'],['/tournaments','POST',{}],['/auth/profile','PUT',{password:'not-allowed'}],
   ['/media/players/'+user.id+'/photo','GET'],['/media/presign','POST',{purpose:'player-photo'}],
   [path,'POST',{}]
  ]) assert.equal((await call(p,m,b,'editorApi')).status,403,p);
  assert.equal((await call('/players','GET',undefined,'content_editor')).status,403);
  await ok('/auth/profile','GET',undefined,'content_editor');
  assert.equal((await call('/auth/profile','GET',undefined,'editorApi')).status,403);
  const second=await ok(path,'POST',{},'admin',201);
  assert.notEqual(second.token,first.token);
  assert.equal((await call('/updates/management','GET',undefined,'editorApi')).status,401);
  tokens.editorApi=second.token;
  await ok('/updates/management','GET',undefined,'editorApi');
  await ok(path,'DELETE',undefined,'admin');
  assert.equal((await call('/updates/management','GET',undefined,'editorApi')).status,401);
  tokens.editorApi=(await ok(path,'POST',{},'admin',201)).token;
  await ok('/users/'+user.id,'PUT',{role:'judge'},'admin');
  assert.equal((await call('/updates/management','GET',undefined,'editorApi')).status,401);
  await ok('/users/'+user.id,'PUT',{role:'content_editor'},'admin');
  assert.equal((await call('/updates/management','GET',undefined,'editorApi')).status,401);
  tokens.editorApi=(await ok(path,'POST',{},'admin',201)).token;
  await ok('/users/'+user.id,'DELETE',undefined,'admin');
  assert.equal((await call('/updates/management','GET',undefined,'editorApi')).status,401);
 }finally{
  await ok('/updates/'+news.id,'DELETE',undefined,'admin');
  await ok('/content-pages/'+page.id,'DELETE',undefined,'admin');
  await ok('/events/'+event.id,'DELETE',undefined,'admin');
 }
});


test('automatic registration sync disables only when every mapped tournament is completed, without touching the sheet or history',async()=>{
 const date=new Date(Date.now()-86400000*2);
 const mk=(title,status,phase)=>Tournament.create({title,description:'Schedule test',date,location:'Hall',registrationDeadline:date,type:'quarterly',status,phase});
 const first=await mk('Finished status','completed',null),second=await mk('Still running','upcoming','running');
 const missing=new mongoose.Types.ObjectId();
 const map=tournamentId=>({tournamentId,rules:[{column:'event',values:['test']}]});
 const lastRunAt=new Date(Date.now()-86400000*3),lastSummary={read:2,registered:1};
 const integration=await RegistrationIntegration.create({name:'Finished integration fixture',enabled:true,draft:false,syncTime:'00:00',scheduleConfiguredAt:date,mappings:[map(first._id),map(second._id),map(first._id)],lastRunAt,lastSummary,lastScheduledRunAt:lastRunAt});
 try{
  assert.equal(await allMappedTournamentsCompleted(integration),false,'a running tournament is not completed');
  assert.equal(await allMappedTournamentsCompleted({mappings:[]}),false);
  assert.equal(await allMappedTournamentsCompleted({mappings:[map(first._id),map(null)]}),false);
  assert.equal(await allMappedTournamentsCompleted({mappings:[map(first._id),map(missing)]}),false);
  await Tournament.updateOne({_id:second._id},{$set:{phase:'setup'}});
  assert.equal(await allMappedTournamentsCompleted(integration),false,'a pending tournament is not completed');
  await Tournament.updateOne({_id:second._id},{$set:{phase:'completed'}});
  assert.equal(await allMappedTournamentsCompleted(integration),true,'both legacy status and current phase count; duplicate mappings do not block shutdown');
  // No sheet credentials or spreadsheet ID. Reaching the normal sync would fail.
  assert.equal(await syncRegistrationIntegration(integration,false,false,{scheduled:true}),null);
  const saved=await RegistrationIntegration.findById(integration._id).lean();
  assert.equal(saved.enabled,false);
  assert.equal(saved.draft,false);
  assert.equal(+saved.lastRunAt,+lastRunAt);
  assert.equal(+saved.lastScheduledRunAt,+lastRunAt);
  assert.deepEqual(saved.lastSummary,lastSummary);
  assert.equal(saved.lastScheduledAttemptAt,undefined);
  assert.equal(await ExternalRegistration.countDocuments({integrationId:integration._id}),0);
  assert.equal(await syncRegistrationIntegration(integration,false,false,{scheduled:true}),null,'subsequent attempts do nothing');
 }finally{
  await RegistrationIntegration.deleteOne({_id:integration._id});
  await Tournament.deleteMany({_id:{$in:[first._id,second._id]}});
 }
});

test('homepage feed joins public news, events and CMS training/challenges by actual update date',async()=>{
 const suffix=randomUUID();
 const admin=await User.findOne({role:'admin'});
 const hub=await ContentPage.create({title:'חדר האימונים '+suffix,navigationLabel:'חדר האימונים',status:'published'});
 const challenge=await ContentPage.create({title:'אתגר השבוע '+suffix,status:'published',bodyHtml:'<p>Challenge instructions</p><img src="/challenge.png">'});
 const guide=await ContentPage.create({title:'Guide '+suffix,status:'published',bodyHtml:'<p>Training guide instructions</p>',showAsButton:true,buttonTargets:['/content/'+hub.id],buttonLabel:'Guide'});
 const linkedGuide=await ContentPage.create({title:'Linked guide '+suffix,status:'published',bodyHtml:'<p>Learn a new skill</p>'});
 const draftPage=await ContentPage.create({title:'Private '+suffix,status:'draft'});
 const index=await ContentPage.create({title:'Index '+suffix,status:'published',bodyHtml:'<p><a href="/content/'+guide.id+'">Guide</a></p>'});
 await ContentPage.updateOne({_id:hub._id},{$set:{bodyHtml:'<p><a href="/content/'+linkedGuide.id+'">Guide</a><a href="/content/'+challenge.id+'">Challenge</a></p>'}});
 const event=await Event.create({title:'Event '+suffix,status:'published',category:'club',createdBy:admin._id,startDate:new Date('2099-01-01')});
 const draftEvent=await Event.create({title:'Draft '+suffix,status:'draft',category:'club',createdBy:admin._id});
 const news=await Update.create({title:'News '+suffix,published:true,showInNews:true,eventId:event._id});
 const hidden=await Update.create({title:'Hidden '+suffix,published:true,showInNews:false});
 const draftNews=await Update.create({title:'Draft '+suffix,published:false});
 const hiddenParent=await Update.create({title:'Draft parent '+suffix,published:true,eventId:draftEvent._id});
 const rows=[[ContentPage,index,13],[ContentPage,hub,12],[ContentPage,linkedGuide,2],[Event,event,3],[Update,news,4],[ContentPage,guide,5],[ContentPage,challenge,6],[ContentPage,draftPage,7],[Event,draftEvent,8],[Update,hidden,9],[Update,draftNews,10],[Update,hiddenParent,11]];
 const baseTime=Date.now();
 const date=day=>new Date(baseTime+day*86400000);
 try{
  for(const [Model,row,day] of rows)await Model.updateOne({_id:row._id},{$set:{createdAt:date(-1),updatedAt:date(day)}},{timestamps:false,overwriteImmutable:true});
  const all=await ok('/site-settings/homepage-feed');
  const feed=all.filter(row=>row.title.includes(suffix));
  assert.deepEqual(feed.map(r=>r.id),[index.id,hub.id,challenge.id,guide.id,news.id,event.id,linkedGuide.id]);
  assert.deepEqual(feed.map(r=>r.category),['תוכן באתר','חדר האימונים','אתגר השבוע','חדר האימונים','חדשות','אירועים','חדר האימונים']);
  assert.ok(feed.every(r=>r.dateKind==='updated'&&r.date.startsWith('20')&&r.date!=='2099-01-01T00:00:00.000Z'));
  assert.ok(feed.every(r=>Object.keys(r).sort().join(',')==='category,coverEligible,date,dateKind,id,image,kind,title'));
  assert.equal(feed[0].coverEligible,false,'index edit cannot become the cover');
  assert.equal(feed[1].coverEligible,false,'training hub cannot become the cover');
  assert.equal(feed[2].coverEligible,true);assert.equal(feed[2].image,'/challenge.png');
  assert.ok(feed.slice(3).every(row=>row.coverEligible));
  await ContentPage.updateOne({_id:challenge._id},{$set:{status:'draft'}});
  assert.ok(!(await ok('/site-settings/homepage-feed')).some(row=>row.id===challenge.id));
 }finally{
  for(const [Model,row] of rows)await Model.deleteOne({_id:row._id});
 }
});

test('first-party statistics use atomic daily counters and only authorized browser roles can read reports',async()=>{
 const editor=await User.create({username:'analytics-editor',name:'Analytics Editor',password:'secret-event-123',role:'content_editor'});
 tokens.analyticsEditor=jwt.sign({id:editor.id},process.env.JWT_SECRET);
 const guide=await ContentPage.create({title:'Test public guide',status:'published'});
 const sample={kind:'guide',contentId:guide.id,event:'view',source:'google'};
 assert.equal(await isPublicSample(sample),true);
 await Promise.all(Array.from({length:5},()=>recordSample(sample)));
 await recordSample({...sample,event:'reading',seconds:20,completed:true});
 const day=analyticsDay();
 const path='/site-analytics/report?from='+day+'&to='+day;
 assert.equal((await call(path)).status,401);
 assert.equal((await call(path,'GET',undefined,'judge')).status,403);
 for(const role of ['admin','analyticsEditor']){
  const report=await ok(path,'GET',undefined,role);
  assert.equal(report.totals.views,5);
  assert.equal(report.totals.readingSamples,1);
  assert.equal(report.totals.completedSamples,1);
  assert.equal(report.pages[0].title,'Test public guide');
 }
 const row=await Daily.findOne({day}).lean();
 assert.equal(row.views,5);assert.equal(row.sources.google,5);assert.equal(row.readingSeconds,20);
 assert.equal(row.createdAt,undefined);assert.equal(row.updatedAt,undefined);
 await ContentPage.updateOne({_id:guide.id},{$set:{status:'draft'}});
 assert.equal(await isPublicSample(sample),false);
 const report=await ok(path,'GET',undefined,'analyticsEditor');
 assert.equal(report.pages[0].contentId,'');assert.equal(report.pages[0].title,'');
});
