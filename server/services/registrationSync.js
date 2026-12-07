import mongoose from 'mongoose';
import {israelScheduleClock,scheduledSyncDue} from './registrationSchedule.js';
import { createHash, randomUUID } from 'node:crypto';
import Player from '../models/playerModel.js';
import User from '../models/userModel.js';
import ClubParticipantRemoval from '../models/clubParticipantRemovalModel.js';
import Tournament from '../models/tournamentModel.js';
import { RegistrationIntegration,ExternalRegistration } from '../models/registrationIntegrationModel.js';
import { clubRegistrationOpen } from '../../shared/tournamentDomain.js';
import { readSheet,ensureOwnedColumn,writeOwnedIds,OWNED_ID,validateOwnedIds,validRegistrationId } from './googleRegistrationSheets.js';
import { matchRegistration,normalizeName } from './registrationMatching.js';

export function registrationKey(row, fields, tournamentId='') {
  const name=normalizeName(row[fields.fullName]);
  const city=normalizeName(row[fields.city]);
  const external=fields.externalId?String(row[fields.externalId]||'').trim():'';
  return createHash('sha256').update(JSON.stringify(external?['external',external]:['identity',name,city,String(tournamentId)])).digest('hex');
}
// Permanent fail-closed invariant: active registrations must use the owned UUID.
export async function assertStableRegistrationIdentity(integrationId){
 const legacy=await ExternalRegistration.exists({integrationId,state:{$in:['registered','review','pending']},sourceKey:{$not:/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/}});
 if(legacy){const error=new Error('רשומות פעילות ללא מזהה CardSchool תקין');error.code='MIGRATION_REQUIRED';throw error;}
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
class RegistrationError extends Error {}
const registrationError=message=>new RegistrationError(message);
export function registrationFailureReason(error){
  if(error instanceof RegistrationError)return error.message;
  if(error?.name==='ValidationError'){
    // Only expose recognized field names, never raw database values or PII.
    const allowed=['firstName','lastName','city','playerType','birthYear','dateOfBirth'];
    const fields=Object.keys(error.errors||{}).filter(key=>allowed.includes(key));
    return 'פרטי השחקן לא עברו אימות'+(fields.length?' ('+fields.join(', ')+')':'')+' [PLAYER_VALIDATION]';
  }
  if(error?.code===11000)return 'התנגש רישום או שחקן קיים; יש לסנכרן שוב [DUPLICATE_REGISTRATION]';
  return 'הרישום נכשל עקב שגיאת שרת; יש לבדוק ולנסות שוב [REGISTRATION_FAILED]';
}
async function enroll(record, player, session){
  const tournament=await Tournament.findById(record.tournamentId).session(session);
  if(!tournament||!clubRegistrationOpen(tournament)) throw registrationError('הטורניר אינו פתוח לרישום [TOURNAMENT_CLOSED]');
  const users=await User.find({$or:[{player:player._id},...(player.user?[{_id:player.user}]:[])]}).select('_id role').session(session);
  if(!player.isActive||users.some(u=>['admin','judge'].includes(u.role))) throw registrationError('שחקן אינו כשיר לרישום [PLAYER_INELIGIBLE]');
  if(await ClubParticipantRemoval.exists({tournamentId:tournament._id,restoredAt:null,$or:[{playerId:player._id},{source:'user',registrationId:{$in:users.map(u=>u._id)}}]}).session(session))
    throw registrationError('השחקן הוסר ידנית; יש לשחזר אותו בניהול הטורניר [PLAYER_REMOVED]');
  // A new source row must not undo a staff transfer of this identity.
  if(await ExternalRegistration.exists({tournamentId:{$ne:tournament._id},$or:[{sourceTournamentId:tournament._id},{'transfers.from':tournament._id}],playerId:player._id,state:{$in:['registered','removed']}}).session(session))
    throw registrationError('השחקן הועבר ידנית לטורניר אחר; אין לרשום מחדש [PLAYER_TRANSFERRED]');
  if(await ExternalRegistration.exists({_id:{$ne:record._id},tournamentId:tournament._id,playerId:player._id,state:'registered'}).session(session))
    throw registrationError('קיימת הרשמה פעילה נוספת לשחקן בטורניר [DUPLICATE_PLAYER_TICKET]');
  const existing=tournament.clubRegistrations.some(r=>String(r.player)===String(player._id))||
    tournament.participants.some(r=>users.some(u=>String(u._id)===String(r.user)));
  record.rosterOwned=!existing;
  if(!existing){
    const update=await Tournament.updateOne({_id:tournament._id,revision:tournament.revision,status:'upcoming',engineVersion:{$ne:'swiss-v1'},'clubRegistrations.player':{$ne:player._id}},{
      $set:{requireCheckIn:true},
      $push:{clubRegistrations:{player:player._id,nameSnapshot:(player.firstName+' '+player.lastName).trim(),citySnapshot:player.city||'',registeredAt:new Date()}},
      $inc:{revision:1,__v:1,currentParticipants:1},
    },{session,runValidators:true});
    if(!update.modifiedCount) throw registrationError('הטורניר השתנה במקביל [TOURNAMENT_CHANGED]');
  } else if(!tournament.requireCheckIn){
    const result=await Tournament.updateOne({_id:tournament._id,revision:tournament.revision,status:'upcoming',engineVersion:{$ne:'swiss-v1'}},{$set:{requireCheckIn:true},$inc:{revision:1,__v:1}},{session});
    if(!result.modifiedCount) throw registrationError('הטורניר השתנה במקביל [TOURNAMENT_CHANGED]');
  }
  record.playerId=player._id;record.state='registered';record.manualReview=false;record.sourceNeedsReview=false;record.sourceMissing=false;record.proposedName=undefined;record.proposedCity=undefined;record.proposedTournamentId=undefined;record.reason='';record.candidates=[];
  await record.save({session});
}
async function processRecord(record, choice, approved=false, fillCity=false){
  await mongoose.connection.transaction(async session=>{
    const current=await ExternalRegistration.findById(record._id).session(session);
    if(!current||['registered','removed'].includes(current.state)) return;
    let player=choice==='new'?null:await Player.findById(choice).session(session);
    if(choice!=='new'&&!player) throw registrationError('שחקן לא נמצא [PLAYER_NOT_FOUND]');
    if(!player){
      const removed=await ClubParticipantRemoval.find({tournamentId:current.tournamentId,restoredAt:null}).select('name city').session(session);
      if(removed.some(r=>normalizeName(r.name)===normalizeName(current.fullName)&&normalizeName(r.city)===normalizeName(current.city)))
        throw registrationError('קיים רישום שהוסר ידנית; יש לשחזר אותו בניהול הטורניר [PLAYER_REMOVED]');
      const parts=current.fullName.trim().split(/\s+/);
      if(parts.length<2||!current.city) throw registrationError('שם מלא ועיר נדרשים ליצירת שחקן [IDENTITY_MISSING]');
      player=new Player({firstName:parts.shift(),lastName:parts.join(' '),city:current.city,playerType:'quarterly',isActive:true});
      await player.save({session});
    }
    if(fillCity){
      // Re-read all matching identities inside the same transaction before modifying
      // a profile; never overwrite a city or fill an ambiguous name.
      const latest=await Player.find({}).select('firstName lastName city isActive').session(session).lean();
      const match=matchRegistration({fullName:current.fullName,city:current.city},latest);
      if(match.playerId!==String(player._id))
        throw registrationError('פרטי השחקן השתנו או שהשם אינו ייחודי; יש לבדוק שוב [IDENTITY_CHANGED]');
      if(match.fillCity){
        player.city=current.city.trim();
        await player.save({session});
      }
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
export async function syncRegistrationIntegration(integration, dryRun=false, autoEmail=false, {scheduled=false}={}){
  if(integration.draft||integration.deletedAt)throw new Error('יש להשלים את הגדרות האינטגרציה לפני סנכרון');
  return withRegistrationLock(async()=>{
    integration=await RegistrationIntegration.findById(integration._id);
    if(!integration||integration.draft||integration.deletedAt){
      if(scheduled)return null;
      throw new Error('האינטגרציה אינה פעילה');
    }
    let scheduledDay;
    if(scheduled){
      const now=new Date();
      // Recheck the latest settings under the cross-process registration lock.
      if(!scheduledSyncDue(integration,now))return null;
      scheduledDay=israelScheduleClock(now).day;
      autoEmail=integration.emailEnabled===true;
      await RegistrationIntegration.updateOne({_id:integration._id},{$set:{lastScheduledAttemptAt:now}});
    }
    if(!integration.identityMigrated){const error=new Error('יש להשלים את מעבר מזהי ההרשמה לפני סנכרון');error.code='MIGRATION_REQUIRED';throw error;}
    await assertStableRegistrationIdentity(integration._id);
    let sheet=dryRun?await readSheet(integration.spreadsheetId,integration.tab):await ensureOwnedColumn(integration.spreadsheetId,integration.tab);
    validateOwnedIds(sheet.rows);
    const fields=integration.fields;
    for(const col of [fields.fullName,fields.city,fields.email,fields.phone,...integration.filterColumns].filter(Boolean))
      if(!sheet.columns.includes(col))throw new Error('עמודה שהוגדרה אינה קיימת בגיליון');
    // Never regenerate IDs for a previously handled row if its managed cell was lost.
    // A complete missing ID column on a populated integration is a hard stop.
    const sheetIds=new Set(sheet.rows.map(row=>row[OWNED_ID]).filter(validRegistrationId));
    const activeRecords=await ExternalRegistration.find({integrationId:integration._id,state:{$in:['registered','review','pending']}}).select('sourceKey fullName sourceTournamentId tournamentId').lean();
    const missing=activeRecords.filter(record=>!sheetIds.has(record.sourceKey));
    const untagged=sheet.rows.filter(row=>row[fields.fullName]&&!row[OWNED_ID]);
    if(untagged.length&&missing.length){
      const allMissing=missing.length===activeRecords.length;
      const suspectedLoss=untagged.some(row=>matchingMappings(row,integration.mappings).some(mapping=>missing.some(record=>
        String(record.sourceTournamentId||record.tournamentId)===String(mapping.tournamentId)&&normalizeName(record.fullName)===normalizeName(row[fields.fullName]))));
      if(allMissing||suspectedLoss){
        const error=new Error('נראה שמזהה CardSchool של רישום קיים אבד; יש לשחזר את המזהה המקורי לפני סנכרון');error.code='SHEET_ID_CONFLICT';throw error;
      }
    }
    const assignments=sheet.rows.flatMap((row,index)=>row[fields.fullName]&&!row[OWNED_ID]?[{index,value:randomUUID()}]:[]);
    if(!dryRun)sheet=await writeOwnedIds(integration.spreadsheetId,integration.tab,sheet,assignments);
    else for(const {index,value} of assignments)sheet.rows[index][OWNED_ID]=value;
    const {rows}=sheet;
    let players=await Player.find({}).select('firstName lastName city isActive').lean();
    const approved=await ExternalRegistration.find({state:{$in:['registered','removed']},rememberAlias:true,playerId:{$ne:null}}).select('fullName city playerId').lean();
    const stats={read:rows.length,registered:0,existing:0,review:0,unmapped:0,failed:0,removed:0,citiesFilled:0};
    const removedRows=await ClubParticipantRemoval.find({tournamentId:{$in:integration.mappings.map(m=>m.tournamentId)},restoredAt:null}).select('tournamentId playerId name city').lean();
    const newlyRegistered=[];
    const seenIds=rows.map(row=>row[OWNED_ID]).filter(validRegistrationId);
    if(await ExternalRegistration.exists({integrationId:{$ne:integration._id},sourceKey:{$in:seenIds}}))throw registrationError('מזהה CardSchool משויך לאינטגרציה אחרת');
    if(!dryRun){await ExternalRegistration.updateMany({integrationId:integration._id,state:{$in:['registered','review','pending']},sourceKey:{$nin:seenIds}},{$set:{sourceMissing:true}});await ExternalRegistration.updateMany({integrationId:integration._id,sourceKey:{$in:seenIds}},{$set:{sourceMissing:false}});}
    const keys=new Map();
    for(const row of rows){if(!row[fields.fullName]) continue;const maps=matchingMappings(row,integration.mappings);if(maps.length!==1)continue;const key=row[OWNED_ID];keys.set(key,(keys.get(key)||0)+1);}
    for(const row of rows){
      const mappings=matchingMappings(row,integration.mappings);
      if(!row[fields.fullName]||mappings.length!==1){
        const reason=!row[fields.fullName]?'שם חסר בגיליון':!mappings.length?'שורת המקור אינה ממופה עוד לטורניר':'שורת המקור ממופה למספר טורנירים';
        if(!dryRun&&row[OWNED_ID])await ExternalRegistration.updateOne({integrationId:integration._id,sourceKey:row[OWNED_ID],state:{$in:['registered','review']}},{$set:{sourceNeedsReview:true,reason}});
        stats[mappings.length>1?'review':'unmapped']++;continue;
      }
      const key=row[OWNED_ID];
      let record=await ExternalRegistration.findOne({integrationId:integration._id,sourceKey:key});
      if(record?.state==='removed'){stats[String(record.sourceTournamentId||record.tournamentId)===String(mappings[0].tournamentId)?'removed':'review']++;continue;}
      if(record?.state==='superseded'){stats.review++;continue;}
      if(record?.state==='registered'){
        const sameMapping=String(record.sourceTournamentId||record.tournamentId)===String(mappings[0].tournamentId);
        const name=row[fields.fullName],city=row[fields.city]||'';
        const sameName=normalizeName(record.fullName)===normalizeName(name);
        const sameCity=normalizeName(record.city)===normalizeName(city);
        const match=matchRegistration({fullName:name,city},players);
        const safeUpdate=sameMapping&&(sameName&&sameCity||match.playerId===String(record.playerId));
        if(!dryRun){
          record.sourceNeedsReview=!safeUpdate;
          record.reason=safeUpdate?'':!sameMapping?'מיפוי הטורניר השתנה; נדרש אישור':'פרטי המקור השתנו; נדרש תיקון שיוך';
          if(safeUpdate){record.fullName=name;record.city=city;record.proposedName=undefined;record.proposedCity=undefined;record.proposedTournamentId=undefined;}
          else{record.proposedName=name;record.proposedCity=city;record.proposedTournamentId=mappings[0].tournamentId;}
          await record.save();
        }
        stats[safeUpdate?'existing':'review']++;continue;
      }
      if(keys.get(key)>1){stats.review++;continue;}
      const fullName=row[fields.fullName],city=row[fields.city]||'';
      if(fullName.length>100||city.length>100||fullName.includes('@')||city.includes('@')){stats.failed++;continue;}
      const result=matchRegistration({fullName,city},players);
      const aliasIds=[...new Set(approved.filter(a=>city&&normalizeName(a.fullName)===normalizeName(fullName)&&normalizeName(a.city)===normalizeName(city)).map(a=>String(a.playerId)))];
      const alias=result.exactCount===0&&aliasIds.length===1&&players.some(p=>String(p._id)===aliasIds[0]&&p.isActive)?aliasIds[0]:null;
      const removedMatch=matchesManualRemoval(removedRows,mappings[0].tournamentId,fullName,city,[alias,result.playerId,...result.candidates.filter(c=>c.exact&&c.sameCity).map(c=>c.id)]);
      if(removedMatch){
        stats.review++;
        if(!dryRun)try{
          if(!record)record=await ExternalRegistration.create({integrationId:integration._id,sourceKey:key,tournamentId:mappings[0].tournamentId,fullName,city});
          if(String(record.sourceTournamentId||record.tournamentId)===String(mappings[0].tournamentId)){
            record.fullName=fullName;record.city=city;record.state='review';record.reason='רישום חדש לשחקן שהוסר ידנית; יש לשחזר בניהול הטורניר';record.candidates=result.candidates;await record.save();
          }
        }catch{stats.failed++;}
        continue;
      }
      const exact=result.candidates.find(c=>c.exact);
      const reason=result.exactCount>1?'נמצאו מספר שחקנים עם אותו שם; נדרש אישור':exact&&!exact.active?'השחקן אינו פעיל':exact&&city&&normalizeName(exact.city)&&!exact.sameCity?'העיר בגיליון שונה מהעיר באתר; נדרש אישור':result.candidates.length?'התאמת שם דורשת בדיקה':(!city||fullName.split(/\s+/).length<2?'חסרים פרטי זיהוי':'');
      const auto=record?.manualReview?null:(alias||result.playerId||(!reason?'new':null));
      if(dryRun){stats[auto?'registered':'review']++;if(result.fillCity)stats.citiesFilled++;continue;}
      try{
        if(!record) record=await ExternalRegistration.create({integrationId:integration._id,sourceKey:key,tournamentId:mappings[0].tournamentId,fullName,city});
        if(String(record.tournamentId)!==String(mappings[0].tournamentId)) {stats.review++;continue;}
        if(!auto){record.fullName=fullName;record.city=city;record.state='review';record.reason=record.manualReview?'הוחזר לבדיקה ידנית':reason;record.candidates=result.candidates;await record.save();stats.review++;continue;}
        // A reviewed but not yet enrolled source row may have been corrected.
        if(record.fullName!==fullName||record.city!==city){
          record.fullName=fullName;record.city=city;await record.save();
        }
        await processRecord(record,auto,false,result.fillCity);stats.registered++;newlyRegistered.push(record._id);
        if(result.fillCity)stats.citiesFilled++;
        if(auto==='new'||result.fillCity)players=await Player.find({}).select('firstName lastName city isActive').lean();
      }catch(error){stats.failed++;if(record){await ExternalRegistration.updateOne({_id:record._id,state:{$nin:['registered','removed']}},{$set:{state:'review',reason:registrationFailureReason(error),candidates:result.candidates}});}}
    }
    if(!dryRun&&autoEmail&&integration.fields.email&&newlyRegistered.length){
      try{
        const {sendTicketsLocked}=await import('./registrationEmail.js');
        stats.emailsSent=0;stats.emailsFailed=0;stats.emailsPending=newlyRegistered.length;
        for(let offset=0;offset<newlyRegistered.length;offset+=50){
          const ids=newlyRegistered.slice(offset,offset+50);
          const result=await sendTicketsLocked(integration,{ids,mode:'auto'});
          stats.emailsSent+=result.sent;stats.emailsFailed+=result.failed+result.uncertain+result.skipped;
          stats.emailsPending-=ids.length;
        }
      }catch{stats.emailsPending=await ExternalRegistration.countDocuments({_id:{$in:newlyRegistered},state:'registered',emailStatus:'pending'});}
    }
    if(!dryRun&&(scheduled||autoEmail)&&integration.smsEnabled&&integration.smsMode!=='manual'&&newlyRegistered.length){
      try{
        const {sendSmsTicketsLocked}=await import('./registrationSms.js');
        stats.smsSent=0;stats.smsFailed=0;
        for(let offset=0;offset<newlyRegistered.length;offset+=50){
          const result=await sendSmsTicketsLocked(integration,{ids:newlyRegistered.slice(offset,offset+50),mode:'auto',automatic:true});
          stats.smsSent+=result.sent;stats.smsFailed+=result.failed+result.uncertain+result.skipped;
        }
      }catch{stats.smsFailed=(stats.smsFailed||0)+1;}
    }
    if(!dryRun){const finished=new Date();await RegistrationIntegration.updateOne({_id:integration._id},{$set:{lastRunAt:finished,lastSummary:stats,...(scheduledDay?{lastScheduledDay:scheduledDay,lastScheduledRunAt:finished}:{})}});}
    return stats;
  });
}
export async function resolveRegistration(id,choice,remember=false){
  return withRegistrationLock(async()=>{
    const record=await ExternalRegistration.findById(id);
    if(!record||record.state!=='review') throw new Error('רישום אינו ממתין לבדיקה');
    const integration=await RegistrationIntegration.findOne({_id:record.integrationId,deletedAt:null,draft:{$ne:true}});
    if(!integration)throw new Error('האינטגרציה אינה פעילה');
    if(choice!=='new'&&!record.candidates.some(c=>c.id===choice)) throw new Error('יש לבחור מועמד מוצג');
    if(!integration.identityMigrated)throw new Error('יש להשלים מעבר מזהי הרשמה');
    await assertStableRegistrationIdentity(integration._id);
    const sheet=await ensureOwnedColumn(integration.spreadsheetId,integration.tab);validateOwnedIds(sheet.rows);
    const source=sheet.rows.find(row=>row[OWNED_ID]===record.sourceKey);
    if(!source||normalizeName(source[integration.fields.fullName])!==normalizeName(record.fullName)||normalizeName(source[integration.fields.city])!==normalizeName(record.city)||matchingMappings(source,integration.mappings).length!==1||String(matchingMappings(source,integration.mappings)[0].tournamentId)!==String(record.sourceTournamentId||record.tournamentId))throw new Error('פרטי המקור השתנו; יש לסנכרן מחדש');
    await processRecord(record,choice,true);
    if(remember&&choice!=='new')await ExternalRegistration.updateOne({_id:id},{$set:{rememberAlias:true}});
  });
}
export function startRegistrationScheduler(){
  let running=false;
  const tick=async()=>{
    if(running)return;
    running=true;
    try{
      for(const integration of await RegistrationIntegration.find({enabled:true,draft:{$ne:true},deletedAt:null})){
        if(!scheduledSyncDue(integration,new Date()))continue;
        try{await syncRegistrationIntegration(integration,false,false,{scheduled:true});}
        catch(error){if(error?.statusCode!==409)console.warn('Registration integration sync failed');}
      }
    }catch{console.warn('Registration scheduler failed');}
    finally{running=false;}
  };
  void tick();
  setInterval(()=>void tick(),60000).unref();
}

export async function correctRegistration(integrationId,id,{choice,remember=false,rotateTicket=false,resetArrival=false,approveMapping=false,keepPreviousPlayer=false,expectedName,expectedCity,actor}){
 return withRegistrationLock(async()=>{
  const integration=await RegistrationIntegration.findOne({_id:integrationId,deletedAt:null,draft:{$ne:true}});
  if(!integration?.identityMigrated)throw registrationError('יש להשלים מעבר מזהי הרשמה');
  const current=await ExternalRegistration.findOne({_id:id,integrationId,state:{$in:['registered','review']}}).select('+ticketToken +ticketHash +ticketViewToken +ticketViewHash');
  if(!current)throw registrationError('הרישום אינו פעיל');
  const sheet=await readSheet(integration.spreadsheetId,integration.tab);validateOwnedIds(sheet.rows);
  const source=sheet.rows.find(row=>row[OWNED_ID]===current.sourceKey);
  if(!source)throw registrationError('שורת המקור חסרה; אין לתקן שיוך לפני שחזורה');
  const maps=matchingMappings(source,integration.mappings);
  if(maps.length!==1)throw registrationError('נדרש מיפוי חד משמעי');
  const fullName=source[integration.fields.fullName],city=source[integration.fields.city]||'';
  if((expectedName!==undefined&&expectedName!==fullName)||(expectedCity!==undefined&&expectedCity!==city))throw registrationError('פרטי הגיליון השתנו מאז הצגתם; יש לסנכרן מחדש');
  if(!fullName||fullName.length>100||city.length>100||fullName.includes('@')||city.includes('@'))throw registrationError('פרטי רישום לא תקינים');
  const mapped=String(maps[0].tournamentId),mappingChanged=String(current.sourceTournamentId||current.tournamentId)!==mapped;
  if(mappingChanged&&!approveMapping)throw registrationError('מיפוי הטורניר השתנה; נדרש אישור העברה');
  if(mappingChanged&&current.transfers.length)throw registrationError('הרישום הועבר ידנית בעבר; יש לטפל בהעברה בניהול הטורניר');
  return mongoose.connection.transaction(async session=>{
   const record=await ExternalRegistration.findOne({_id:id,integrationId,state:{$in:['registered','review']}}).select('+ticketToken +ticketHash +ticketViewToken +ticketViewHash').session(session);
   if(!record||String(record.playerId||'')!==String(current.playerId||'')||String(record.tournamentId)!==String(current.tournamentId))throw registrationError('הרישום השתנה');
   const oldTournament=await Tournament.findById(record.tournamentId).session(session);
   const targetTournament=await Tournament.findById(mappingChanged?mapped:record.tournamentId).session(session);
   if(!oldTournament||!targetTournament||!clubRegistrationOpen(oldTournament)||!clubRegistrationOpen(targetTournament))throw registrationError('אין לתקן שיוך לאחר תחילת טורניר');
   const oldPlayer=record.playerId;
   let next=null;
   if(choice==='new'){
    const parts=fullName.trim().split(/\s+/);
    if(parts.length<2||!city)throw registrationError('שם מלא ועיר נדרשים ליצירת שחקן');
    const players=await Player.find({}).select('firstName lastName city isActive').session(session).lean();
    if(matchRegistration({fullName,city},players).exactCount)throw registrationError('קיים שחקן בשם הזה; יש לבחור אותו או לבדוק כפילות ידנית');
    next=new Player({firstName:parts.shift(),lastName:parts.join(' '),city,playerType:'quarterly',isActive:true});
    await next.save({session});
   }else if(choice!=='review'){
    if(!mongoose.isValidObjectId(choice))throw registrationError('יש לבחור שחקן');
    next=await Player.findById(choice).session(session);
    if(!next?.isActive)throw registrationError('יש לבחור שחקן פעיל');
   }
   const changing=String(oldPlayer||'')!==String(next?._id||'')||mappingChanged||choice==='review';
   if(oldPlayer&&record.state==='registered'&&changing){
    const oldEntry=oldTournament.clubRegistrations.find(r=>String(r.player)===String(oldPlayer));
    const others=await ExternalRegistration.exists({_id:{$ne:record._id},playerId:oldPlayer,tournamentId:oldTournament._id,state:'registered'}).session(session);
    if(!others&&!keepPreviousPlayer&&record.rosterOwned!==false){
     if(!oldEntry)throw registrationError('לשחקן רישום מסוג אחר; נדרש תיקון ידני בניהול הטורניר');
     if(oldEntry.checkedInAt&&!resetArrival)throw registrationError('כבר סומנה הגעה; נדרש אישור איפוס');
     const result=await Tournament.updateOne({_id:oldTournament._id,revision:oldTournament.revision,status:'upcoming',engineVersion:{$ne:'swiss-v1'},phase:{$nin:['running','completed']},'clubRegistrations.player':oldPlayer},{$pull:{clubRegistrations:{player:oldPlayer}},$inc:{currentParticipants:-1,revision:1,__v:1}},{session,runValidators:true});
     if(!result.modifiedCount)throw registrationError('רשימת המשתתפים השתנתה');
    }
   }
   const priorTournament=record.tournamentId;
   if(mappingChanged){
    record.tournamentId=targetTournament._id;record.sourceTournamentId=targetTournament._id;
    if(String(priorTournament)!==String(targetTournament._id))record.transfers.push({from:priorTournament,to:targetTournament._id,at:new Date(),by:actor});
   }
   record.assignmentHistory.push({from:oldPlayer,to:next?._id,at:new Date(),by:actor,reason:mappingChanged?'mapping correction':'identity correction'});
   record.fullName=fullName;record.city=city;record.approvedAlias=false;record.rememberAlias=!!(remember&&next);
   record.sourceNeedsReview=false;record.sourceMissing=false;record.proposedName=undefined;record.proposedCity=undefined;record.proposedTournamentId=undefined;
   if(rotateTicket){
    record.ticketToken=undefined;record.ticketHash=undefined;record.ticketViewToken=undefined;record.ticketViewHash=undefined;
    record.emailStatus='pending';record.emailSentAt=undefined;record.emailMessageId=undefined;record.emailError='';
    record.smsStatus='pending';record.smsSentAt=undefined;record.smsMessageId=undefined;record.smsError='';
   }
   if(!next){
    record.playerId=undefined;record.state='review';record.manualReview=true;record.reason='הוחזר לבדיקה ידנית';record.candidates=[];
    await record.save({session});
   }else if(changing||record.state==='review'){
    await enroll(record,next,session);
   }else{
    record.reason='';record.manualReview=false;await record.save({session});
   }
   return {ok:true};
  });
 });
}
export async function revokeRememberedAlias(integrationId,id){
 return withRegistrationLock(async()=>ExternalRegistration.updateOne({_id:id,integrationId},{$set:{rememberAlias:false,approvedAlias:false}}));
}
