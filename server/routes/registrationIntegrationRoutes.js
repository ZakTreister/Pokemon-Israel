import express from 'express';
import {validRegistrationEndDate} from '../../shared/registrationEndDate.js';
import {validSyncTime,applySyncTimeChange} from '../services/registrationSchedule.js';
import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import {protect,admin} from '../middleware/authMiddleware.js';
import Tournament from '../models/tournamentModel.js';
import Player from '../models/playerModel.js';
import {RegistrationIntegration,ExternalRegistration,RegistrationEmailTemplate} from '../models/registrationIntegrationModel.js';
import {readSheet,spreadsheetId,sharingAccountInfo,ensureOwnedColumn,OWNED_ID} from '../services/googleRegistrationSheets.js';
import {syncRegistrationIntegration,withRegistrationLock,correctRegistration} from '../services/registrationSync.js';
import {getDefaultTemplate,validateTemplate,renderTicket,testValues,newTicket,sendRegistrationTickets,ticketSendQuery,indexTicketSource} from '../services/registrationEmail.js';
import {sendEmail,validAddress,emailErrorDescription,validateSenderName} from '../services/emailService.js';
import {prepareWhatsAppTicket,whatsappAvailability} from '../services/registrationWhatsApp.js';
import {sendRegistrationSms,sendTestSms,smsQuery} from '../services/registrationSms.js';
import {validateSmsTemplate,validateSmsSender,smsConfigured} from '../services/smsService.js';
import {normalizeName} from '../services/registrationMatching.js';
const router=express.Router();
router.use(protect,admin,(_req,res,next)=>{res.set('Cache-Control','no-store');next();});
const safe=fn=>asyncHandler(async(req,res)=>{try{await fn(req,res);}catch(error){res.status(400).json({message:error?.code==='INVALID_END_DATE'?'יש לבחור תאריך סיום תקין':error?.code==='INVALID_SYNC_TIME'?'יש לבחור שעת סנכרון תקינה בפורמט HH:MM':error?.code==='INVALID_ACTIVE_REGISTRATION_ID'?'קיימות הרשמות עם מזהה CardSchool לא תקין; יש לפנות למנהל המערכת':error?.code==='SHEET_WRITE_FAILED'?'נדרשת הרשאת עריכה בגיליון ובעמודת CardSchool':error?.code==='SHEET_ID_CONFLICT'?'נמצא מזהה CardSchool כפול או לא תקין בגיליון':'הפעולה נכשלה. בדקו את החיבור, הגדרות המיפוי וסטטוס הטורניר.'});}});
const get=async id=>{const row=await RegistrationIntegration.findOne({_id:id,deletedAt:null});if(!row)throw new Error('integration not found');return row;};
router.get('/',safe(async(_req,res)=>res.json(await RegistrationIntegration.find({deletedAt:null}).sort({createdAt:-1}))));
router.get('/capabilities',safe(async(_req,res)=>res.json({smsAvailable:smsConfigured()})));
router.get('/tournaments',safe(async(_req,res)=>res.json(await Tournament.find({type:{$in:[null,'quarterly']},status:'upcoming',engineVersion:{$ne:'swiss-v1'},phase:{$nin:['running','completed']}}).select('title date').lean())));
router.get('/google-account',safe(async(_req,res)=>{
 res.json(sharingAccountInfo());
}));
router.get('/email-template',safe(async(_req,res)=>res.json(await getDefaultTemplate())));
router.put('/email-template',safe(async(req,res)=>{
 const template=validateTemplate(req.body.subject,req.body.html,req.body.senderName);
 await RegistrationEmailTemplate.updateOne({key:'registration'},{$set:template},{upsert:true});
 res.json(template);
}));
router.post('/email-preview',safe(async(req,res)=>{
 const template=validateTemplate(req.body.subject,req.body.html,req.body.senderName);
 const {subject,html,senderName}=renderTicket(template,testValues,newTicket(),{preview:true});
 res.json({subject,html,senderName});
}));
router.post('/email-test',safe(async(req,res)=>{
 if(!validAddress(req.body.to))return res.status(400).json({message:'כתובת בדיקה אינה תקינה'});
 let template;
 try{template=validateTemplate(req.body.subject,req.body.html,req.body.senderName);}catch{return res.status(400).json({message:'תבנית המייל אינה תקינה. בדקו את הנושא, משתני התבנית וקוד ה-QR. [INVALID_TEMPLATE]'});}
 let message;
 try{message=renderTicket(template,testValues,newTicket());}catch{return res.status(400).json({message:'יצירת כרטיס הבדיקה נכשלה. בדקו את תבנית המייל. [TICKET_RENDER_FAILED]'});}
 try{
   const id=await sendEmail({to:req.body.to,...message});
   res.json({ok:true,messageId:id});
 }catch(error){
   const description=emailErrorDescription(error);
   res.status(502).json({message:description||'שליחת מייל הבדיקה נכשלה עקב שגיאת שרת. [EMAIL_TEST_FAILED]'});
 }
}));
function requireEndDate(value){
 if(!validRegistrationEndDate(value)){const error=new Error('invalid end date');error.code='INVALID_END_DATE';throw error;}
 return value;
}
router.post('/inspect',safe(async(req,res)=>{
 requireEndDate(req.body.endDate);
 const id=spreadsheetId(req.body.spreadsheet),tab=String(req.body.tab||'');
 let sheet=await readSheet(id,tab),canEdit=null;
 if(tab){try{sheet=await ensureOwnedColumn(id,tab);canEdit=true;}catch(e){if(e.code!=='SHEET_WRITE_FAILED')throw e;canEdit=false;}}
 const {tabs,columns,rows}=sheet;
 // Only return distinct values for explicitly chosen filter fields, never whole rows.
 const selected=Array.isArray(req.body.filterColumns)?req.body.filterColumns.slice(0,20):[];
 const privateColumns=new Set([OWNED_ID,...(req.body.privateColumns||[]),...columns.filter(c=>/mail|phone|email|טלפון|מייל|דוא.?ל|נייד/i.test(c))]);
 const values=Object.fromEntries(selected.filter(c=>columns.includes(c)&&!privateColumns.has(c)).map(c=>[c,[...new Set(rows.map(r=>r[c]).filter(v=>v&&!v.includes('@')))].sort().slice(0,1000)]));
 res.json({tabs,columns:columns.filter(c=>c&&c!==OWNED_ID),values,canEdit});
}));
async function config(body){
 const endDate=requireEndDate(body.endDate);
 const draft=body.draft===true;
 if(body.syncTime!==undefined&&!validSyncTime(body.syncTime)){const error=new Error('invalid sync time');error.code='INVALID_SYNC_TIME';throw error;}
 const name=String(body.name||'').trim(),tab=String(body.tab||'').trim();
 const input=String(body.spreadsheetId||'').trim();
 const id=input?spreadsheetId(input):'';
 if(!name)throw new Error('integration name required');
 const fields=Object.fromEntries(['fullName','city','email','phone'].map(k=>[k,String(body.fields?.[k]||'')]));
 if(!Array.isArray(body.filterColumns)||!Array.isArray(body.mappings))throw new Error('invalid configuration');
 const filterColumns=[...new Set(body.filterColumns)];
 if(filterColumns.some(c=>typeof c!=='string'||!c||c===OWNED_ID||Object.values(fields).includes(c)||/mail|phone|email|טלפון|מייל|דוא.?ל|נייד/i.test(c)))throw new Error('invalid filter columns');
 const mappings=[];
 for(const m of body.mappings){
   const target=m.tournamentId||null;
   if(target&&!mongoose.isValidObjectId(target))throw new Error('invalid tournament');
   if(!Array.isArray(m.rules))throw new Error('invalid rules');
   const rules=[];
   for(const r of m.rules){
     if(!filterColumns.includes(r.column)||!Array.isArray(r.values)||r.values.some(v=>typeof v!=='string'||!v||v.includes('@')))throw new Error('invalid rule');
     const values=[...new Set(r.values)];
     if(values.length)rules.push({column:r.column,values});
   }
   if(!draft&&(!target||!rules.length||!await Tournament.exists({_id:target,type:{$in:[null,'quarterly']},status:'upcoming',engineVersion:{$ne:'swiss-v1'}})))throw new Error('invalid mapping');
   mappings.push({tournamentId:target,rules});
 }
 if(!draft){
   if(!id||!tab||!fields.fullName||!filterColumns.length||!mappings.length)throw new Error('integration incomplete');
   const {columns}=body.enabled===true?await ensureOwnedColumn(id,tab):await readSheet(id,tab);
   if([...Object.values(fields).filter(Boolean),...filterColumns].some(c=>!columns.includes(c)))throw new Error('invalid fields');
 }
 const smsEnabled=body.smsEnabled===true,smsMode=['manual','fallback','both'].includes(body.smsMode)?body.smsMode:'manual';
 if(!draft&&smsEnabled&&!fields.phone)throw new Error('יש להגדיר עמודת טלפון');
 const smsTemplate=validateSmsTemplate(body.smsTemplate),smsSenderId=validateSmsSender(body.smsSenderId);
 const emailSubject=String(body.emailSubject||''),emailHtml=String(body.emailHtml||'');
 const override=emailSubject||emailHtml?validateTemplate(emailSubject,emailHtml):{subject:'',html:''};
 if(!draft&&body.emailEnabled===true&&!fields.email)throw new Error('email column required');
 return {name,endDate,spreadsheetId:id,tab,fields,filterColumns,mappings,draft,smsEnabled:!draft&&smsEnabled,smsMode,smsTemplate,smsSenderId,...(body.syncTime!==undefined?{syncTime:body.syncTime}:{}),enabled:!draft&&body.enabled===true,emailEnabled:!draft&&body.emailEnabled===true,emailSubject:override.subject,emailHtml:override.html,...(body.emailSenderName!==undefined?{emailSenderName:validateSenderName(body.emailSenderName)}:{})};
}
router.post('/',safe(async(req,res)=>res.status(201).json(await RegistrationIntegration.create({...await config(req.body),scheduleConfiguredAt:new Date()}))));
router.put('/:id',safe(async(req,res)=>{
 const next=await config(req.body);
 await withRegistrationLock(async()=>{
 const current=await get(req.params.id);
 if(await ExternalRegistration.exists({integrationId:current._id})&&(current.spreadsheetId!==next.spreadsheetId||current.tab!==next.tab||['fullName','city'].some(k=>(current.fields[k]||'')!==next.fields[k])))throw new Error('cannot replace imported source identity');
 // Re-arm under the same lock used by the scheduler; ordinary saves do not reset it.
 const now=new Date();
  applySyncTimeChange(current,next.syncTime,now);
  current.scheduleConfiguredAt=now;
 Object.assign(current,next);res.json(await current.save());
 });
}));
router.delete('/:id',safe(async(req,res)=>{
 await withRegistrationLock(async()=>{
   const integration=await get(req.params.id);
   integration.deletedAt=new Date();integration.enabled=false;integration.emailEnabled=false;
   await integration.save();
 });
 res.json({ok:true});
}));
router.get('/:id',safe(async(req,res)=>res.json(await get(req.params.id))));
router.get('/:id/registrations',safe(async(req,res)=>{
 const integration=await get(req.params.id);
 const records=await ExternalRegistration.find({integrationId:req.params.id}).select('sourceKey sourceTournamentId fullName city tournamentId playerId state reason candidates emailStatus emailSentAt emailError smsStatus smsSentAt smsError sourceNeedsReview sourceMissing proposedName proposedCity proposedTournamentId supersededBy').populate('playerId','firstName lastName city').populate('tournamentId','title date').populate('proposedTournamentId','title date').sort({createdAt:-1}).limit(2000).lean();
 let sheet=null,index=null;
 // Read once for the whole list, including pending rows that have never attempted email.
 // A sheet outage must not prevent the existing registration list from loading.
 if(!integration.draft&&records.some(r=>r.state==='registered')){
  try{sheet=await readSheet(integration.spreadsheetId,integration.tab,{cacheMetadata:true});index=indexTicketSource(sheet.rows,integration);}catch{sheet=null;index=null;}
 }
 res.json(records.map(record=>{
  const {sourceKey,sourceTournamentId,...visible}=record;
  const availability=sheet&&index?whatsappAvailability({...record,tournamentId:record.tournamentId?._id},integration,index,sheet.columns):{};
  return {...visible,...availability};
 }));
}));
router.get('/:id/ticket-counts',safe(async(req,res)=>{
 const integration=await get(req.params.id);
 const active={integrationId:integration._id,state:'registered',sourceNeedsReview:{$ne:true},sourceMissing:{$ne:true}};
 const [pending,sent,failed,uncertain,retryable]=await Promise.all([
   ExternalRegistration.countDocuments({...active,emailStatus:'pending'}),
   ExternalRegistration.countDocuments({...active,emailStatus:'sent'}),
   ExternalRegistration.countDocuments({...active,emailStatus:'failed'}),
   ExternalRegistration.countDocuments({...active,emailStatus:{$in:['sending','uncertain']}}),
   ExternalRegistration.countDocuments(ticketSendQuery(integration._id,{mode:'failed'})),
 ]);
 const [smsPending,smsSent,smsFailed,smsUncertain,smsFallbackPending,review,history]=await Promise.all([
   ExternalRegistration.countDocuments(smsQuery(integration,{mode:'pending'})),
   ExternalRegistration.countDocuments({...active,smsStatus:'sent'}),
   ExternalRegistration.countDocuments(smsQuery(integration,{mode:'failed'})),
   ExternalRegistration.countDocuments({...active,smsStatus:{$in:['sending','uncertain']}}),
   ExternalRegistration.countDocuments(smsQuery(integration,{mode:'pending',fallbackOnly:true})),
   ExternalRegistration.countDocuments({integrationId:integration._id,$or:[{state:'review'},{state:'registered',$or:[{sourceNeedsReview:true},{sourceMissing:true}]}]}),
   ExternalRegistration.countDocuments({integrationId:integration._id,state:{$in:['removed','superseded']}}),
 ]);
 res.json({pending,sent,failed,uncertain,retryable,smsPending,smsSent,smsFailed,smsUncertain,smsFallbackPending,review,history});
}));
router.post('/:id/sync',safe(async(req,res)=>{
 const integration=await get(req.params.id);
 if(integration.draft)return res.status(409).json({message:'יש להשלים ולשמור את האינטגרציה לפני סנכרון'});
 if(req.body.sendNewEmails===true&&!integration.fields.email&&!(smsConfigured()&&integration.smsEnabled))return res.status(400).json({message:'יש להגדיר עמודת מייל לפני סנכרון עם שליחה'});
 res.json(await syncRegistrationIntegration(integration,req.body.dryRun===true,req.body.sendNewEmails===true));
}));
router.post('/:id/send-tickets',safe(async(req,res)=>{
 if(req.body.confirm!==true)return res.status(400).json({message:'נדרש אישור שליחה'});
 await get(req.params.id);
 const mode=req.body.mode??'pending';
 if(!['pending','failed'].includes(mode))return res.status(400).json({message:'סוג שליחה אינו תקין'});
 const bulk=req.body.bulk===true;
 const cursor=req.body.cursor??null;
 if(cursor&&(!bulk||!mongoose.isValidObjectId(cursor.after)||!mongoose.isValidObjectId(cursor.through)||String(cursor.after)>=String(cursor.through)))return res.status(400).json({message:'סמן המשך שליחה אינו תקין'});
 res.json(await sendRegistrationTickets(req.params.id,{mode,bulk,cursor}));
}));
router.post('/:id/whatsapp-ticket/:registrationId',safe(async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.registrationId))return res.status(404).json({message:'רישום לא נמצא'});
 try{res.json(await prepareWhatsAppTicket(req.params.id,req.params.registrationId));}
 catch(e){if(e.code==='WHATSAPP_TICKET_ERROR')return res.status(409).json({message:e.message});throw e;}
}));
router.post('/:id/send-ticket/:registrationId',safe(async(req,res)=>{
 await get(req.params.id);
 if(!mongoose.isValidObjectId(req.params.registrationId)||!await ExternalRegistration.exists({_id:req.params.registrationId,integrationId:req.params.id,state:'registered'}))return res.status(404).json({message:'רישום לא נמצא'});
 if(req.body.confirm!==true)return res.status(400).json({message:'נדרש אישור שליחה'});
 res.json(await sendRegistrationTickets(req.params.id,{ids:[req.params.registrationId],mode:'resend'}));
}));
router.get('/:id/player-search',safe(async(req,res)=>{
 await get(req.params.id);
 const query=normalizeName(String(req.query.q||'').slice(0,100));
 if(query.length<2)return res.json([]);
 const players=await Player.find({isActive:true}).select('firstName lastName city').lean();
 res.json(players.filter(p=>normalizeName(p.firstName+' '+p.lastName).includes(query)).slice(0,30).map(p=>({id:String(p._id),name:p.firstName+' '+p.lastName,city:p.city||''})));
}));
router.post('/:id/correct/:registrationId',safe(async(req,res)=>{
 if(req.body.confirm!==true)return res.status(400).json({message:'נדרש אישור לתיקון שיוך'});
 try{
  res.json(await correctRegistration(req.params.id,req.params.registrationId,{choice:req.body.choice,rotateTicket:req.body.rotateTicket===true,resetArrival:req.body.resetArrival===true,approveMapping:req.body.approveMapping===true,expectedName:typeof req.body.expectedName==='string'?req.body.expectedName:undefined,expectedCity:typeof req.body.expectedCity==='string'?req.body.expectedCity:undefined,actor:req.user._id}));
 }catch(e){if(e.constructor.name==='RegistrationError')return res.status(409).json({message:e.message});throw e;}
}));
router.post('/sms-test',safe(async(req,res)=>{
 if(!smsConfigured())return res.status(503).json({message:'שירות SMS אינו מוגדר בשרת [SMS_NOT_CONFIGURED]'});
 if(req.body.confirm!==true)return res.status(400).json({message:'נדרש אישור שליחה'});
 try{const id=await sendTestSms({to:req.body.to,template:req.body.template,senderId:req.body.senderId,dryRun:req.body.dryRun===true});res.json({ok:true,messageId:id});}
 catch(e){res.status(400).json({message:'בדיקת SMS נכשלה ['+(e.code||'SMS_INVALID')+']'});}
}));
router.post('/:id/send-sms',safe(async(req,res)=>{
 if(!smsConfigured())return res.status(503).json({message:'שירות SMS אינו מוגדר בשרת [SMS_NOT_CONFIGURED]'});
 if(req.body.confirm!==true)return res.status(400).json({message:'נדרש אישור שליחה'});
 const integration=await get(req.params.id);
 const mode=req.body.mode||'pending',cursor=req.body.cursor??null;
 if(!['pending','failed','fallback'].includes(mode)||cursor&&(!mongoose.isValidObjectId(cursor.after)||!mongoose.isValidObjectId(cursor.through)||String(cursor.after)>=String(cursor.through)))return res.status(400).json({message:'בקשת שליחה לא תקינה'});
 res.json(await sendRegistrationSms(integration._id,{mode:mode==='fallback'?'pending':mode,fallbackOnly:mode==='fallback',bulk:true,cursor}));
}));
router.post('/:id/send-sms/:registrationId',safe(async(req,res)=>{
 if(!smsConfigured())return res.status(503).json({message:'שירות SMS אינו מוגדר בשרת [SMS_NOT_CONFIGURED]'});
 if(req.body.confirm!==true)return res.status(400).json({message:'נדרש אישור שליחה'});
 await get(req.params.id);
 if(!await ExternalRegistration.exists({_id:req.params.registrationId,integrationId:req.params.id,state:'registered'}))return res.status(404).json({message:'רישום לא נמצא'});
 res.json(await sendRegistrationSms(req.params.id,{ids:[req.params.registrationId],mode:'resend'}));
}));
export default router;
