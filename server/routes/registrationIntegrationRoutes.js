import express from 'express';
import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import {protect,admin} from '../middleware/authMiddleware.js';
import Tournament from '../models/tournamentModel.js';
import {RegistrationIntegration,ExternalRegistration} from '../models/registrationIntegrationModel.js';
import {readSheet,spreadsheetId} from '../services/googleRegistrationSheets.js';
import {syncRegistrationIntegration,resolveRegistration} from '../services/registrationSync.js';
const router=express.Router();
router.use(protect,admin,(_req,res,next)=>{res.set('Cache-Control','no-store');next();});
const safe=fn=>asyncHandler(async(req,res)=>{try{await fn(req,res);}catch{res.status(400).json({message:'הפעולה נכשלה. בדקו את החיבור, הגדרות המיפוי וסטטוס הטורניר.'});}});
const get=async id=>{const row=await RegistrationIntegration.findById(id);if(!row)throw new Error('integration not found');return row;};
router.get('/',safe(async(_req,res)=>res.json(await RegistrationIntegration.find().sort({createdAt:-1}))));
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
 const id=spreadsheetId(body.spreadsheetId);
 const name=String(body.name||'').trim(),tab=String(body.tab||'').trim();
 const {columns}=await readSheet(id,tab);
 const fields=Object.fromEntries(['fullName','city','externalId','email'].map(k=>[k,String(body.fields?.[k]||'')]));
 const filterColumns=[...new Set(body.filterColumns||[])];
 if(!name||!tab||!fields.fullName||!filterColumns.length||[...Object.values(fields).filter(Boolean),...filterColumns].some(c=>!columns.includes(c))||filterColumns.some(c=>c===fields.email||c===fields.fullName))throw new Error('invalid fields');
 const mappings=[];
 for(const m of body.mappings||[]){
   if(!mongoose.isValidObjectId(m.tournamentId)||!await Tournament.exists({_id:m.tournamentId,type:{$in:[null,'quarterly']},status:'upcoming',engineVersion:{$ne:'swiss-v1'}}))throw new Error('invalid tournament');
   const rules=(m.rules||[]).map(r=>({column:r.column,values:[...new Set(r.values||[])].filter(v=>typeof v==='string'&&v&&!v.includes('@'))}));
   if(!rules.length||rules.some(r=>!filterColumns.includes(r.column)||!r.values.length))throw new Error('invalid mapping');
   mappings.push({tournamentId:m.tournamentId,rules});
 }
 return {name,spreadsheetId:id,tab,fields,filterColumns,mappings,enabled:body.enabled===true};
}
router.post('/',safe(async(req,res)=>res.status(201).json(await RegistrationIntegration.create(await config(req.body)))));
router.put('/:id',safe(async(req,res)=>{
 const current=await get(req.params.id);const next=await config(req.body);
 if(await ExternalRegistration.exists({integrationId:current._id})&&(current.spreadsheetId!==next.spreadsheetId||current.tab!==next.tab||['fullName','city','externalId'].some(k=>(current.fields[k]||'')!==next.fields[k])))throw new Error('cannot replace imported source identity');
 Object.assign(current,next);res.json(await current.save());
}));
router.get('/:id/registrations',safe(async(req,res)=>res.json(await ExternalRegistration.find({integrationId:req.params.id}).select('fullName city tournamentId playerId state reason candidates emailStatus').sort({createdAt:-1}).limit(2000))));
router.post('/:id/sync',safe(async(req,res)=>res.json(await syncRegistrationIntegration(await get(req.params.id),req.body.dryRun===true))));
router.post('/:id/resolve/:registrationId',safe(async(req,res)=>{
 if(!await ExternalRegistration.exists({_id:req.params.registrationId,integrationId:req.params.id}))throw new Error('invalid registration');
 await resolveRegistration(req.params.registrationId,req.body.choice);res.json({ok:true});
}));
export default router;
