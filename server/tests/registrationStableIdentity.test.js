import test from 'node:test';
import assert from 'node:assert/strict';
import {OWNED_ID,validRegistrationId,validateOwnedIds} from '../services/googleRegistrationSheets.js';
import {normalizePhone,renderSms,signedSmsRequest,smsConfigured} from '../services/smsService.js';
import {smsQuery,publicTicketUrl} from '../services/registrationSms.js';
const a='92f98e43-46ad-4f1e-b084-000000000001';
test('owned sheet IDs reject duplicated, uppercase and malformed cells',()=>{
 assert.equal(validRegistrationId(a),true);assert.equal(validRegistrationId(a.toUpperCase()),false);
 assert.doesNotThrow(()=>validateOwnedIds([{[OWNED_ID]:a},{}]));
 assert.throws(()=>validateOwnedIds([{[OWNED_ID]:a},{[OWNED_ID]:a}]),/כפול/);
 assert.throws(()=>validateOwnedIds([{[OWNED_ID]:'bad'}]),/לא תקין/);
});
test('normalize mobile numbers without storing or guessing recipient identities',()=>{
 assert.equal(normalizePhone('050-123-4567'),'+972501234567');
 assert.equal(normalizePhone('501234567'),'+972501234567');
 assert.equal(normalizePhone('972501234567'),'+972501234567');
 assert.equal(normalizePhone('050-123-4567, 052-123-4567'),null);
 assert.equal(normalizePhone('03-1234567'),null);
});
test('SMS transport signs the AWS JSON transaction and requires a ticket link',()=>{
 const url=publicTicketUrl('a'.repeat(32));
 assert.match(url,/\/ticket#[a-f0-9]{32}$/);
 assert.throws(()=>renderSms('no link',{ticketUrl:url}));
 const message=renderSms('Ticket {{playerName}} {{ticketUrl}}',{playerName:'Example',ticketUrl:url});
 const req=signedSmsRequest({to:'0501234567',message,senderId:'CardSchool',dryRun:true},{AWS_ACCESS_KEY_ID:'test',AWS_SECRET_ACCESS_KEY:'secret',AWS_SMS_REGION:'eu-west-1'},new Date('2026-12-07T00:00:00Z'));
 assert.equal(req.headers['x-amz-target'],'PinpointSMSVoiceV2.SendTextMessage');
 assert.match(req.headers.authorization,/eu-west-1\/sms-voice\/aws4_request/);
 assert.equal(JSON.parse(req.body).DestinationPhoneNumber,'+972501234567');
 assert.equal(JSON.parse(req.body).DryRun,true);
 assert.equal(JSON.parse(req.body).MessageType,'TRANSACTIONAL');
});
test('SMS retry does not include accepted or uncertain outcomes',()=>{
 const q=smsQuery({_id:'integration',fields:{email:'email'},smsMode:'fallback'},{mode:'failed',automatic:true});
 assert.equal(q.smsStatus,'failed');assert.equal(q.smsMessageId,null);assert.equal(q.smsSentAt,null);
 assert.equal(q.emailStatus,'failed');assert.equal(q.emailMessageId,null);
 assert.equal(q.state,'registered');assert.deepEqual(q.sourceMissing,{$ne:true});
});

test('SMS capability requires dedicated origination and AWS credentials; defaults remain valid',()=>{
 const env={AWS_ACCESS_KEY_ID:'example',AWS_SECRET_ACCESS_KEY:'example',AWS_SMS_ORIGINATION_ID:'CardSchool'};
 assert.equal(smsConfigured(env),true);
 assert.equal(smsConfigured({}),false);
 for(const key of ['AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY','AWS_SMS_ORIGINATION_ID'])assert.equal(smsConfigured({...env,[key]:' '}),false);
 assert.equal(smsConfigured({...env,AWS_SMS_REGION:'eu-west-1'}),true);
 assert.equal(smsConfigured({...env,AWS_SMS_REGION:'invalid'}),false);
 assert.equal(smsConfigured({...env,AWS_SMS_MAX_PRICE:'invalid'}),false);
 assert.equal(smsConfigured({...env,AWS_SMS_ORIGINATION_ID:'invalid sender!'}),false);
});
