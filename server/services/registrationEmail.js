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
import {sendEmail,validAddress,emailErrorDescription,DEFAULT_SENDER_NAME,validateSenderName} from './emailService.js';
import {ticketPng} from './ticketQr.js';

export const defaultTemplate={
 senderName:DEFAULT_SENDER_NAME,
 subject:'אישור הרשמה – {{tournamentName}}',
 html:'<h2>איזה כיף! נרשמתם בהצלחה</h2><p>הרשמתו של {{playerName}} לטורניר התקבלה.</p><p>טורניר: {{tournamentName}}</p><p>תאריך: {{tournamentDate}}</p><p>מיקום: {{tournamentLocation}}</p><p>יש להציג את כרטיס הכניסה לשופט בהגעה:</p><p>{{qrCode}}</p><p>נתראה, צוות קארדסקול</p>'
};
export const variables=['playerName','tournamentName','tournamentDate','tournamentLocation','doorsOpenTime','gamesStartTime','estimatedEndTime','tournamentUrl','eventName','qrCode'];
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ticketHash=token=>createHash('sha256').update(token).digest('hex');
export const newTicket=()=> 'CS:'+randomBytes(16).toString('hex').toUpperCase();
export const testValues={playerName:'שחקן לדוגמה',tournamentName:'טורניר לדוגמה',tournamentDate:'10.12.2026',tournamentLocation:'אולם לדוגמה',doorsOpenTime:'14:00',gamesStartTime:'14:30',estimatedEndTime:'17:00',tournamentUrl:'https://cardschool.co.il/events',eventName:'אירוע לדוגמה'};
export function validateTemplate(subject,html,senderName=''){
 if(typeof subject!=='string'||!subject.trim()||subject.length>200||/[\r\n]/.test(subject)||typeof html!=='string'||!html.includes('{{qrCode}}'))throw new Error('נושא ותוכן עם משתנה QR נדרשים');
 const sanitized=sanitizeRichHtml(html);
 for(const match of (subject+' '+sanitized).matchAll(/\{\{(\w+)\}\}/g)){
   if(!variables.includes(match[1])||(match[1]==='qrCode'&&subject.includes(match[0])))throw new Error('משתנה מייל לא מוכר');
 }
 // Variables may be inserted in text, not HTML attributes.
 if(/<[^>]*\{\{[^>]*>/g.test(sanitized))throw new Error('יש להוסיף משתנים כטקסט בלבד');
 return {subject:subject.trim(),html:sanitized,senderName:validateSenderName(senderName)};
}
export async function getDefaultTemplate(){
 const saved=await RegistrationEmailTemplate.findOne({key:'registration'}).lean();
 return saved?{subject:saved.subject,html:saved.html,senderName:validateSenderName(saved.senderName)||DEFAULT_SENDER_NAME}:defaultTemplate;
}
export async function effectiveTemplate(integration){
 return resolveEmailTemplate(integration,await getDefaultTemplate());
}
export function resolveEmailTemplate(integration,general=defaultTemplate){
 const content=integration.emailSubject&&integration.emailHtml?{subject:integration.emailSubject,html:integration.emailHtml}:general;
 return {...content,senderName:validateSenderName(integration.emailSenderName)||validateSenderName(general.senderName)||DEFAULT_SENDER_NAME};
}
export function renderTicket(template,values,token,{preview=false}={}){
 const {subject,html,senderName}=validateTemplate(template.subject,template.html,template.senderName);
 const replace=(text,escaped)=>text.replace(/\{\{(\w+)\}\}/g,(_,k)=>escaped?escape(values[k]):String(values[k]??''));
 const finalSubject=replace(subject,false).replace(/[\r\n]/g,' ').slice(0,300);
 const qr=preview?'<p>כרטיס QR יופיע כאן בעת השליחה</p>':'<img src="cid:cardschool-ticket" width="264" height="264" alt="כרטיס כניסה QR" /><br/><span dir="ltr">'+escape(token)+'</span>';
 const rendered=replace(html.replaceAll('{{qrCode}}','CARDSCHOOLQRPLACEHOLDER'),true).replaceAll('CARDSCHOOLQRPLACEHOLDER',qr);
 const url=escape(values.tournamentUrl);
 const body='<div dir="rtl" style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172554"><div style="background:#172554;color:white;padding:20px;text-align:center;font-size:24px">CARDSCHOOL</div><div style="padding:20px">'+rendered+'<p><a href="'+url+'">לפרטי הטורניר</a></p></div></div>';
 const text=replace(html.replaceAll('{{qrCode}}',token).replace(/<[^>]+>/g,' '),false)+'\n'+values.tournamentUrl;
 return {subject:finalSubject,senderName:senderName||DEFAULT_SENDER_NAME,html:body,text,qr:preview?null:ticketPng(token)};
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
 return {playerName:record.fullName,tournamentName:tournament.title,tournamentDate:new Intl.DateTimeFormat('he-IL',{timeZone:'Asia/Jerusalem',dateStyle:'short'}).format(new Date(tournament.date)),tournamentLocation:tournament.location||'',doorsOpenTime:tournament.doorsOpenTime||'',gamesStartTime:tournament.gamesStartTime||'',estimatedEndTime:tournament.estimatedEndTime||'',tournamentUrl:'https://cardschool.co.il/tournaments/'+tournament._id,eventName:event?.title||''};
}
export async function sendTestTicket(integration,to){
 const template=await effectiveTemplate(integration);
 return sendEmail({to,...renderTicket(template,testValues,newTicket())});
}
// Source identity must remain exact. Never guess the recipient of an existing ticket.
export function indexTicketSource(rows,integration){
 const {fields,mappings}=integration;
 const entries=rows.map(row=>({row,maps:matchingMappings(row,mappings)}));
 const external=new Map(),identity=new Map();
 for(const entry of entries){
   const {row}=entry;
   const index=(map,key)=>{const list=map.get(key)||[];list.push(entry);map.set(key,list);};
   if(fields.externalId&&String(row[fields.externalId]||'').trim()){
     index(external,registrationKey(row,fields));
   }else if(row[fields.fullName]){
     // Index fallback identities independently of mapping; inspect the mapping later.
     index(identity,registrationKey(row,fields,''));
   }
 }
 return {external,identity};
}
export function ticketRecipient(record,integration,index,columns=null){
 const fields=integration.fields;
 const sourceTournamentId=record.sourceTournamentId||record.tournamentId;
 const error=(code,message)=>({error:message+' ['+code+']'});
 if(!fields.email)return error('EMAIL_COLUMN_UNSET','לא הוגדרה עמודת מייל באינטגרציה');
 if(columns&&!columns.includes(fields.email))return error('EMAIL_COLUMN_MISSING','עמודת המייל שהוגדרה אינה קיימת בגיליון');
 // An external key can be recovered from the ledger without storing raw transaction IDs.
 let matches=index.external.get(record.sourceKey)||[];
 if(matches.length>1)return error('SOURCE_DUPLICATE','נמצאו מספר שורות עם אותו מזהה רישום בגיליון');
 if(!matches.length){
   const identityKey=registrationKey({[fields.fullName]:record.fullName,...(fields.city?{[fields.city]:record.city}: {})},{...fields,externalId:''},'');
   const candidates=(index.identity.get(identityKey)||[]).filter(e=>registrationKey(e.row,fields,sourceTournamentId)===record.sourceKey);
   const targeted=candidates.filter(e=>e.maps.some(m=>String(m.tournamentId)===String(sourceTournamentId)));
   // A child may register in separate tournaments when no external ID is configured.
   matches=targeted.length?targeted:candidates;
   if(matches.length>1)return error('SOURCE_DUPLICATE','נמצאו מספר שורות המתאימות לרישום; לא ניתן לבחור נמען בבטחה');
 }
 if(!matches.length)return error('SOURCE_NOT_FOUND','שורת הרישום המקורית לא נמצאה; בדקו את מזהה הרישום, השם והעיר בגיליון');
 const {row,maps}=matches[0];
 if(maps.length>1)return error('SOURCE_MAPPING_AMBIGUOUS','שורת הרישום מתאימה למספר מיפויי טורנירים');
 if(!maps.length)return error('SOURCE_UNMAPPED','שורת הרישום אינה מתאימה עוד למיפוי באינטגרציה');
 if(String(maps[0].tournamentId)!==String(sourceTournamentId))return error('SOURCE_TOURNAMENT_CHANGED','שורת הרישום ממופה לטורניר אחר');
 if(normalizeName(row[fields.fullName])!==normalizeName(record.fullName))return error('SOURCE_NAME_CHANGED','שם השחקן בגיליון שונה מהשם שנקלט במקור');
 if(normalizeName(row[fields.city])!==normalizeName(record.city))return error('SOURCE_CITY_CHANGED','עיר השחקן בגיליון שונה מהעיר שנקלטה במקור');
 const address=String(row[fields.email]||'').trim();
 if(!address)return error('EMAIL_MISSING','כתובת המייל חסרה בשורת הרישום');
 if(!validAddress(address))return error('EMAIL_INVALID','כתובת המייל בשורת הרישום אינה תקינה');
 return {address};
}
export function ticketSendQuery(integrationId,{ids=null,mode='pending'}={}){
 const query={integrationId,state:'registered'};
 if(ids)query._id={$in:ids};
 if(mode==='pending'||mode==='auto')query.emailStatus='pending';
 else if(mode==='failed'){
   // Prior confirmed delivery and ambiguous outcomes must never enter a bulk retry.
   query.emailStatus='failed';query.emailSentAt=null;query.emailMessageId=null;
 }else if(mode!=='resend'||!ids?.length)throw new Error('invalid ticket send mode');
 return query;
}
export function definiteFailureStatus(record){
 if(record.emailStatus==='uncertain'||record.emailStatus==='sending')return 'uncertain';
 if(record.emailStatus==='sent'||record.emailSentAt||record.emailMessageId)return 'sent';
 return 'failed';
}
export function ticketBulkRange(through,after=null){
 return {$lte:through,...(after?{$gt:after}:{})};
}
export function ticketNextCursor(through,records,remaining){
 return remaining>0&&records.length?{through,after:String(records.at(-1)._id)}:null;
}
// Caller holds global registration lock. No parent addresses are persisted.
export async function sendTicketsLocked(integration,{ids=null,mode='pending',rows=null,bulk=false,cursor=null}={}){
 if(integration.draft||integration.deletedAt||!integration.fields.email)throw new Error('יש להגדיר עמודת מייל ולשמור את האינטגרציה');
 const template=await effectiveTemplate(integration);
 validateTemplate(template.subject,template.html,template.senderName);
 const sheet=rows?{rows,columns:null}:await readSheet(integration.spreadsheetId,integration.tab);
 const index=indexTicketSource(sheet.rows,integration);
 const query=ticketSendQuery(integration._id,{ids,mode});
 // Explicit bulk operations walk a bounded ID range once. Failed sends remain
 // eligible for a future click but cannot be retried in the same operation.
 let through=cursor?.through;
 if(bulk){
   if(!through){
     const last=await ExternalRegistration.findOne(query).sort({_id:-1}).select('_id').lean();
     through=last?String(last._id):null;
   }
   if(!through)return {sent:0,failed:0,uncertain:0,skipped:0,remaining:0,nextCursor:null};
   query._id=ticketBulkRange(through,cursor?.after);
 }
 const records=await ExternalRegistration.find(query).select('+ticketToken +ticketHash').sort(bulk?{_id:1}:{emailAttemptAt:1,createdAt:1,_id:1}).limit(50);
 const remaining=Math.max(0,await ExternalRegistration.countDocuments(query)-records.length);
 const stats={sent:0,failed:0,uncertain:0,skipped:0,remaining};
 if(bulk)stats.nextCursor=ticketNextCursor(through,records,remaining);
 for(const record of records){
   const attemptAt=new Date();
   const fail=async(message,status=definiteFailureStatus(record))=>{
     await ExternalRegistration.updateOne({_id:record._id},{$set:{emailStatus:status,emailError:message,emailAttemptAt:attemptAt}});
   };
   const recipient=ticketRecipient(record,integration,index,sheet.columns);
   if(recipient.error){await fail(recipient.error);stats.skipped++;continue;}
   const tournament=await eligibleTournament(record);
   if(!tournament){await fail('המשתתף אינו רשום לטורניר פתוח [TOURNAMENT_NOT_ELIGIBLE]');stats.skipped++;continue;}
   const token=record.ticketToken||newTicket();
   let rendered;
   try{rendered=renderTicket(template,await tournamentValues(record,tournament),token);}
   catch{await fail('יצירת כרטיס נכשלה [TICKET_RENDER_FAILED]');stats.failed++;continue;}
   await ExternalRegistration.updateOne({_id:record._id},{$set:{ticketToken:token,ticketHash:ticketHash(token),emailStatus:'sending',emailError:'',emailAttemptAt:attemptAt}});
   let messageId;
   try{messageId=await sendEmail({to:recipient.address,...rendered});}
   catch(e){
     const status=e.message==='SES_UNCERTAIN'?'uncertain':definiteFailureStatus(record);
     await fail(emailErrorDescription(e)||'שליחת SES נכשלה',status);
     stats[status==='uncertain'?'uncertain':'failed']++;continue;
   }
   await ExternalRegistration.updateOne({_id:record._id},{$set:{emailStatus:'sent',emailSentAt:new Date(),emailMessageId:messageId,emailError:'',emailAttemptAt:attemptAt}});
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
