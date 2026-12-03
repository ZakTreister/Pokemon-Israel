import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ticketMatrix,ticketPng} from '../services/ticketQr.js';
import {signedSesRequest,validAddress,classifySesFailure,emailErrorDescription} from '../services/emailService.js';
import {defaultTemplate,validateTemplate,renderTicket,testValues,newTicket,ticketHash} from '../services/registrationEmail.js';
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
