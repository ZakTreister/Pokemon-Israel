import SiteSettings from '../models/siteSettingsModel.js';
import Event from '../models/eventModel.js';
import Update from '../models/updateModel.js';
import {defaultHomepage,HOME_BANNER_IMAGES,HOME_MODES,HOME_IMAGE_ENTITY_ID,validHomeLink} from '../../shared/homepage.js';
import {publicMediaUrl} from './storage/mediaMetadata.js';
import {resolveUpload,finishAttachment} from './mediaUpload.js';
import {fail} from '../utils/httpError.js';
const idPattern=/^[a-f0-9]{24}$/i;
export function homepageView(record){
 return {...defaultHomepage(),...(record?.homepage||{}),imageUrl:publicMediaUrl(record?.homepageImageMedia),
  ...Object.fromEntries(HOME_BANNER_IMAGES.map(({urlField,mediaField})=>[urlField,publicMediaUrl(record?.[mediaField])]))};
}
export function homepageFields(input){
 if(!input||!HOME_MODES.includes(input.mode))fail(400,'סוג תוכן ראשי אינו תקין');
 const fields=defaultHomepage();
 delete fields.imageUrl;
 for(const {urlField} of HOME_BANNER_IMAGES)delete fields[urlField];
 fields.mode=input.mode;
 for(const [key,max] of Object.entries({title:140,description:500,ctaText:80,ctaUrl:2048,expiresOn:10})){
  const value=input[key]??'';
  if(typeof value!=='string'||value.length>max)fail(400,'שדה תוכן ראשי אינו תקין');
  fields[key]=value.trim();
 }
 if(!validHomeLink(fields.ctaUrl))fail(400,'יש להזין קישור פנימי או HTTPS תקין');
 if(fields.expiresOn&&(!/^\d{4}-\d{2}-\d{2}$/.test(fields.expiresOn)||Number.isNaN(Date.parse(fields.expiresOn))||new Date(fields.expiresOn).toISOString().slice(0,10)!==fields.expiresOn))fail(400,'תאריך הסרת הבלטה אינו תקין');
 if(fields.mode==='event'||fields.mode==='news'){
  if(typeof input.id!=='string'||!idPattern.test(input.id))fail(400,'יש לבחור תוכן מפורסם');
  fields.id=input.id.toLowerCase();
 }
 if(fields.mode==='custom'&&(!fields.title||!fields.ctaUrl||!fields.ctaText))fail(400,'יש להזין כותרת, טקסט כפתור וקישור');
 for(const key of ['focusX','focusY','mobileFocusX','mobileFocusY']){
  const value=input[key]??50;
  if(!Number.isInteger(value)||value<0||value>100)fail(400,'מיקוד תמונה אינו תקין');
  fields[key]=value;
 }
 if(input.items!==undefined){
  if(!Array.isArray(input.items)||input.items.length>4)fail(400,'אפשר לבחור עד ארבעה כרטיסי תוכן');
  const keys=new Set();
  fields.items=input.items.map(item=>{
   if(!item||!['event','news'].includes(item.kind)||typeof item.id!=='string'||!idPattern.test(item.id))fail(400,'כרטיס תוכן אינו תקין');
   const id=item.id.toLowerCase(),key=item.kind+':'+id;
   if(keys.has(key))fail(400,'אין לבחור אותו כרטיס פעמיים');
   keys.add(key);return {kind:item.kind,id};
  });
 }
 return fields;
}
async function assertPublished({kind,id}){
 if(kind==='event'){
  if(!await Event.exists({_id:id,status:'published'}))fail(400,'האירוע אינו מפורסם');
 }else{
  const update=await Update.findOne({_id:id,published:{$ne:false},showInNews:{$ne:false}}).select('eventId').lean();
  if(!update||(update.eventId&&!await Event.exists({_id:update.eventId,status:'published'})))fail(400,'הכתבה אינה מפורסמת בחדשות');
 }
}
export async function getHomepageSettings(){return homepageView(await SiteSettings.findById('site').lean());}
export async function saveHomepageSettings(req){
 const fields=homepageFields(req.body);
 const refs=[...fields.items,...(['event','news'].includes(fields.mode)?[{kind:fields.mode,id:fields.id}]:[])];
 await Promise.all(refs.map(assertPublished));
 const previous=await SiteSettings.findById('site').lean();
 const targets=[{mediaField:'homepageImageMedia',purpose:'homepage-image',entityId:HOME_IMAGE_ENTITY_ID},...HOME_BANNER_IMAGES];
 const attachments=await Promise.all(targets.map(async({mediaField,purpose,entityId})=>({
  mediaField,previousMedia:previous?.[mediaField],
  attachment:await resolveUpload(req,purpose,entityId,previous?.[mediaField]),
 })));
 const mediaUpdates=Object.fromEntries(attachments.filter(({attachment})=>attachment).map(({mediaField,attachment})=>[mediaField,attachment.media]));
 const record=await SiteSettings.findOneAndUpdate({_id:'site'},{$set:{homepage:fields,...mediaUpdates}},{upsert:true,new:true,runValidators:true}).lean();
 await Promise.all(attachments.map(({attachment,previousMedia})=>finishAttachment(req,attachment,previousMedia)));
 return homepageView(record);
}
