import test from 'node:test';
import assert from 'node:assert/strict';
import {RegistrationIntegration} from '../models/registrationIntegrationModel.js';
import {matchingMappings,syncRegistrationIntegration} from '../services/registrationSync.js';

test('an incomplete integration can be represented as a draft without a target',async()=>{
 const draft=new RegistrationIntegration({name:'New integration',draft:true,mappings:[{tournamentId:null,rules:[]}]});
 await draft.validate();
 assert.equal(draft.enabled,false);
 assert.equal(draft.mappings[0].tournamentId,null);
});
test('draft integrations cannot be synchronized even in dry-run mode',async()=>{
 await assert.rejects(syncRegistrationIntegration({draft:true},true),/להשלים/);
 await assert.rejects(syncRegistrationIntegration({draft:true},false),/להשלים/);
});
test('clearing a filter removes the condition rather than enumerating all current values',()=>{
 const mapping={tournamentId:'a',rules:[{column:'event',values:['north']}]};
 for(const grade of ['','3','future value']){
   assert.deepEqual(matchingMappings({event:'north',grade},[mapping]),[mapping]);
 }
 assert.deepEqual(matchingMappings({event:'south',grade:'3'},[mapping]),[]);
 assert.deepEqual(matchingMappings({event:'north'},[{tournamentId:'a',rules:[]}]),[]);
});
