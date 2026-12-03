import express from 'express';
import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import {protect,admin} from '../middleware/authMiddleware.js';
import Tournament from '../models/tournamentModel.js';
import {RegistrationIntegration,ExternalRegistration} from '../models/registrationIntegrationModel.js';
import {readSheet,spreadsheetId} from '../services/googleRegistrationSheets.js';
import {syncRegistrationIntegration,resolveRegistration,withRegistrationLock} from '../services/registrationSync.js';
const router=express.Router();
router.use(protect,admin,(_req,res,next)=>{res.set('Cache-Control','no-store');next();});
const safe=fn=>asyncHandler(async(req,res)=>{try{await fn(req,res);}catch{res.status(400).json({message:'הפעולה נכשלה. בדקו את החיבור, הגדרות המיפוי וסטטוס הטורניר.'});}});
const get=async id=>{const row=await RegistrationIntegration.findOne({_id:id,deletedAt:null});if(!row)throw new Error('integration not found');return row;};
router.get('/',safe(async(_req,res)=>res.json(await RegistrationIntegration.find({deletedAt:null}).sort({createdAt:-1}))));
router.get('/tournaments',safe(async(_req,res)=>res.json(await Tournament.find({type:{$in:[null,'quarterly']},status:'upcoming',engineVersion:{$ne:'swiss-v1'},phase:{$nin:['running','completed']}}).select('title date').lean())));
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
 return {name,spreadsheetId:id,tab,fields,filterColumns,mappings,draft,enabled:!draft&&body.enabled===true};
}
router.post('/',safe(async(req,res)=>res.status(201).json(await RegistrationIntegration.create(await config(req.body)))));
router.put('/:id',safe(async(req,res)=>{
 const current=await get(req.params.id);const next=await config(req.body);
 if(await ExternalRegistration.exists({integrationId:current._id})&&(current.spreadsheetId!==next.spreadsheetId||current.tab!==next.tab||['fullName','city','externalId'].some(k=>(current.fields[k]||'')!==next.fields[k])))throw new Error('cannot replace imported source identity');
 Object.assign(current,next);res.json(await current.save());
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
router.get('/:id/registrations',safe(async(req,res)=>res.json(await ExternalRegistration.find({integrationId:req.params.id}).select('fullName city tournamentId playerId state reason candidates emailStatus').sort({createdAt:-1}).limit(2000))));
router.post('/:id/sync',safe(async(req,res)=>{
 const integration=await get(req.params.id);
 if(integration.draft)return res.status(409).json({message:'יש להשלים ולשמור את האינטגרציה לפני סנכרון'});
 res.json(await syncRegistrationIntegration(integration,req.body.dryRun===true));
}));
router.post('/:id/resolve/:registrationId',safe(async(req,res)=>{
 if((await get(req.params.id)).draft)return res.status(409).json({message:'יש להשלים ולשמור את האינטגרציה לפני טיפול ברישומים'});
 if(!await ExternalRegistration.exists({_id:req.params.registrationId,integrationId:req.params.id}))throw new Error('invalid registration');
 await resolveRegistration(req.params.registrationId,req.body.choice);res.json({ok:true});
}));
export default router;
