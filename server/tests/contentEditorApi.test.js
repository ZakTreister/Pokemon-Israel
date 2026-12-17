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
test('OpenAPI documents authorized content operations and existing public reads',()=>{
 const spec=editorOpenApi(), id='a'.repeat(24), names=new Set();
 for(const [path,methods] of Object.entries(spec.paths)){
  for(const [method,operation] of Object.entries(methods)){
   assert.ok(!names.has(operation.operationId));
   names.add(operation.operationId);
   if(operation.security?.length===0) assert.equal(method,'get');
   else assert.ok(editorRequestAllowed(method.toUpperCase(),path.replaceAll('{id}',id).replaceAll('{assetId}',id).replaceAll('{key}','rankings')));
   const success=operation.responses[200]??operation.responses[201];
   const schema=success.content['application/json'].schema;
   assert.ok(schema.properties || schema.items?.properties,operation.operationId);
   assert.notEqual(method,'delete');
  }
 }
 assert.equal(spec.components.securitySchemes.bearerAuth.scheme,'bearer');
 assert.deepEqual(spec.paths['/api/teams/public'].get.security,[]);
 assert.ok(spec.paths['/api/tournaments/{id}'].get.responses[200].content['application/json'].schema.properties.standings);
 assert.ok(spec.paths['/api/updates/management'].get.responses[200].content['application/json'].schema.items.properties.id);
 assert.equal(spec.paths['/api/users'],undefined);
 for(const path of ['/api/players','/api/users','/api/site-settings/management','/api/tournaments/management','/api/auth/profile','/api/media/players/'+id+'/photo'])
  assert.equal(editorRequestAllowed('GET',path),false,path);
 assert.equal(editorRequestAllowed('POST','/api/events'),false);
 assert.equal(editorRequestAllowed('GET','/api/site-settings/homepage'),true);
 assert.equal(editorRequestAllowed('PUT','/api/site-settings/homepage'),true);
 assert.equal(editorRequestAllowed('PUT','/api/site-settings/management'),false);
 assert.ok(contentUploadPurposes.includes('homepage-image'));
 assert.equal(editorRequestAllowed('DELETE','/api/updates/'+id),false);
 assert.equal(editorRequestAllowed('PUT','/api/events/'+id+'/tournaments/'+id),false);
 assert.equal(editorRequestAllowed('PUT','/api/events/not-an-id'),false);
 for(const field of ['category','status','startDate','endDate','openingRound','contentPageIds'])assert.ok(!eventContentKeys.includes(field));
 for(const purpose of ['player-photo','staff-photo','team-logo','badge-image'])assert.ok(!contentUploadPurposes.includes(purpose));
});
