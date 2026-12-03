import {randomBytes,createHash} from 'node:crypto';
import Tournament from '../models/tournamentModel.js';
import Event from '../models/eventModel.js';
import Player from '../models/playerModel.js';
import User from '../models/userModel.js';
import {RegistrationIntegration,ExternalRegistration,RegistrationEmailTemplate} from '../models/registrationIntegrationModel.js';
import {clubRegistrationOpen} from '../../shared/tournamentDomain.js';
import {sanitizeRichHtml} from '../../shared/richHtml.js';
import {readSheet} from './googleRegistrationSheets.js';
import {registrationKey,matchingMappings,withRegistrationLock} from './registrationSync.js';
import {normalizeName} from './registrationMatching.js';
import {sendEmail,validAddress} from './emailService.js';
import {ticketPng} from './ticketQr.js';

export const defaultTemplate={
 subject:'אישור הרשמה – {{tournamentName}}',
 html:'<h2>איזה כיף! נרשמתם בהצלחה</h2><p>הרשמתו של {{playerName}} לטורניר התקבלה.</p><p>טורניר: {{tournamentName}}</p><p>תאריך: {{tournamentDate}}</p><p>מיקום: {{tournamentLocation}}</p><p>יש להציג את כרטיס הכניסה לשופט בהגעה:</p><p>{{qrCode}}</p><p>נתראה, צוות קארדסקול</p>'
};
export const variables=['playerName','tournamentName','tournamentDate','tournamentLocation','tournamentUrl','eventName','qrCode'];
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ticketHash=token=>createHash('sha256').update(token).digest('hex');
export const newTicket=()=> 'CS:'+randomBytes(16).toString('hex').toUpperCase();
export const testValues={playerName:'שחקן לדוגמה',tournamentName:'טורניר לדוגמה',tournamentDate:'10.12.2026',tournamentLocation:'אולם לדוגמה',tournamentUrl:'https://cardschool.co.il/events',eventName:'אירוע לדוגמה'};
export function validateTemplate(subject,html){
 if(typeof subject!=='string'||!subject.trim()||subject.length>200||/[\r\n]/.test(subject)||typeof html!=='string'||!html.includes('{{qrCode}}'))throw new Error('נושא ותוכן עם משתנה QR נדרשים');
 const sanitized=sanitizeRichHtml(html);
 for(const match of (subject+' '+sanitized).matchAll(/\{\{(\w+)\}\}/g)){
   if(!variables.includes(match[1])||(match[1]==='qrCode'&&subject.includes(match[0])))throw new Error('משתנה מייל לא מוכר');
 }
 // Variables may be inserted in text, not HTML attributes.
 if(/<[^>]*\{\{[^>]*>/g.test(sanitized))throw new Error('יש להוסיף משתנים כטקסט בלבד');
 return {subject:subject.trim(),html:sanitized};
}
export async function getDefaultTemplate(){
 const saved=await RegistrationEmailTemplate.findOne({key:'registration'}).lean();
 return saved?{subject:saved.subject,html:saved.html}:defaultTemplate;
}
export async function effectiveTemplate(integration){
 return integration.emailSubject&&integration.emailHtml?{subject:integration.emailSubject,html:integration.emailHtml}:getDefaultTemplate();
}
export function renderTicket(template,values,token,{preview=false}={}){
 const {subject,html}=validateTemplate(template.subject,template.html);
 const replace=(text,escaped)=>text.replace(/\{\{(\w+)\}\}/g,(_,k)=>escaped?escape(values[k]):String(values[k]??''));
 const finalSubject=replace(subject,false).replace(/[\r\n]/g,' ').slice(0,300);
 const qr=preview?'<p>כרטיס QR יופיע כאן בעת השליחה</p>':'<img src="cid:cardschool-ticket" width="264" height="264" alt="כרטיס כניסה QR" /><br/><span dir="ltr">'+escape(token)+'</span>';
 const rendered=replace(html.replaceAll('{{qrCode}}','CARDSCHOOLQRPLACEHOLDER'),true).replaceAll('CARDSCHOOLQRPLACEHOLDER',qr);
 const url=escape(values.tournamentUrl);
 const body='<div dir="rtl" style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172554"><div style="background:#172554;color:white;padding:20px;text-align:center;font-size:24px">CARDSCHOOL</div><div style="padding:20px">'+rendered+'<p><a href="'+url+'">לפרטי הטורניר</a></p></div></div>';
 const text=replace(html.replaceAll('{{qrCode}}',token).replace(/<[^>]+>/g,' '),false)+'\n'+values.tournamentUrl;
 return {subject:finalSubject,html:body,text,qr:preview?null:ticketPng(token)};
}
async function eligibleTournament(record){
 const tournament=await Tournament.findById(record.tournamentId);
 if(!tournament||!clubRegistrationOpen(tournament))return null;
 const player=await Player.findById(record.playerId).select('isActive user');
 if(!player?.isActive)return null;
 const direct=tournament.clubRegistrations.some(r=>String(r.player)===String(record.playerId));
 if(direct)return tournament;
 const users=await User.find({$or:[{player:record.playerId},...(player.user?[{_id:player.user}]:[])]}).select('_id role').lean();
 return tournament.participants.some(r=>users.some(u=>String(u._id)===String(r.user)&&!['admin','judge'].includes(u.role)))?tournament:null;
}
async function tournamentValues(record,tournament){
 const event=tournament.eventId?await Event.findById(tournament.eventId).select('title').lean():null;
 return {playerName:record.fullName,tournamentName:tournament.title,tournamentDate:new Intl.DateTimeFormat('he-IL',{timeZone:'Asia/Jerusalem',dateStyle:'short'}).format(new Date(tournament.date)),tournamentLocation:tournament.location||'',tournamentUrl:'https://cardschool.co.il/tournaments/'+tournament._id,eventName:event?.title||''};
}
export async function sendTestTicket(integration,to){
 const template=await effectiveTemplate(integration);
 return sendEmail({to,...renderTicket(template,testValues,newTicket())});
}
// Caller holds global registration lock. No parent addresses are persisted.
export async function sendTicketsLocked(integration,{ids=null,mode='pending',rows=null}={}){
 if(integration.draft||integration.deletedAt||!integration.fields.email)throw new Error('יש להגדיר עמודת מייל ולשמור את האינטגרציה');
 const template=await effectiveTemplate(integration);
 validateTemplate(template.subject,template.html);
 const source=rows??(await readSheet(integration.spreadsheetId,integration.tab)).rows;
 const sourceByKey=new Map();
 for(const row of source){
   if(!row[integration.fields.fullName])continue;
   const maps=matchingMappings(row,integration.mappings);
   if(maps.length!==1)continue;
   const key=registrationKey(row,integration.fields,maps[0].tournamentId);
   const list=sourceByKey.get(key)||[];
   list.push({row,tournamentId:maps[0].tournamentId});sourceByKey.set(key,list);
 }
 const query={integrationId:integration._id,state:'registered'};
 if(ids)query._id={$in:ids};
 if(mode==='pending')query.emailStatus='pending';
 else if(mode==='auto')query.emailStatus='pending';
 const records=await ExternalRegistration.find(query).select('+ticketToken +ticketHash').sort({createdAt:1}).limit(50);
 const stats={sent:0,failed:0,uncertain:0,skipped:0,remaining:Math.max(0,await ExternalRegistration.countDocuments(query)-records.length)};
 for(const record of records){
   const matches=sourceByKey.get(record.sourceKey)||[];
   const sourceRow=matches.length===1?matches[0]:null;
   const row=sourceRow?.row;
   const address=row?.[integration.fields.email]?.trim();
   if(!row||String(sourceRow.tournamentId)!==String(record.tournamentId)||normalizeName(row[integration.fields.fullName])!==normalizeName(record.fullName)||normalizeName(row[integration.fields.city])!==normalizeName(record.city)||!validAddress(address)){
     await ExternalRegistration.updateOne({_id:record._id},{$set:{emailStatus:record.emailStatus==='sent'?'sent':'failed',emailError:'כתובת חסרה או התאמת שורת המקור אינה חד-משמעית'}});
     stats.skipped++;continue;
   }
   const tournament=await eligibleTournament(record);
   if(!tournament){await ExternalRegistration.updateOne({_id:record._id},{$set:{emailStatus:record.emailStatus==='sent'?'sent':'failed',emailError:'המשתתף אינו רשום לטורניר פתוח'}});stats.skipped++;continue;}
   const token=record.ticketToken||newTicket();
   let rendered;
   try{rendered=renderTicket(template,await tournamentValues(record,tournament),token);}
   catch{await ExternalRegistration.updateOne({_id:record._id},{$set:{emailStatus:record.emailStatus==='sent'?'sent':'failed',emailError:'יצירת כרטיס נכשלה'}});stats.failed++;continue;}
   await ExternalRegistration.updateOne({_id:record._id},{$set:{ticketToken:token,ticketHash:ticketHash(token),emailStatus:'sending',emailError:''}});
   let messageId;
   try{messageId=await sendEmail({to:address,...rendered});}
   catch(e){
     const uncertain=e.message==='SES_UNCERTAIN';
     await ExternalRegistration.updateOne({_id:record._id},{$set:{emailStatus:uncertain?'uncertain':'failed',emailError:uncertain?'לא ידוע אם המייל התקבל ב-SES; יש לבדוק לפני שליחה חוזרת':'שליחת SES נכשלה'}});
     stats[uncertain?'uncertain':'failed']++;continue;
   }
   await ExternalRegistration.updateOne({_id:record._id},{$set:{emailStatus:'sent',emailSentAt:new Date(),emailMessageId:messageId,emailError:''}});
   stats.sent++;
   await new Promise(resolve=>setTimeout(resolve,100));
 }
 return stats;
}
export async function sendRegistrationTickets(id,options){
 return withRegistrationLock(async()=>{
   const integration=await RegistrationIntegration.findOne({_id:id,deletedAt:null});
   if(!integration)throw new Error('אינטגרציה לא נמצאה');
   return sendTicketsLocked(integration,options);
 });
}
