import test from 'node:test';
import assert from 'node:assert/strict';
import {whatsappAvailability,whatsappTicketUrl} from '../services/registrationWhatsApp.js';
import {indexTicketSource,ticketHash} from '../services/registrationEmail.js';
import {ticketLinkCredentials,publicTicketUrl} from '../services/registrationSms.js';
import {OWNED_ID} from '../services/googleRegistrationSheets.js';

const id='92f98e43-46ad-4f1e-b084-000000000001';
const integration={fields:{fullName:'name',city:'city',email:'email',phone:'phone'},mappings:[{tournamentId:'north',rules:[{column:'venue',values:['N']}]}],smsEnabled:false};
const row={[OWNED_ID]:id,name:'Example Child',city:'Example City',email:'',phone:'050-123-4567',venue:'N'};
const record={sourceKey:id,fullName:row.name,city:row.city,tournamentId:'north',state:'registered',emailStatus:'pending'};
const columns=Object.keys(row);
const available=(rows,reg=record,config=integration,cols=columns)=>whatsappAvailability(reg,config,indexTicketSource(rows,config),cols);
test('missing email is detected before any attempted delivery; no SMS activation needed',()=>{
 assert.deepEqual(available([row]),{emailMissing:true,whatsappAvailable:true});
 assert.deepEqual(available([{...row,email:'parent@example.test'}]),{emailMissing:false,whatsappAvailable:false});
 assert.deepEqual(available([{...row,phone:''}]),{emailMissing:true,whatsappAvailable:false});
 assert.deepEqual(available([row],record,{...integration,fields:{...integration.fields,email:'wrong'}}),{emailMissing:false,whatsappAvailable:false});
});
test('cannot prepare WhatsApp for changed, duplicate, removed or unmatched source rows',()=>{
 for(const rows of [[{...row,name:'Different Child'}],[row,row],[],[{...row,venue:'S'}]]){
  assert.equal(available(rows).whatsappAvailable,false);
 }
 for(const reg of [{...record,state:'review'},{...record,state:'removed'},{...record,sourceNeedsReview:true}]){
  assert.equal(available([row],reg).whatsappAvailable,false);
 }
});
test('WhatsApp draft encodes the entire private ticket link and normalized phone',()=>{
 const link=publicTicketUrl('a'.repeat(32));
 const url=new URL(whatsappTicketUrl(row.phone,{playerName:row.name,tournamentName:'Example & Event',tournamentDate:'8.12.2026',tournamentLocation:'Example City'},link));
 assert.equal(url.origin,'https://wa.me');
 assert.equal(url.pathname,'/972501234567');
 assert.equal(url.hash,'');
 assert.ok(url.searchParams.get('text').includes(link));
 assert.ok(url.searchParams.get('text').includes('Example & Event'));
 assert.throws(()=>whatsappTicketUrl('0501234567,0521234567',{},link));
});
test('WhatsApp shares the existing QR and view token without setting delivery state',()=>{
 const existing={ticketToken:'CS:EXAMPLE',ticketViewToken:'a'.repeat(32),emailStatus:'failed',smsStatus:'pending'};
 const credentials=ticketLinkCredentials(existing);
 assert.equal(credentials.ticketToken,existing.ticketToken);
 assert.equal(credentials.ticketHash,ticketHash(existing.ticketToken));
 assert.equal(credentials.ticketViewToken,existing.ticketViewToken);
 assert.equal(credentials.emailStatus,undefined);
 assert.equal(credentials.smsStatus,undefined);
 const first=ticketLinkCredentials({ticketToken:existing.ticketToken});
 assert.match(first.ticketViewToken,/^[a-f0-9]{32}$/);
 assert.deepEqual(ticketLinkCredentials(first),first);
});
