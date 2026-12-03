import test from 'node:test';
import assert from 'node:assert/strict';
import ClubParticipantRemoval from '../models/clubParticipantRemovalModel.js';
import {ExternalRegistration} from '../models/registrationIntegrationModel.js';
import {matchesManualRemoval} from '../services/registrationSync.js';

const tournamentId='507f1f77bcf86cd799439011',playerId='507f1f77bcf86cd799439012',staffId='507f1f77bcf86cd799439013';
const removal={tournamentId,playerId,name:'דוד כהן',city:'רחובות',restoredAt:null};
test('removal blocks a new source identity for the same canonical player',()=>{
 assert.equal(matchesManualRemoval([removal],tournamentId,'שם שונה','עיר אחרת',[playerId]),true);
 assert.equal(matchesManualRemoval([removal],'other','דוד כהן','רחובות',[playerId]),false);
});
test('normalized identity is flagged even if no player match is available',()=>{
 assert.equal(matchesManualRemoval([removal],tournamentId,'דוד  כהן','רחובות'),true);
 assert.equal(matchesManualRemoval([removal],tournamentId,'דוד כהן','חיפה'),false);
});
test('restored records no longer block synchronization',()=>{
 assert.equal(matchesManualRemoval([{...removal,restoredAt:new Date()}],tournamentId,'דוד כהן','רחובות',[playerId]),false);
});
test('manual removal audit and independent sent-ticket state are valid',async()=>{
 const audit=new ClubParticipantRemoval({...removal,source:'player',registrationId:playerId,removedAt:new Date(),removedBy:staffId});
 await audit.validate();
 const external=new ExternalRegistration({integrationId:staffId,tournamentId,sourceKey:'key',fullName:'דוד כהן',playerId,state:'removed',emailStatus:'sent',removedBy:staffId});
 await external.validate();
 external.state='registered';external.restoredBy=staffId;await external.validate();
 assert.equal(external.emailStatus,'sent');
});
