import mongoose from 'mongoose';
import { createHash, randomUUID } from 'node:crypto';
import Player from '../models/playerModel.js';
import User from '../models/userModel.js';
import ClubParticipantRemoval from '../models/clubParticipantRemovalModel.js';
import Tournament from '../models/tournamentModel.js';
import { RegistrationIntegration,ExternalRegistration } from '../models/registrationIntegrationModel.js';
import { clubRegistrationOpen } from '../../shared/tournamentDomain.js';
import { readSheet } from './googleRegistrationSheets.js';
import { matchRegistration,normalizeName } from './registrationMatching.js';

export function registrationKey(row, fields, tournamentId='') {
  const name=normalizeName(row[fields.fullName]);
  const city=normalizeName(row[fields.city]);
  const external=fields.externalId?String(row[fields.externalId]||'').trim():'';
  return createHash('sha256').update(JSON.stringify(external?['external',external]:['identity',name,city,String(tournamentId)])).digest('hex');
}
export function matchingMappings(row,mappings){
  return mappings.filter(m=>m.rules.length&&m.rules.every(r=>r.values.includes(row[r.column])));
}
export async function withRegistrationLock(action){
  const collection=mongoose.connection.collection('registration_sync_locks');
  const token=randomUUID();
  try { await collection.insertOne({_id:'global',token,createdAt:new Date()}); }
  catch(e){if(e.code===11000){const error=new Error('סנכרון או שליחת כרטיסים מתבצעים כרגע; יש לנסות שוב לאחר סיום הפעולה');error.statusCode=409;throw error;}throw e;}
  try{return await action();}finally{await collection.deleteOne({_id:'global',token});}
}
async function enroll(record, player, session){
  const tournament=await Tournament.findById(record.tournamentId).session(session);
  if(!tournament||!clubRegistrationOpen(tournament)) throw new Error('הטורניר אינו פתוח לרישום');
  const users=await User.find({$or:[{player:player._id},...(player.user?[{_id:player.user}]:[])]}).select('_id role').session(session);
  if(!player.isActive||users.some(u=>['admin','judge'].includes(u.role))) throw new Error('שחקן אינו כשיר לרישום');
  if(await ClubParticipantRemoval.exists({tournamentId:tournament._id,restoredAt:null,$or:[{playerId:player._id},{source:'user',registrationId:{$in:users.map(u=>u._id)}}]}).session(session))
    throw new Error('השחקן הוסר ידנית; יש לשחזר אותו בניהול הטורניר');
  const existing=tournament.clubRegistrations.some(r=>String(r.player)===String(player._id))||
    tournament.participants.some(r=>users.some(u=>String(u._id)===String(r.user)));
  if(!existing){
    const update=await Tournament.updateOne({_id:tournament._id,revision:tournament.revision,status:'upcoming',engineVersion:{$ne:'swiss-v1'},'clubRegistrations.player':{$ne:player._id}},{
      $set:{requireCheckIn:true},
      $push:{clubRegistrations:{player:player._id,nameSnapshot:(player.firstName+' '+player.lastName).trim(),citySnapshot:player.city||'',registeredAt:new Date()}},
      $inc:{revision:1,__v:1,currentParticipants:1},
    },{session,runValidators:true});
    if(!update.modifiedCount) throw new Error('הטורניר השתנה במקביל');
  } else if(!tournament.requireCheckIn){
    const result=await Tournament.updateOne({_id:tournament._id,revision:tournament.revision,status:'upcoming',engineVersion:{$ne:'swiss-v1'}},{$set:{requireCheckIn:true},$inc:{revision:1,__v:1}},{session});
    if(!result.modifiedCount) throw new Error('הטורניר השתנה במקביל');
  }
  record.playerId=player._id;record.state='registered';record.reason='';record.candidates=[];
  await record.save({session});
}
async function processRecord(record, choice, approved=false){
  await mongoose.connection.transaction(async session=>{
    const current=await ExternalRegistration.findById(record._id).session(session);
    if(!current||['registered','removed'].includes(current.state)) return;
    let player=choice==='new'?null:await Player.findById(choice).session(session);
    if(choice!=='new'&&!player) throw new Error('שחקן לא נמצא');
    if(!player){
      const removed=await ClubParticipantRemoval.find({tournamentId:current.tournamentId,restoredAt:null}).select('name city').session(session);
      if(removed.some(r=>normalizeName(r.name)===normalizeName(current.fullName)&&normalizeName(r.city)===normalizeName(current.city)))
        throw new Error('קיים רישום שהוסר ידנית; יש לשחזר אותו בניהול הטורניר');
      const parts=current.fullName.trim().split(/\s+/);
      if(parts.length<2||!current.city) throw new Error('שם מלא ועיר נדרשים ליצירת שחקן');
      player=new Player({firstName:parts.shift(),lastName:parts.join(' '),city:current.city,playerType:'quarterly',isActive:true});
      await player.save({session});
    }
    current.approvedAlias=approved;
    await enroll(current,player,session);
  });
}
export function matchesManualRemoval(removals,tournamentId,fullName,city,playerIds=[]){
  const ids=new Set(playerIds.filter(Boolean).map(String));
  return removals.some(r=>!r.restoredAt&&String(r.tournamentId)===String(tournamentId)&&(
    (r.playerId&&ids.has(String(r.playerId)))||
    (normalizeName(r.name)===normalizeName(fullName)&&normalizeName(r.city)===normalizeName(city))
  ));
}
export async function syncRegistrationIntegration(integration, dryRun=false, autoEmail=false){
  if(integration.draft||integration.deletedAt)throw new Error('יש להשלים את הגדרות האינטגרציה לפני סנכרון');
  return withRegistrationLock(async()=>{
    integration=await RegistrationIntegration.findById(integration._id);
    if(!integration||integration.draft||integration.deletedAt)throw new Error('האינטגרציה אינה פעילה');
    const {columns,rows}=await readSheet(integration.spreadsheetId,integration.tab);
    const fields=integration.fields;
    for(const col of [fields.fullName,fields.city,fields.externalId,fields.email,...integration.filterColumns].filter(Boolean))
      if(!columns.includes(col)) throw new Error('עמודה שהוגדרה אינה קיימת בגיליון');
    let players=await Player.find({}).select('firstName lastName city isActive').lean();
    const approved=await ExternalRegistration.find({state:{$in:['registered','removed']},approvedAlias:true,playerId:{$ne:null}}).select('fullName city playerId').lean();
    const stats={read:rows.length,registered:0,existing:0,review:0,unmapped:0,failed:0,removed:0};
    const removedRows=await ClubParticipantRemoval.find({tournamentId:{$in:integration.mappings.map(m=>m.tournamentId)},restoredAt:null}).select('tournamentId playerId name city').lean();
    const newlyRegistered=[];
    const keys=new Map();
    for(const row of rows){if(!row[fields.fullName]) continue;const maps=matchingMappings(row,integration.mappings);if(maps.length!==1)continue;const key=registrationKey(row,fields,maps[0].tournamentId);keys.set(key,(keys.get(key)||0)+1);}
    for(const row of rows){
      if(!row[fields.fullName]){stats.unmapped++;continue;}
      const mappings=matchingMappings(row,integration.mappings);
      if(!mappings.length){stats.unmapped++;continue;}
      if(mappings.length!==1){stats.review++;continue;}
      const key=registrationKey(row,fields,mappings[0].tournamentId);
      let record=await ExternalRegistration.findOne({integrationId:integration._id,sourceKey:key});
      if(record?.state==='removed'){stats[String(record.tournamentId)===String(mappings[0].tournamentId)?'removed':'review']++;continue;}
      if(record?.state==='registered'){stats[String(record.tournamentId)===String(mappings[0].tournamentId)?'existing':'review']++;continue;}
      if(keys.get(key)>1){stats.review++;continue;}
      const fullName=row[fields.fullName],city=row[fields.city]||'';
      if(fullName.length>100||city.length>100||fullName.includes('@')||city.includes('@')){stats.failed++;continue;}
      const result=matchRegistration({fullName,city},players);
      const aliasIds=[...new Set(approved.filter(a=>city&&normalizeName(a.fullName)===normalizeName(fullName)&&normalizeName(a.city)===normalizeName(city)).map(a=>String(a.playerId)))];
      const alias=aliasIds.length===1&&players.some(p=>String(p._id)===aliasIds[0]&&p.isActive)&&!result.candidates.some(c=>c.exact&&c.sameCity&&c.id!==aliasIds[0])?aliasIds[0]:null;
      const removedMatch=matchesManualRemoval(removedRows,mappings[0].tournamentId,fullName,city,[alias,result.playerId,...result.candidates.filter(c=>c.exact&&c.sameCity).map(c=>c.id)]);
      if(removedMatch){
        stats.review++;
        if(!dryRun)try{
          if(!record)record=await ExternalRegistration.create({integrationId:integration._id,sourceKey:key,tournamentId:mappings[0].tournamentId,fullName,city});
          if(String(record.tournamentId)===String(mappings[0].tournamentId)){
            record.state='review';record.reason='רישום חדש לשחקן שהוסר ידנית; יש לשחזר בניהול הטורניר';record.candidates=result.candidates;await record.save();
          }
        }catch{stats.failed++;}
        continue;
      }
      const reason=result.candidates.length?'התאמת שם דורשת בדיקה':(!city||fullName.split(/\s+/).length<2?'חסרים פרטי זיהוי':'');
      const auto=alias||result.playerId||(!reason?'new':null);
      if(dryRun){stats[auto?'registered':'review']++;continue;}
      try{
        if(!record) record=await ExternalRegistration.create({integrationId:integration._id,sourceKey:key,tournamentId:mappings[0].tournamentId,fullName,city});
        if(String(record.tournamentId)!==String(mappings[0].tournamentId)) {stats.review++;continue;}
        if(!auto){record.state='review';record.reason=reason;record.candidates=result.candidates;await record.save();stats.review++;continue;}
        await processRecord(record,auto);stats.registered++;newlyRegistered.push(record._id);
        if(auto==='new')players=await Player.find({}).select('firstName lastName city isActive').lean();
      }catch{stats.failed++;if(record){await ExternalRegistration.updateOne({_id:record._id,state:{$nin:['registered','removed']}},{$set:{state:'review',reason:'הרישום נכשל; יש לבדוק ולנסות שוב',candidates:result.candidates}});}}
    }
    if(!dryRun&&autoEmail&&integration.emailEnabled&&newlyRegistered.length){
      try{
        const {sendTicketsLocked}=await import('./registrationEmail.js');
        const result=await sendTicketsLocked(integration,{ids:newlyRegistered,mode:'auto',rows});
        stats.emailsSent=result.sent;stats.emailsFailed=result.failed+result.uncertain+result.skipped;stats.emailsPending=result.remaining;
      }catch{stats.emailsFailed=newlyRegistered.length;}
    }
    if(!dryRun) await RegistrationIntegration.updateOne({_id:integration._id},{$set:{lastRunAt:new Date(),lastSummary:stats}});
    return stats;
  });
}
export async function resolveRegistration(id,choice){
  return withRegistrationLock(async()=>{
    const record=await ExternalRegistration.findById(id);
    if(!record||record.state!=='review') throw new Error('רישום אינו ממתין לבדיקה');
    const integration=await RegistrationIntegration.findOne({_id:record.integrationId,deletedAt:null,draft:{$ne:true}});
    if(!integration)throw new Error('האינטגרציה אינה פעילה');
    if(choice!=='new'&&!record.candidates.some(c=>c.id===choice)) throw new Error('יש לבחור מועמד מוצג');
    await processRecord(record,choice,true);
  });
}
export function startRegistrationScheduler(){
  let previous='';
  const tick=async()=>{
    const now=new Date();
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
    const hour=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',hour:'2-digit',hourCycle:'h23'}).format(now);
    if(hour!=='03'||day===previous)return;
    previous=day;
    try{
      for(const integration of await RegistrationIntegration.find({enabled:true,draft:{$ne:true},deletedAt:null})){
        if(integration.lastRunAt&&new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(integration.lastRunAt)===day)continue;
        try{await syncRegistrationIntegration(integration,false,true);}catch{console.warn('Registration integration sync failed');}
      }
    }catch{console.warn('Registration scheduler failed');}
  };
  setInterval(()=>void tick(),60000).unref();
}
