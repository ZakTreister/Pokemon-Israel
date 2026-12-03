import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SYNC_TIME,validSyncTime,israelScheduleClock,scheduledSyncDue} from '../services/registrationSchedule.js';
import {RegistrationIntegration} from '../models/registrationIntegrationModel.js';

test('daily sync accepts only zero-padded 24-hour minute values',()=>{
 assert.equal(DEFAULT_SYNC_TIME,'03:00');
 for(const value of ['00:00','03:00','12:34','23:59'])assert.equal(validSyncTime(value),true);
 for(const value of ['24:00','12:60','3:00','03:00:00','',null,undefined,300,' 03:00'])assert.equal(validSyncTime(value),false);
});
test('Israel local schedule follows winter and summer offsets',()=>{
 assert.deepEqual(israelScheduleClock(new Date('2026-12-03T01:00:00Z')),{day:'2026-12-03',time:'03:00'});
 assert.deepEqual(israelScheduleClock(new Date('2026-07-03T00:00:00Z')),{day:'2026-07-03',time:'03:00'});
 assert.deepEqual(israelScheduleClock(new Date('2026-12-03T22:00:00Z')),{day:'2026-12-04',time:'00:00'});
});
test('individual integrations become due at their chosen minute, including legacy defaults',()=>{
 const now=new Date('2026-12-03T07:30:00Z');
 assert.equal(scheduledSyncDue({enabled:true,syncTime:'09:30'},now),true);
 assert.equal(scheduledSyncDue({enabled:true,syncTime:'09:31'},now),false);
 assert.equal(scheduledSyncDue({enabled:true},now),true);
 assert.equal(scheduledSyncDue({enabled:true,syncTime:'00:00'},now),true);
 assert.equal(scheduledSyncDue({enabled:false,syncTime:'00:00'},now),false);
 assert.equal(scheduledSyncDue({enabled:true,draft:true,syncTime:'00:00'},now),false);
 assert.equal(scheduledSyncDue({enabled:true,deletedAt:now,syncTime:'00:00'},now),false);
});
test('a successful automatic run suppresses further runs on that local day, not manual runs',()=>{
 const now=new Date('2026-12-03T07:30:00Z');
 const settings={enabled:true,syncTime:'08:00',lastRunAt:new Date('2026-12-03T04:00:00Z')};
 assert.equal(scheduledSyncDue(settings,now),true);
 assert.equal(scheduledSyncDue({...settings,lastScheduledDay:'2026-12-03',syncTime:'09:00'},now),false);
 assert.equal(scheduledSyncDue({...settings,lastScheduledDay:'2026-12-02'},now),true);
});
test('failed attempts have a five minute cooldown, and a new local day resets it',()=>{
 const settings={enabled:true,syncTime:'00:00',lastScheduledAttemptAt:new Date('2026-12-03T07:30:00Z')};
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-03T07:34:59Z')),false);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-03T07:35:00Z')),true);
 assert.equal(scheduledSyncDue({...settings,lastScheduledAttemptAt:new Date('2026-12-03T21:59:00Z')},new Date('2026-12-03T22:00:00Z')),true);
});
test('integration model defaults legacy schedules to 03:00 and validates edits',async()=>{
 const integration=new RegistrationIntegration({name:'Example'});
 assert.equal(integration.syncTime,'03:00');
 integration.syncTime='17:45';await integration.validate();
 integration.syncTime='25:00';await assert.rejects(()=>integration.validate(),/syncTime/);
});
