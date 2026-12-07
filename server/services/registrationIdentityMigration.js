import {randomUUID,createHash} from 'node:crypto';
import {RegistrationIntegration,ExternalRegistration} from '../models/registrationIntegrationModel.js';
import {normalizeName} from './registrationMatching.js';
import {readSheet,ensureOwnedColumn,writeOwnedIds,OWNED_ID,validRegistrationId,validateOwnedIds} from './googleRegistrationSheets.js';
import {matchingMappings,withRegistrationLock} from './registrationSync.js';

// TRANSITION ONLY: old immutable hash for matching already imported source rows.
export function legacyRegistrationKey(row,fields,tournamentId=''){
 const name=normalizeName(row[fields.fullName]),city=normalizeName(row[fields.city]);
 const external=fields.externalId?String(row[fields.externalId]||'').trim():'';
 return createHash('sha256').update(JSON.stringify(external?['external',external]:['identity',name,city,String(tournamentId)])).digest('hex');
}
const str=x=>String(x||'');
const target=r=>str(r.sourceTournamentId||r.tournamentId);
const canArchive=r=>!r.ticketToken&&!r.ticketHash&&!r.emailMessageId&&!r.emailSentAt&&!r.smsMessageId&&!r.smsSentAt&&
 !['sent','sending','uncertain'].includes(r.emailStatus)&&!['sent','sending','uncertain'].includes(r.smsStatus);
export function planIdentityMigration(sheet,integration,records){
 validateOwnedIds(sheet.rows);
 const selected=new Map(),assignments=[],archives=[],blockers=[],unmatched=[];
 const fields=integration.fields;
 for(let index=0;index<sheet.rows.length;index++){
  const row=sheet.rows[index];
  if(!row[fields.fullName])continue;
  const maps=matchingMappings(row,integration.mappings);
  if(maps.length!==1){if(row[OWNED_ID])blockers.push({row:index+2,reason:'מיפוי לא חד משמעי'});continue;}
  const tid=str(maps[0].tournamentId),key=legacyRegistrationKey(row,fields,tid);
  const matches=records.filter(r=>r.state!=='superseded'&&(row[OWNED_ID]?str(r.sourceKey)===row[OWNED_ID]:r.sourceKey===key||r.legacySourceKey===key));
  if(matches.length!==1){
   if(matches.length||row[OWNED_ID])blockers.push({row:index+2,reason:'מזהה מקור לא חד משמעי או לא מוכר'});
   else unmatched.push(index+2);
   continue;
  }
  const r=matches[0],rid=str(r._id);
  if(selected.has(rid)||target(r)!==tid||normalizeName(r.fullName)!==normalizeName(row[fields.fullName])||normalizeName(r.city)!==normalizeName(row[fields.city])){
   blockers.push({row:index+2,reason:'זהות או טורניר שונים מהרישום הקיים'});continue;
  }
  selected.set(rid,{record:r,row,index,tid});
  if(!row[OWNED_ID])assignments.push({index,recordId:rid,value:validRegistrationId(r.sourceKey)?r.sourceKey:randomUUID()});
 }
 for(const r of records){
  if(selected.has(str(r._id))||['removed','superseded'].includes(r.state))continue;
  const candidates=[...selected.values()].filter(x=>x.record.state==='registered'&&target(r)===x.tid&&
    (r.playerId?str(r.playerId)===str(x.record.playerId)&&str(r.tournamentId)===str(x.record.tournamentId):
     r.state==='review'&&!r.city&&normalizeName(r.fullName)===normalizeName(x.record.fullName)&&sheet.rows.filter(row=>normalizeName(row[fields.fullName])===normalizeName(r.fullName)&&matchingMappings(row,integration.mappings).some(m=>str(m.tournamentId)===target(r))).length===1));
  if(candidates.length===1&&canArchive(r))archives.push({id:str(r._id),replacement:str(candidates[0].record._id)});
  else blockers.push({name:r.fullName,reason:'רשומה היסטורית ללא התאמה בטוחה או עם כרטיס שהונפק'});
 }
 return {assignments,archives,blockers,matched:selected.size,unmatched};
}
// Explicit admin-only operation, no emails, no tournament/Player mutations.
// Reserve IDs in Mongo first; legacySourceKey makes retries recover after sheet failure.
export async function migrateRegistrationIdentity(id,{apply=false}={}){
 return withRegistrationLock(async()=>{
  const integration=await RegistrationIntegration.findOne({_id:id,deletedAt:null});
  if(!integration||integration.draft)throw new Error('יש להשלים הגדרות אינטגרציה');
  if(integration.identityMigrated)return {alreadyMigrated:true,matched:0,assigned:0,archived:0,blockers:[],unmatched:[]};
  const sheet=apply?await ensureOwnedColumn(integration.spreadsheetId,integration.tab):await readSheet(integration.spreadsheetId,integration.tab);
  const records=await ExternalRegistration.find({integrationId:id}).select('+ticketToken +ticketHash').lean();
  const plan=planIdentityMigration(sheet,integration,records);
  const result={matched:plan.matched,assigned:plan.assignments.length,archived:plan.archives.length,blockers:plan.blockers,unmatched:plan.unmatched,applied:false};
  if(!apply||plan.blockers.length)return result;
  for(const item of plan.assignments){
   const record=records.find(r=>str(r._id)===item.recordId);
   if(record.sourceKey!==item.value)await ExternalRegistration.updateOne({_id:record._id,sourceKey:record.sourceKey},{$set:{sourceKey:item.value,legacySourceKey:record.legacySourceKey||record.sourceKey}});
  }
  await writeOwnedIds(integration.spreadsheetId,integration.tab,sheet,plan.assignments);
  for(const item of plan.archives){
   await ExternalRegistration.updateOne({_id:item.id,integrationId:id},{$set:{state:'superseded',supersededBy:item.replacement,rememberAlias:false,approvedAlias:false}});
  }
  await RegistrationIntegration.updateOne({_id:id},{$set:{identityMigrated:true}});
  await ExternalRegistration.updateMany({integrationId:id},{$unset:{legacySourceKey:1}});
  return {...result,applied:true};
 });
}
