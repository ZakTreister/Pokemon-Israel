import test from 'node:test';
import assert from 'node:assert/strict';
import {editorRequestAllowed,editorOpenApi,eventContentKeys,contentUploadPurposes} from '../services/contentEditorApi.js';
import {generateApiToken,hashApiToken,validApiToken} from '../services/apiToken.js';
test('API tokens are random 256-bit bearer credentials with reproducible hash',()=>{
 const a=generateApiToken(),b=generateApiToken();
 assert.ok(validApiToken(a.token));
 assert.notEqual(a.token,b.token);
 assert.equal(a.hash,hashApiToken(a.token));
 assert.equal(a.suffix,a.token.slice(-4));
 assert.ok(!validApiToken('cs_live_bad'));
});
test('OpenAPI only describes allowlisted content operations',()=>{
 const spec=editorOpenApi(), id='a'.repeat(24), names=new Set();
 for(const [path,methods] of Object.entries(spec.paths)){
  for(const [method,operation] of Object.entries(methods)){
   assert.ok(!names.has(operation.operationId));
   names.add(operation.operationId);
   assert.ok(editorRequestAllowed(method.toUpperCase(),path.replaceAll('{id}',id).replaceAll('{assetId}',id).replaceAll('{key}','rankings')));
   assert.notEqual(method,'delete');
  }
 }
 assert.equal(spec.components.securitySchemes.bearerAuth.scheme,'bearer');
 for(const path of ['/api/players','/api/users','/api/site-settings/management','/api/tournaments/management','/api/auth/profile','/api/media/players/'+id+'/photo'])
  assert.equal(editorRequestAllowed('GET',path),false,path);
 assert.equal(editorRequestAllowed('POST','/api/events'),false);
 assert.equal(editorRequestAllowed('DELETE','/api/updates/'+id),false);
 assert.equal(editorRequestAllowed('PUT','/api/events/'+id+'/tournaments/'+id),false);
 assert.equal(editorRequestAllowed('PUT','/api/events/not-an-id'),false);
 for(const field of ['category','status','startDate','endDate','openingRound','contentPageIds'])assert.ok(!eventContentKeys.includes(field));
 for(const purpose of ['player-photo','staff-photo','team-logo','badge-image'])assert.ok(!contentUploadPurposes.includes(purpose));
});
