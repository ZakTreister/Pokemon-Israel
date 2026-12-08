import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ticketMatrix,ticketPng} from '../services/ticketQr.js';
import {signedSesRequest,validAddress,classifySesFailure,emailErrorDescription} from '../services/emailService.js';
import {defaultTemplate,validateTemplate,renderTicket,testValues,newTicket,ticketHash,indexTicketSource,ticketRecipient,ticketSendQuery,definiteFailureStatus} from '../services/registrationEmail.js';
const token='CS:0123456789ABCDEF0123456789ABCDEF';
test('version 2-L ticket QR matches an independent reference matrix',()=>{
 const actual=createHash('sha256').update(ticketMatrix(token).flat().join('')).digest('hex');
 assert.equal(actual,'26f7a20fefd4a31016e94093c111010098e76be1ac9f988ed145e65b69ff2799');
 const png=ticketPng(token);
 assert.equal(png.readUInt32BE(16),264);assert.equal(png.readUInt32BE(20),264);
 assert.throws(()=>ticketPng('name or other private content'));
});
test('SES signing uses dedicated region and service without changing the S3 configuration',()=>{
 const env={AWS_REGION:'eu-north-1',AWS_SES_REGION:'eu-west-1',AWS_SES_FROM_EMAIL:'tickets@example.com',AWS_ACCESS_KEY_ID:'EXAMPLE',AWS_SECRET_ACCESS_KEY:'EXAMPLESECRET'};
 const result=signedSesRequest({Destination:{ToAddresses:['test@example.com']}},env,new Date('2026-12-03T08:00:00Z'));
 assert.equal(result.url,'https://email.eu-west-1.amazonaws.com/v2/email/outbound-emails');
 assert.match(result.headers.authorization,/20261203\/eu-west-1\/ses\/aws4_request/);
 assert.equal(JSON.parse(result.body).FromEmailAddress,'tickets@example.com');
 assert.equal(env.AWS_REGION,'eu-north-1');
 assert.equal(validAddress('a@example.com\nBcc: b@example.com'),false);
});
test('email rendering escapes data and includes the offline ticket with manual code',()=>{
 const rendered=renderTicket(defaultTemplate,{...testValues,playerName:'<script>bad</script>'},token);
 assert.ok(rendered.html.includes('&lt;script&gt;bad&lt;/script&gt;'));
 assert.ok(rendered.html.includes('cid:cardschool-ticket'));assert.ok(rendered.text.includes(token));assert.ok(rendered.qr.length>100);
 assert.throws(()=>validateTemplate('subject','<p>missing QR</p>'));
 assert.throws(()=>validateTemplate('subject','<script>x</script><p>{{qrCode}}</p>'));
 assert.notEqual(newTicket(),newTicket());assert.equal(ticketHash(token).length,64);
});

test('SES configuration errors identify missing variables without exposing values',()=>{
 let error;
 try{signedSesRequest({}, {AWS_SES_REGION:'eu-west-1',AWS_SECRET_ACCESS_KEY:'secret-example'});}catch(e){error=e;}
 const message=emailErrorDescription(error);
 assert.match(message,/AWS_SES_FROM_EMAIL/);assert.match(message,/AWS_ACCESS_KEY_ID/);
 assert.doesNotMatch(message,/secret-example/);
});
test('SES error classification preserves actionable causes without returning AWS PII',()=>{
 for(const [status,type,message,code] of [
  [403,'AccessDeniedException','not authorized for private@example.com','SES_ACCESS_DENIED'],
  [403,'SignatureDoesNotMatch','signature invalid','SES_SIGNATURE'],
  [403,'UnrecognizedClientException','token invalid','SES_INVALID_CREDENTIALS'],
  [400,'MessageRejected','Email address is not verified: private@example.com','SES_IDENTITY'],
  [400,'BadRequestException','invalid attachment','SES_CONTENT'],
  [429,'TooManyRequestsException','','SES_THROTTLED'],
  [503,'ServiceUnavailable','','SES_UNCERTAIN'],
 ]){
   const error=classifySesFailure(status,type,message);
   assert.equal(error.code,code);
   assert.doesNotMatch(emailErrorDescription(error),/private@example.com/);
 }
});

import {OWNED_ID} from '../services/googleRegistrationSheets.js';

const integration={fields:{fullName:'name',city:'city',email:'email'},mappings:[{tournamentId:'north',rules:[{column:'event',values:['N']}]},{tournamentId:'south',rules:[{column:'event',values:['S']}]}]};
const source={name:'Example Child',city:'Example City',[OWNED_ID]:'92f98e43-46ad-4f1e-b084-000000000001',email:'parent@example.test',event:'N'};
const record={sourceKey:source[OWNED_ID],tournamentId:'north',fullName:source.name,city:source.city};
const findRecipient=(rows,config=integration,entry=record,columns=null)=>ticketRecipient(entry,config,indexTicketSource(rows,config),columns);

test('source diagnostics identify each failure without returning any parent address in errors',()=>{
 for(const [rows,code] of [
  [[], 'SOURCE_NOT_FOUND'],
  [[source,{...source,event:'unmapped'}], 'SOURCE_DUPLICATE'],
  [[{...source,event:'unmapped'}], 'SOURCE_UNMAPPED'],
  [[{...source,event:'S'}], 'SOURCE_TOURNAMENT_CHANGED'],
  [[{...source,name:'Changed name'}], 'SOURCE_NAME_CHANGED'],
  [[{...source,city:'Changed city'}], 'SOURCE_CITY_CHANGED'],
  [[{...source,email:''}], 'EMAIL_MISSING'],
  [[{...source,email:'invalid-address'}], 'EMAIL_INVALID'],
 ]){
   const result=findRecipient(rows);
   assert.ok(result.error.includes(code));
   assert.doesNotMatch(result.error,/parent@example\.test|invalid-address/);
   assert.equal(result.address,undefined);
 }
 assert.equal(findRecipient([source]).address,source.email);
 assert.match(findRecipient([source],integration,record,['name','city','event','id']).error,/EMAIL_COLUMN_MISSING/);
 assert.match(findRecipient([source],{...integration,mappings:[integration.mappings[0],{...integration.mappings[0],tournamentId:'south'}]}).error,/SOURCE_MAPPING_AMBIGUOUS/);
});
test('owned ID remains stable across source edits and cannot be substituted by name',()=>{
 const other={...source,[OWNED_ID]:'92f98e43-46ad-4f1e-b084-000000000002',event:'S',email:'other@example.test'};
 assert.equal(findRecipient([other,source]).address,source.email);
 assert.match(findRecipient([other]).error,/SOURCE_NOT_FOUND/);
 assert.match(findRecipient([{...source,city:'Changed city'}]).error,/SOURCE_CITY_CHANGED/);
 assert.match(findRecipient([{...source,event:'S'}]).error,/SOURCE_TOURNAMENT_CHANGED/);
 assert.match(findRecipient([source,{...source}]).error,/SOURCE_DUPLICATE/);
 assert.match(findRecipient([source],integration,{...record,sourceNeedsReview:true}).error,/SOURCE_REVIEW/);
});
test('bulk retries select failed active records with no prior accepted send only',()=>{
 assert.deepEqual(ticketSendQuery('integration',{mode:'failed'}),{integrationId:'integration',state:'registered',sourceNeedsReview:{$ne:true},sourceMissing:{$ne:true},emailStatus:'failed',emailSentAt:null,emailMessageId:null});
 assert.equal(ticketSendQuery('integration').emailStatus,'pending');
 assert.throws(()=>ticketSendQuery('integration',{mode:'resend'}));
 assert.equal(definiteFailureStatus({emailStatus:'uncertain'}),'uncertain');
 assert.equal(definiteFailureStatus({emailStatus:'sending'}),'uncertain');
 assert.equal(definiteFailureStatus({emailStatus:'sent'}),'sent');
 assert.equal(definiteFailureStatus({emailStatus:'failed',emailSentAt:new Date()}),'sent');
 assert.equal(definiteFailureStatus({emailStatus:'pending'}),'failed');
});

import {ticketBulkRange,ticketNextCursor} from '../services/registrationEmail.js';
import {registrationFailureReason} from '../services/registrationSync.js';
test('bulk cursor advances beyond attempted records even when attempts fail',()=>{
 const through='000000000000000000000099';
 const first=[{_id:'000000000000000000000001'},{_id:'000000000000000000000050'}];
 const cursor=ticketNextCursor(through,first,49);
 assert.deepEqual(cursor,{through,after:first[1]._id});
 assert.deepEqual(ticketBulkRange(cursor.through,cursor.after),{$lte:through,$gt:first[1]._id});
 assert.deepEqual(ticketBulkRange(through),{$lte:through});
 assert.equal(ticketNextCursor(through,[{_id:through}],0),null);
 assert.equal(ticketNextCursor(through,[],1),null);
});
test('recipient email is taken from the current source row, not registration snapshot',()=>{
 assert.equal(findRecipient([{...source,email:'corrected@example.test'}]).address,'corrected@example.test');
});
test('registration failures expose safe codes and known validation fields only',()=>{
 assert.match(registrationFailureReason({name:'ValidationError',errors:{city:{value:'private'},privateField:{value:'secret'}}}),/city.*PLAYER_VALIDATION/);
 assert.doesNotMatch(registrationFailureReason({name:'ValidationError',errors:{city:{value:'private'},privateField:{value:'secret'}}}),/private|secret/);
 assert.match(registrationFailureReason({code:11000,message:'private'}),/DUPLICATE_REGISTRATION/);
 assert.doesNotMatch(registrationFailureReason(new Error('private@example.test')),/private/);
});

import {assertClubEventDay,canTransferTicket} from '../controllers/clubParticipantsController.js';
import {ExternalRegistration} from '../models/registrationIntegrationModel.js';
test('ticket transfer compares calendar days in Israel and excludes started or non-club tournaments',()=>{
 const now=new Date('2026-12-10T08:00:00Z');
 const a={_id:'a',type:'quarterly',status:'upcoming',date:'2026-12-09T22:00:00Z'};
 const b={...a,_id:'b',date:'2026-12-10T20:00:00Z'};
 assert.equal(canTransferTicket(a,b,now),true);
 assert.equal(canTransferTicket(a,b,new Date('2026-12-09T21:59:59Z')),false);
 assert.equal(canTransferTicket(a,b,new Date('2026-12-10T22:00:00Z')),false);
 assert.equal(canTransferTicket(a,{...b,date:'2026-12-10T22:00:00Z'},now),false);
 assert.equal(canTransferTicket(a,a,now),false);
 assert.equal(canTransferTicket(a,{...b,phase:'running'},now),false);
 assert.equal(canTransferTicket(a,{...b,type:'team_internal'},now),false);
 assert.equal(canTransferTicket(a,{...b,engineVersion:'swiss-v1'},now),false);
});
test('moved ticket still finds its original sheet row by owned ID',()=>{
 const moved={...record,sourceTournamentId:'north',tournamentId:'south'};
 assert.equal(findRecipient([source],integration,moved).address,source.email);
 assert.match(findRecipient([{...source,event:'S'}],integration,moved).error,/SOURCE_TOURNAMENT_CHANGED/);
});
test('transfer history retains original mapping and delivery state',async()=>{
 const id='507f1f77bcf86cd799439011',from='507f1f77bcf86cd799439012',to='507f1f77bcf86cd799439013';
 const entry=new ExternalRegistration({integrationId:id,sourceKey:'key',tournamentId:to,sourceTournamentId:from,fullName:'Example Child',state:'registered',emailStatus:'sent',transfers:[{from,to,at:new Date(),by:id}]});
 await entry.validate();
 assert.equal(String(entry.sourceTournamentId),from);assert.equal(String(entry.tournamentId),to);
 assert.equal(entry.transfers.length,1);assert.equal(entry.emailStatus,'sent');
});

import {formatSenderAddress,validateSenderName} from '../services/emailService.js';
import {resolveEmailTemplate} from '../services/registrationEmail.js';
test('sender display name inherits independently of custom subject and body',()=>{
 const general={...defaultTemplate,senderName:'קארדסקול'};
 assert.equal(resolveEmailTemplate({},general).senderName,'קארדסקול');
 assert.equal(resolveEmailTemplate({emailSubject:'custom',emailHtml:'<p>{{qrCode}}</p>'},general).senderName,'קארדסקול');
 assert.equal(resolveEmailTemplate({emailSenderName:'Club'},general).senderName,'Club');
 assert.equal(resolveEmailTemplate({}, {...general,senderName:''}).senderName,'CardSchool');
 assert.equal(renderTicket(general,testValues,token).senderName,'קארדסקול');
});
test('SES display name encoding preserves verified mailbox and supports Hebrew',()=>{
 const email='tickets@example.com',name='קארדסקול – הליגה הישראלית לילדים';
 const formatted=formatSenderAddress(email,name);
 assert.ok(formatted.endsWith(' <'+email+'>'));
 const words=[...formatted.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)];
 assert.equal(words.map(m=>Buffer.from(m[1],'base64').toString('utf8')).join(''),name);
 assert.ok(words.every(m=>m[0].length<=75));
 assert.equal(formatSenderAddress(email,'CardSchool'),'"CardSchool" <tickets@example.com>');
 assert.throws(()=>validateSenderName('name\r\nBcc: attacker@example.com'));
 const env={AWS_SES_REGION:'eu-west-1',AWS_SES_FROM_EMAIL:email,AWS_ACCESS_KEY_ID:'key',AWS_SECRET_ACCESS_KEY:'secret'};
 assert.equal(JSON.parse(signedSesRequest({},env,new Date(),name).body).FromEmailAddress,formatted);
});

test('tournament schedule hours can be used in subject and body without affecting tickets',()=>{
 const template={subject:'משחקים {{gamesStartTime}}',html:'<p>{{doorsOpenTime}} | {{gamesStartTime}} | {{estimatedEndTime}}</p><p>{{qrCode}}</p>'};
 const rendered=renderTicket(template,{...testValues,doorsOpenTime:'13:00',gamesStartTime:'13:30',estimatedEndTime:'17:00'},token);
 assert.equal(rendered.subject,'משחקים 13:30');
 assert.match(rendered.html,/13:00 \| 13:30 \| 17:00/);
});

test('check-in rejects early and late scans at Israel calendar boundaries',()=>{
 for(const [date,start,end] of [
   ['2026-12-10T12:00:00Z','2026-12-09T22:00:00Z','2026-12-10T22:00:00Z'],
   ['2026-07-10T12:00:00Z','2026-07-09T21:00:00Z','2026-07-10T21:00:00Z'],
 ]){
   const tournament={date,status:'upcoming',type:'quarterly',requireCheckIn:true};
   const wrongDay=error=>error.statusCode===409&&error.code==='CHECK_IN_WRONG_DAY'&&error.message.includes('ההגעה לא סומנה');
   assert.throws(()=>assertClubEventDay(tournament,new Date(Date.parse(start)-1)),wrongDay);
   assert.doesNotThrow(()=>assertClubEventDay(tournament,new Date(start)));
   assert.doesNotThrow(()=>assertClubEventDay(tournament,new Date(Date.parse(end)-1)));
   assert.throws(()=>assertClubEventDay(tournament,new Date(end)),wrongDay);
 }
});
