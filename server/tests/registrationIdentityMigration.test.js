import test from 'node:test';
import assert from 'node:assert/strict';
import {legacyRegistrationKey,planIdentityMigration} from '../services/registrationIdentityMigration.js';
import {OWNED_ID} from '../services/googleRegistrationSheets.js';
const integration={fields:{fullName:'name',city:'city',externalId:''},mappings:[{tournamentId:'north',rules:[{column:'event',values:['N']}]}]};
const row={name:'Example Child',city:'New City',event:'N'};
const record={_id:'canonical',sourceKey:legacyRegistrationKey(row,integration.fields,'north'),fullName:row.name,city:row.city,tournamentId:'north',state:'registered',playerId:'player',emailStatus:'sent',ticketHash:'preserve',ticketToken:'preserve'};
const stale={_id:'stale',sourceKey:legacyRegistrationKey({...row,city:'Old City'},integration.fields,'north'),fullName:row.name,city:'Old City',tournamentId:'north',state:'registered',playerId:'player',emailStatus:'failed'};
const review={_id:'review',sourceKey:legacyRegistrationKey({...row,city:''},integration.fields,'north'),fullName:row.name,city:'',tournamentId:'north',state:'review'};
test('migration keeps canonical issued QR, archives only harmless duplicate and old missing-city review',()=>{
 const plan=planIdentityMigration({rows:[row]},integration,[record,stale,review]);
 assert.equal(plan.matched,1);assert.equal(plan.assignments.length,1);assert.equal(plan.blockers.length,0);
 assert.deepEqual(plan.archives,[{id:'stale',replacement:'canonical'},{id:'review',replacement:'canonical'}]);
 assert.equal(plan.assignments[0].recordId,'canonical');
});
test('migration refuses to retire a duplicate with any issued or uncertain ticket',()=>{
 const plan=planIdentityMigration({rows:[row]},integration,[record,{...stale,ticketHash:'issued'}]);
 assert.equal(plan.archives.length,0);assert.equal(plan.blockers.length,1);
});
test('migration resumes with reserved UUID or existing written UUID without replacing it',()=>{
 const id='92f98e43-46ad-4f1e-b084-000000000001',reserved={...record,sourceKey:id,legacySourceKey:record.sourceKey};
 const before=planIdentityMigration({rows:[row]},integration,[reserved]);
 assert.equal(before.assignments[0].value,id);
 const after=planIdentityMigration({rows:[{...row,[OWNED_ID]:id}]},integration,[reserved]);
 assert.equal(after.assignments.length,0);assert.equal(after.matched,1);assert.equal(after.blockers.length,0);
});
test('migration blocks ambiguous source rows and leaves removed history alone',()=>{
 const removed={...stale,_id:'removed',state:'removed',ticketHash:'issued'};
 assert.equal(planIdentityMigration({rows:[row]},integration,[record,removed]).blockers.length,0);
 assert.equal(planIdentityMigration({rows:[row,row]},integration,[record]).blockers.length,1);
});
