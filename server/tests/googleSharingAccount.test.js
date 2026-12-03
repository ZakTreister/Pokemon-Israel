import test from 'node:test';
import assert from 'node:assert/strict';
import {validSharingEmail,configuredSharingEmail,sharingAccountInfo} from '../services/googleRegistrationSheets.js';
const account='reader@project.iam.gserviceaccount.com';
test('service account sharing reference validates address and rejects credential text',()=>{
 assert.equal(validSharingEmail(account),true);
 for(const value of ['',null,'reader@gmail.com','{"private_key":"secret"}','a@iam.gserviceaccount.com.evil.org','a\n@project.iam.gserviceaccount.com'])assert.equal(validSharingEmail(value),false);
});
test('configured account metadata never exposes credential JSON or private key',()=>{
 const raw=JSON.stringify({client_email:account,private_key:'SECRET',project_id:'private'});
 assert.equal(configuredSharingEmail(raw),account);
 assert.deepEqual(sharingAccountInfo('',raw),{savedEmail:'',configuredEmail:account});
 assert.equal(JSON.stringify(sharingAccountInfo('',raw)).includes('SECRET'),false);
});
test('manual address is retained independently when server metadata is missing or different',()=>{
 const saved='manual@project.iam.gserviceaccount.com';
 assert.deepEqual(sharingAccountInfo(saved,''),{savedEmail:saved,configuredEmail:''});
 assert.deepEqual(sharingAccountInfo(saved,JSON.stringify({client_email:account})),{savedEmail:saved,configuredEmail:account});
 assert.equal(configuredSharingEmail('invalid json'),'');
});
