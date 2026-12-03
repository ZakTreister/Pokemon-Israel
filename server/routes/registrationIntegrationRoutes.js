import express from 'express';
import {validSyncTime,applySyncTimeChange} from '../services/registrationSchedule.js';
import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import {protect,admin} from '../middleware/authMiddleware.js';
import Tournament from '../models/tournamentModel.js';
import {RegistrationIntegration,ExternalRegistration,RegistrationEmailTemplate,RegistrationSharingSettings} from '../models/registrationIntegrationModel.js';
import {readSheet,spreadsheetId,validSharingEmail,sharingAccountInfo} from '../services/googleRegistrationSheets.js';
import {syncRegistrationIntegration,resolveRegistration,withRegistrationLock} from '../services/registrationSync.js';
import {getDefaultTemplate,validateTemplate,renderTicket,testValues,newTicket,sendRegistrationTickets,ticketSendQuery} from '../services/registrationEmail.js';
import {sendEmail,validAddress,emailErrorDescription} from '../services/emailService.js';
const router=express.Router();
router.use(protect,admin,(_req,res,next)=>{res.set('Cache-Control','no-store');next();});
const safe=fn=>asyncHandler(async(req,res)=>{try{await fn(req,res);}catch(error){res.status(400).json({message:error?.code==='INVALID_SYNC_TIME'?'יש לבחור שעת סנכרון תקינה בפורמט HH:MM':'הפעולה נכשלה. בדקו את החיבור, הגדרות המיפוי וסטטוס הטורניר.'});}});
const get=async id=>{const row=await RegistrationIntegration.findOne({_id:id,deletedAt:null});if(!row)throw new Error('integration not found');return row;};
router.get('/',safe(async(_req,res)=>res.json(await RegistrationIntegration.find({deletedAt:null}).sort({createdAt:-1}))));
router.get('/tournaments',safe(async(_req,res)=>res.json(await Tournament.find({type:{$in:[null,'quarterly']},status:'upcoming',engineVersion:{$ne:'swiss-v1'},phase:{$nin:['running','completed']}}).select('title date').lean())));
const sharingSettingsId='google-sheets';
router.get('/google-account',safe(async(_req,res)=>{
 const settings=await RegistrationSharingSettings.findById(sharingSettingsId).lean();
 res.json(sharingAccountInfo(settings?.email));
}));
router.put('/google-account',safe(async(req,res)=>{
 const email=typeof req.body.email==='string'?req.body.email.trim():null;
 if(email===null||(email!==''&&!validSharingEmail(email)))return res.status(400).json({message:'יש להזין כתובת חשבון שירות תקינה של Google (gserviceaccount.com)'});
 await RegistrationSharingSettings.updateOne({_id:sharingSettingsId},{$set:{email}},{upsert:true,runValidators:true});
 res.json(sharingAccountInfo(email));
}));
router.get('/email-template',safe(async(_req,res)=>res.json(await getDefaultTemplate())));
router.put('/email-template',safe(async(req,res)=>{
 const template=validateTemplate(req.body.subject,req.body.html);
 await RegistrationEmailTemplate.updateOne({key:'registration'},{$set:template},{upsert:true});
 res.json(template);
}));
router.post('/email-preview',safe(async(req,res)=>{
 const template=validateTemplate(req.body.subject,req.body.html);
 const {subject,html}=renderTicket(template,testValues,newTicket(),{preview:true});
 res.json({subject,html});
}));
router.post('/email-test',safe(async(req,res)=>{
 if(!validAddress(req.body.to))return res.status(400).json({message:'כתובת בדיקה אינה תקינה'});
 let template;
 try{template=validateTemplate(req.body.subject,req.body.html);}catch{return res.status(400).json({message:'תבנית המייל אינה תקינה. בדקו את הנושא, משתני התבנית וקוד ה-QR. [INVALID_TEMPLATE]'});}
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
router.post('/inspect',safe(async(req,res)=>{
 const {tabs,columns,rows}=await readSheet(spreadsheetId(req.body.spreadsheet),String(req.body.tab||''));
 // Only return distinct values for explicitly chosen filter fields, never whole rows.
 const selected=Array.isArray(req.body.filterColumns)?req.body.filterColumns.slice(0,20):[];
 const privateColumns=new Set([...(req.body.privateColumns||[]),...columns.filter(c=>/mail|phone|email|טלפון|מייל|דוא.?ל|נייד/i.test(c))]);
 const values=Object.fromEntries(selected.filter(c=>columns.includes(c)&&!privateColumns.has(c)).map(c=>[c,[...new Set(rows.map(r=>r[c]).filter(v=>v&&!v.includes('@')))].sort().slice(0,1000)]));
 res.json({tabs,columns:columns.filter(Boolean),values});
}));
async function config(body){
 const draft=body.draft===true;
 if(body.syncTime!==undefined&&!validSyncTime(body.syncTime)){const error=new Error('invalid sync time');error.code='INVALID_SYNC_TIME';throw error;}
 const name=String(body.name||'').trim(),tab=String(body.tab||'').trim();
 const input=String(body.spreadsheetId||'').trim();
 const id=input?spreadsheetId(input):'';
 if(!name)throw new Error('integration name required');
 const fields=Object.fromEntries(['fullName','city','externalId','email'].map(k=>[k,String(body.fields?.[k]||'')]));
 if(!Array.isArray(body.filterColumns)||!Array.isArray(body.mappings))throw new Error('invalid configuration');
 const filterColumns=[...new Set(body.filterColumns)];
 if(filterColumns.some(c=>typeof c!=='string'||!c||Object.values(fields).includes(c)||/mail|phone|email|טלפון|מייל|דוא.?ל|נייד/i.test(c)))throw new Error('invalid filter columns');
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
   const {columns}=await readSheet(id,tab);
   if([...Object.values(fields).filter(Boolean),...filterColumns].some(c=>!columns.includes(c)))throw new Error('invalid fields');
 }
 const emailSubject=String(body.emailSubject||''),emailHtml=String(body.emailHtml||'');
 const override=emailSubject||emailHtml?validateTemplate(emailSubject,emailHtml):{subject:'',html:''};
 if(!draft&&body.emailEnabled===true&&!fields.email)throw new Error('email column required');
 return {name,spreadsheetId:id,tab,fields,filterColumns,mappings,draft,...(body.syncTime!==undefined?{syncTime:body.syncTime}:{}),enabled:!draft&&body.enabled===true,emailEnabled:!draft&&body.emailEnabled===true,emailSubject:override.subject,emailHtml:override.html};
}
router.post('/',safe(async(req,res)=>res.status(201).json(await RegistrationIntegration.create(await config(req.body)))));
router.put('/:id',safe(async(req,res)=>{
 const next=await config(req.body);
 await withRegistrationLock(async()=>{
 const current=await get(req.params.id);
 if(await ExternalRegistration.exists({integrationId:current._id})&&(current.spreadsheetId!==next.spreadsheetId||current.tab!==next.tab||['fullName','city','externalId'].some(k=>(current.fields[k]||'')!==next.fields[k])))throw new Error('cannot replace imported source identity');
 // Re-arm under the same lock used by the scheduler; ordinary saves do not reset it.
 applySyncTimeChange(current,next.syncTime);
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
router.get('/:id/registrations',safe(async(req,res)=>{await get(req.params.id);res.json(await ExternalRegistration.find({integrationId:req.params.id}).select('fullName city tournamentId playerId state reason candidates emailStatus emailSentAt emailError').sort({createdAt:-1}).limit(2000));}));
router.get('/:id/ticket-counts',safe(async(req,res)=>{
 const integration=await get(req.params.id);
 const active={integrationId:integration._id,state:'registered'};
 const [pending,sent,failed,uncertain,retryable]=await Promise.all([
   ExternalRegistration.countDocuments({...active,emailStatus:'pending'}),
   ExternalRegistration.countDocuments({...active,emailStatus:'sent'}),
   ExternalRegistration.countDocuments({...active,emailStatus:'failed'}),
   ExternalRegistration.countDocuments({...active,emailStatus:{$in:['sending','uncertain']}}),
   ExternalRegistration.countDocuments(ticketSendQuery(integration._id,{mode:'failed'})),
 ]);
 res.json({pending,sent,failed,uncertain,retryable});
}));
router.post('/:id/sync',safe(async(req,res)=>{
 const integration=await get(req.params.id);
 if(integration.draft)return res.status(409).json({message:'יש להשלים ולשמור את האינטגרציה לפני סנכרון'});
 if(req.body.sendNewEmails===true&&!integration.fields.email)return res.status(400).json({message:'יש להגדיר עמודת מייל לפני סנכרון עם שליחה'});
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
router.post('/:id/send-ticket/:registrationId',safe(async(req,res)=>{
 await get(req.params.id);
 if(!mongoose.isValidObjectId(req.params.registrationId)||!await ExternalRegistration.exists({_id:req.params.registrationId,integrationId:req.params.id,state:'registered'}))return res.status(404).json({message:'רישום לא נמצא'});
 if(req.body.confirm!==true)return res.status(400).json({message:'נדרש אישור שליחה'});
 res.json(await sendRegistrationTickets(req.params.id,{ids:[req.params.registrationId],mode:'resend'}));
}));
router.post('/:id/resolve/:registrationId',safe(async(req,res)=>{
 if((await get(req.params.id)).draft)return res.status(409).json({message:'יש להשלים ולשמור את האינטגרציה לפני טיפול ברישומים'});
 if(!await ExternalRegistration.exists({_id:req.params.registrationId,integrationId:req.params.id}))throw new Error('invalid registration');
 await resolveRegistration(req.params.registrationId,req.body.choice);res.json({ok:true});
}));
export default router;
