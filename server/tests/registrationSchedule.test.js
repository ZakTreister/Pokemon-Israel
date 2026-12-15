import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SYNC_TIME,validSyncTime,israelScheduleClock,scheduledSyncDue,scheduledSyncExpired,applySyncTimeChange} from '../services/registrationSchedule.js';
import {validRegistrationEndDate} from '../../shared/registrationEndDate.js';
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

test('changing the saved time re-arms the same local day, preserving the last successful run',()=>{
 const last=new Date('2026-12-03T01:00:00Z');
 const settings={enabled:true,syncTime:'03:00',lastScheduledDay:'2026-12-03',lastScheduledAttemptAt:last,lastScheduledRunAt:last};
 assert.equal(applySyncTimeChange(settings,'03:00'),false);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-03T17:00:00Z')),false);
 assert.equal(applySyncTimeChange(settings,'19:00',new Date('2026-12-03T16:00:00Z')),true);
 assert.equal(settings.lastScheduledRunAt,last);
 assert.equal(settings.lastScheduledAttemptAt,undefined);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-03T16:59:00Z')),false);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-03T17:00:00Z')),true);
 settings.lastScheduledDay='2026-12-03';
 assert.equal(applySyncTimeChange(settings,'19:00'),false);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-03T17:01:00Z')),false);
 assert.equal(applySyncTimeChange(settings,'18:00',new Date('2026-12-03T17:01:00Z')),true);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-03T17:01:00Z')),false);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-04T16:00:00Z')),true);
});
test('missing legacy time defaults to 03:00 without re-arming, and invalid edits do not clear state',()=>{
 const settings={lastScheduledDay:'2026-12-03'};
 for(const time of [undefined,'03:00','24:00'])assert.equal(applySyncTimeChange(settings,time),false);
 assert.equal(settings.lastScheduledDay,'2026-12-03');
});
test('mongoose persists the cleared scheduling markers as unset fields',()=>{
 const integration=RegistrationIntegration.hydrate({_id:'507f1f77bcf86cd799439011',name:'Example',syncTime:'03:00',lastScheduledDay:'2026-12-03',lastScheduledAttemptAt:new Date('2026-12-03T01:00:00Z')});
 assert.equal(applySyncTimeChange(integration,'19:00'),true);
 const changes=integration.getChanges();
 assert.equal(changes.$set.syncTime,'19:00');
 assert.equal(changes.$unset.lastScheduledDay,1);
 assert.equal(changes.$unset.lastScheduledAttemptAt,1);
});

test('new or newly enabled integration skips a scheduled time already passed today',()=>{
 const settings={enabled:true,syncTime:'03:00',scheduleConfiguredAt:new Date('2026-12-06T13:00:00Z')};
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-06T13:01:00Z')),false);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-07T00:59:00Z')),false);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-07T01:00:00Z')),true);
 assert.equal(scheduledSyncDue({...settings,syncTime:'17:00'},new Date('2026-12-06T15:00:00Z')),true);
});

test('ordinary configuration save after the scheduled minute does not start overdue automation',()=>{
 const settings={enabled:true,syncTime:'03:00',createdAt:new Date('2026-12-01T12:00:00Z'),scheduleConfiguredAt:new Date('2026-12-06T13:00:00Z')};
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-06T14:00:00Z')),false);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-07T01:00:00Z')),true);
});


test('end date requires an actual ISO calendar date',()=>{
 for(const value of ['2026-12-20','2028-02-29','2026-01-01'])assert.equal(validRegistrationEndDate(value),true);
 for(const value of [undefined,null,'','2026-02-29','2026-04-31','2026-12-32','2026-1-1','2026-12-20T00:00:00Z','0000-01-01',123])assert.equal(validRegistrationEndDate(value),false);
});
test('end date is inclusive in Israel; expiry does not change due time or legacy schedules',()=>{
 const settings={enabled:true,syncTime:'07:00',endDate:'2026-12-20'};
 assert.equal(scheduledSyncExpired(settings,new Date('2026-12-20T21:59:00Z')),false);
 assert.equal(scheduledSyncExpired(settings,new Date('2026-12-20T22:00:00Z')),true);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-21T04:59:00Z')),false);
 assert.equal(scheduledSyncDue(settings,new Date('2026-12-21T05:00:00Z')),true);
 assert.equal(scheduledSyncExpired({...settings,endDate:undefined},new Date('2026-12-21T05:00:00Z')),false);
 assert.equal(scheduledSyncExpired({...settings,endDate:'2026-07-20'},new Date('2026-07-20T21:00:00Z')),true);
 assert.equal(scheduledSyncDue({...settings,enabled:false},new Date('2026-12-21T05:00:00Z')),false);
});
test('integration model validates a provided end date without rewriting historical records',async()=>{
 const integration=new RegistrationIntegration({name:'Example',endDate:'2026-12-20'});
 await integration.validate();
 integration.endDate='2026-02-30';await assert.rejects(()=>integration.validate(),/endDate/);
 const legacy=RegistrationIntegration.hydrate({_id:'507f1f77bcf86cd799439011',name:'Legacy'});
 await legacy.validate();assert.equal(legacy.endDate,undefined);
});
