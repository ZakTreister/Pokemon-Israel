import {RegistrationIntegration,ExternalRegistration} from '../models/registrationIntegrationModel.js';
import {readRegistrationSourceRow} from './googleRegistrationSheets.js';
import {withRegistrationLock,assertStableRegistrationIdentity} from './registrationSync.js';
import {indexTicketSource,ticketSource,eligibleTournament,tournamentValues} from './registrationEmail.js';
import {ticketLinkCredentials,publicTicketUrl} from './registrationSms.js';
import {normalizePhone} from './smsService.js';

const error=message=>Object.assign(new Error(message),{code:'WHATSAPP_TICKET_ERROR'});
// Only expose contact availability, never addresses or phone numbers in the list.
export function whatsappAvailability(record,integration,index,columns){
 if(record.state!=='registered'||record.sourceNeedsReview||record.sourceMissing)return {emailMissing:false,whatsappAvailable:false};
 const fields=integration.fields;
 const source=ticketSource(record,integration,index);
 if(source.error)return {emailMissing:false,whatsappAvailable:false};
 // An unset mail channel is allowed; a misconfigured/missing mapped column is not.
 if(fields.email&&!columns.includes(fields.email))return {emailMissing:false,whatsappAvailable:false};
 const emailMissing=!fields.email||!String(source.row[fields.email]??'').trim();
 const whatsappAvailable=emailMissing&&!!fields.phone&&columns.includes(fields.phone)&&!!normalizePhone(source.row[fields.phone]);
 return {emailMissing,whatsappAvailable};
}
export function whatsappTicketUrl(phone,values,ticketUrl){
 const to=normalizePhone(phone);
 if(!to)throw error('מספר הטלפון בגיליון חסר או אינו תקין');
 const message=[
  'שלום להורים של '+values.playerName+'!',
  'כרטיס הכניסה שלכם ל'+values.tournamentName+' מוכן.',
  [values.tournamentDate,values.tournamentLocation].filter(Boolean).join(' · '),
  'להצגת כרטיס הכניסה וקוד ה-QR:',
  ticketUrl,
  'נא להציג את הקוד לשופט בכניסה.',
  'נתראה בטורניר! צוות CardSchool'
 ].filter(Boolean).join('\n');
 return 'https://wa.me/'+to.slice(1)+'?text='+encodeURIComponent(message);
}
export async function prepareWhatsAppTicket(integrationId,registrationId){
 return withRegistrationLock(async()=>{
  const integration=await RegistrationIntegration.findOne({_id:integrationId,deletedAt:null,draft:{$ne:true}});
  if(!integration)throw error('האינטגרציה אינה פעילה');
  if(!integration.fields.phone)throw error('יש להגדיר עמודת טלפון ולשמור את האינטגרציה');
  await assertStableRegistrationIdentity(integration._id);
  const record=await ExternalRegistration.findOne({_id:registrationId,integrationId:integration._id,state:'registered',sourceNeedsReview:{$ne:true},sourceMissing:{$ne:true}}).select('+ticketToken +ticketHash +ticketViewToken +ticketViewHash');
  if(!record)throw error('הרישום אינו פעיל או דורש טיפול');
  const sheet=await readRegistrationSourceRow(integration.spreadsheetId,integration.tab,record.sourceKey);
  const index=indexTicketSource(sheet.rows,integration);
  const source=ticketSource(record,integration,index);
  if(source.error)throw error(source.error);
  const availability=whatsappAvailability(record,integration,index,sheet.columns);
  if(!availability.emailMissing)throw error('כתובת המייל קיימת או שמיפוי עמודת המייל אינו תקין');
  if(!availability.whatsappAvailable)throw error('מספר הטלפון בגיליון חסר או אינו תקין');
  const tournament=await eligibleTournament(record);
  if(!tournament)throw error('הטורניר אינו פתוח או שהשחקן אינו רשום אליו');
  const credentials=ticketLinkCredentials(record);
  const values=await tournamentValues(record,tournament);
  const url=whatsappTicketUrl(source.row[integration.fields.phone],values,publicTicketUrl(credentials.ticketViewToken));
  // This only prepares a link. No provider call and no change to delivery statuses.
  await ExternalRegistration.updateOne({_id:record._id},{$set:credentials});
  return {url};
 });
}
