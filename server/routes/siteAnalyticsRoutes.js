import express from 'express';
import {authorize,protect} from '../middleware/authMiddleware.js';
import {analyticsEnabled,validateSample,isPublicSample,recordSample,validateRange,report} from '../services/siteAnalytics.js';

// Collection is mounted before the global parser. Never send a request body,
// URL, headers, network identifier or parser error to application logs.
export function createCollectionRouter({enabled=analyticsEnabled,isPublic=isPublicSample,record=recordSample,now=Date.now}={}){
  const router=express.Router();
  let since=now(),used=0,inFlight=0;
  router.post('/collect',(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(!enabled())return res.sendStatus(404);
    if(req.get('Sec-GPC')==='1'||req.get('DNT')==='1')return res.status(204).end();
    if(req.originalUrl!=='/api/site-analytics/collect'||req.headers.authorization||req.headers.cookie||req.headers.referer||
      req.get('Sec-Fetch-Site')!=='same-origin'||!req.is('application/json')||
      !['https://cardschool.co.il','https://www.cardschool.co.il',...(process.env.NODE_ENV==='development'?['http://localhost:5173','http://127.0.0.1:5173']:[])].includes(req.get('Origin')))return res.sendStatus(400);
    if(now()-since>=60000){since=now();used=0;}
    if(used>=1200||inFlight>=8)return res.sendStatus(429);
    used++;next();
  },express.json({limit:'512b',strict:true,inflate:false}),async(req,res)=>{
    const sample=validateSample(req.body);
    if(!sample)return res.sendStatus(400);
    if(inFlight>=8)return res.sendStatus(429);
    inFlight++;
    try{
      if(!await isPublic(sample))return res.sendStatus(400);
      await record(sample);
      return res.status(204).end();
    }catch{return res.sendStatus(503);}
    finally{inFlight--;}
  });
  router.use((err,_req,res,_next)=>res.sendStatus(err.status===413?413:400));
  return router;
}
const reports=express.Router();
reports.get('/report',protect,authorize('admin','content_editor'),async(req,res)=>{
  res.set('Cache-Control','no-store, private');
  if(Object.keys(req.query).some(key=>!['from','to'].includes(key))||!validateRange(req.query.from,req.query.to))return res.status(400).json({message:'יש לבחור טווח תקין של עד 90 ימים'});
  try{
    const data=await report(req.query.from,req.query.to);
    if(!data)return res.status(422).json({message:'יש לבחור טווח תאריכים קצר יותר'});
    res.json({enabled:analyticsEnabled(),...data});
  }catch{res.status(503).json({message:'לא ניתן לטעון את הסטטיסטיקות כרגע'});}
});
export default reports;
