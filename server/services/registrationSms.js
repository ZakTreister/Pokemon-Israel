import {randomBytes,createHash} from 'node:crypto';
import {RegistrationIntegration,ExternalRegistration} from '../models/registrationIntegrationModel.js';
import {ensureOwnedColumn} from './googleRegistrationSheets.js';
import {withRegistrationLock,assertStableRegistrationIdentity} from './registrationSync.js';
import {indexTicketSource,ticketSource,eligibleTournament,tournamentValues,newTicket,ticketHash,ticketBulkRange,ticketNextCursor,testValues} from './registrationEmail.js';
import {sendSms,normalizePhone,renderSms,assertSmsConfigured} from './smsService.js';
import {ticketPng} from './ticketQr.js';

const viewHash=token=>createHash('sha256').update(token).digest('hex');
const viewToken=()=>randomBytes(16).toString('hex');
export const publicTicketUrl=token=>'https://cardschool.co.il/ticket#'+token;
// Shared by manual WhatsApp links and SMS. Reuse previously issued QR and view tokens.
export function ticketLinkCredentials(record){
 const qr=record.ticketToken||newTicket(),view=record.ticketViewToken||viewToken();
 return {ticketToken:qr,ticketHash:ticketHash(qr),ticketViewToken:view,ticketViewHash:viewHash(view)};
}
export function smsQuery(integration,{mode='pending',ids=null,automatic=false,fallbackOnly=false}={}){
 const query={integrationId:integration._id,state:'registered',sourceNeedsReview:{$ne:true},sourceMissing:{$ne:true}};
 if(ids)query._id={$in:ids};
 if(mode==='pending'||mode==='auto')query.smsStatus={$in:[null,'pending']};
 else if(mode==='failed'){query.smsStatus='failed';query.smsMessageId=null;query.smsSentAt=null;}
 else if(mode!=='resend'||!ids?.length)throw new Error('invalid SMS mode');
 if((fallbackOnly||automatic&&integration.smsMode==='fallback')&&integration.fields.email){
  query.emailStatus='failed';query.emailSentAt=null;query.emailMessageId=null;
 }
 return query;
}
const failure=(record,uncertain)=>uncertain||['sending','uncertain'].includes(record.smsStatus)?'uncertain':record.smsStatus==='sent'||record.smsSentAt||record.smsMessageId?'sent':'failed';
export async function sendSmsTicketsLocked(integration,{mode='pending',ids=null,automatic=false,fallbackOnly=false,bulk=false,cursor=null}={}){
 assertSmsConfigured();
 if(integration.draft||integration.deletedAt||!integration.smsEnabled||!integration.fields.phone)throw new Error('יש להפעיל SMS ולהגדיר עמודת טלפון');
 await assertStableRegistrationIdentity(integration._id);
 const sheet=await ensureOwnedColumn(integration.spreadsheetId,integration.tab),index=indexTicketSource(sheet.rows,integration);
 const query=smsQuery(integration,{mode,ids,automatic,fallbackOnly});
 let through=cursor?.through;
 if(bulk){
  if(!through){const last=await ExternalRegistration.findOne(query).sort({_id:-1}).select('_id').lean();through=last?String(last._id):null;}
  if(!through)return {sent:0,failed:0,uncertain:0,skipped:0,remaining:0,nextCursor:null};
  query._id=ticketBulkRange(through,cursor?.after);
 }
 const records=await ExternalRegistration.find(query).select('+ticketToken +ticketHash +ticketViewToken +ticketViewHash').sort({_id:1}).limit(50);
 const remaining=Math.max(0,await ExternalRegistration.countDocuments(query)-records.length);
 const stats={sent:0,failed:0,uncertain:0,skipped:0,remaining};
 if(bulk)stats.nextCursor=ticketNextCursor(through,records,remaining);
 for(const record of records){
  const at=new Date();
  const fail=async(code,status=failure(record,false))=>{await ExternalRegistration.updateOne({_id:record._id},{$set:{smsStatus:status,smsError:code,smsAttemptAt:at}});};
  const source=ticketSource(record,integration,index);
  if(source.error){await fail(source.error);stats.skipped++;continue;}
  const raw=source.row[integration.fields.phone],to=normalizePhone(raw);
  if(!to){await fail(raw?'PHONE_INVALID':'PHONE_MISSING');stats.skipped++;continue;}
  const tournament=await eligibleTournament(record);
  if(!tournament){await fail('TOURNAMENT_NOT_ELIGIBLE');stats.skipped++;continue;}
  const credentials=ticketLinkCredentials(record);
  let body;
  try{body=renderSms(integration.smsTemplate,{...await tournamentValues(record,tournament),ticketUrl:publicTicketUrl(credentials.ticketViewToken)});}
  catch{await fail('SMS_TEMPLATE_INVALID');stats.failed++;continue;}
  await ExternalRegistration.updateOne({_id:record._id},{$set:{...credentials,smsStatus:'sending',smsAttemptAt:at,smsError:''}});
  try{
   const messageId=await sendSms({to,message:body,senderId:integration.smsSenderId});
   await ExternalRegistration.updateOne({_id:record._id},{$set:{smsStatus:'sent',smsMessageId:messageId,smsSentAt:new Date(),smsError:''}});
   stats.sent++;
  }catch(e){
   const status=failure(record,e.code==='SMS_UNCERTAIN');
   await fail(e.code||'SMS_REJECTED',status);stats[status==='uncertain'?'uncertain':'failed']++;
  }
  await new Promise(resolve=>setTimeout(resolve,1000));
 }
 return stats;
}
export async function sendRegistrationSms(id,options){
 return withRegistrationLock(async()=>{
  const integration=await RegistrationIntegration.findOne({_id:id,deletedAt:null});
  if(!integration)throw new Error('אינטגרציה אינה קיימת');
  return sendSmsTicketsLocked(integration,options);
 });
}
export async function sendTestSms({to,template,senderId,dryRun=false}){
 assertSmsConfigured();
 const phone=normalizePhone(to);if(!phone)throw new Error('מספר טלפון לבדיקה אינו תקין');
 return sendSms({to:phone,message:renderSms(template,{...testValues,ticketUrl:publicTicketUrl('demo')}),senderId,dryRun});
}
// A read-only capability, separate from the staff-only check-in token.
// The fragment is never transmitted in the initial browser URL.
export async function getPublicTicket(token){
 if(typeof token!=='string'||!/^[a-f0-9]{32}$/.test(token))return null;
 const records=await ExternalRegistration.find({ticketViewHash:viewHash(token),state:'registered'}).select('+ticketToken').limit(2);
 if(records.length!==1||!records[0].ticketToken)return null;
 const record=records[0],tournament=await eligibleTournament(record);
 if(!tournament)return null;
 const {playerName,tournamentName,tournamentDate,tournamentLocation,doorsOpenTime,gamesStartTime,estimatedEndTime}=await tournamentValues(record,tournament);
 return {playerName,tournamentName,tournamentDate,tournamentLocation,doorsOpenTime,gamesStartTime,estimatedEndTime,qr:'data:image/png;base64,'+ticketPng(record.ticketToken).toString('base64')};
}
