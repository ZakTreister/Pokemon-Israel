import test from 'node:test';
import assert from 'node:assert/strict';
import {matchRegistration,normalizeName,nameSimilarity,NAME_REVIEW_THRESHOLD,registrationDecision} from '../services/registrationMatching.js';
const player=(firstName,lastName,city='בנימינה',id='1')=>({_id:id,firstName,lastName,city,isActive:true});
test('normalization and compound surname matching',()=>{
 assert.equal(normalizeName('  בן־דוד  '),'בן דוד');
 assert.equal(matchRegistration({fullName:'דוד בןדוד',city:'בנימינה'},[player('דוד','בן דוד')]).playerId,'1');
});
test('Hebrew spelling and middle names generate candidates but not automatic identity',()=>{
 for(const [name,p] of [['יונתן כהן',player('יהונתן','כהן')],['דוד חיים כהן',player('דוד','כהן')],['כהן דוד',player('דוד','כהן')]]){
  const result=matchRegistration({fullName:name,city:'בנימינה'},[p]);
  assert.equal(result.playerId,null);
  assert.equal(result.candidates.length,1);
 }
});
test('no automatic choice with conflicting city or duplicate candidates',()=>{
 const p=player('דוד','כהן');
 assert.equal(matchRegistration({fullName:'דוד כהן',city:'חיפה'},[p]).playerId,null);
 assert.equal(matchRegistration({fullName:'דוד כהן',city:'בנימינה'},[p,player('דוד','כהן','בנימינה','2')]).playerId,null);
 assert.equal(matchRegistration({fullName:'דוד כהן',city:''},[p]).playerId,null);
});
test('unrelated names are not matched',()=>{
 assert.deepEqual(matchRegistration({fullName:'דוד כהן',city:'בנימינה'},[player('משה','ישראלי')]).candidates,[]);
});

test('unique exact active player without city is linked and marked for city completion',()=>{
 const result=matchRegistration({fullName:'דוד כהן',city:'רחובות'},[player('דוד','כהן','')]);
 assert.equal(result.playerId,'1');assert.equal(result.fillCity,true);
 const competing=matchRegistration({fullName:'דוד כהן',city:'רחובות'},[player('דוד','כהן',''),player('דויד','כהן','רחובות','2')]);
 assert.equal(competing.playerId,null);assert.equal(competing.fillCity,false);
});
test('different existing city, duplicate exact names, inactive player or empty source city require review',()=>{
 const source={fullName:'דוד כהן',city:'רחובות'};
 for(const players of [
   [player('דוד','כהן','חיפה')],
   [player('דוד','כהן',''),player('דוד','כהן','רחובות','2')],
   [player('דוד','כהן',''),{...player('דוד','כהן','חיפה','2'),isActive:false}],
   [{...player('דוד','כהן',''),isActive:false}],
 ]){
   const result=matchRegistration(source,players);
   assert.equal(result.playerId,null);assert.equal(result.fillCity,false);
 }
 assert.equal(matchRegistration({...source,city:''},[player('דוד','כהן','')]).playerId,null);
});
test('exact name with same city wins over fuzzy candidates without changing city',()=>{
 const result=matchRegistration({fullName:'דוד כהן',city:'רחובות'},[player('דוד','כהן','רחובות'),player('דויד','כהן','רחובות','2')]);
 assert.equal(result.playerId,'1');assert.equal(result.fillCity,false);
});

test('similarity threshold only suggests candidates and never assigns a fuzzy player',()=>{
 assert.equal(NAME_REVIEW_THRESHOLD,80);
 const source={fullName:'איתן כהן',city:'מודיעין'};
 const result=matchRegistration(source,[player('איתי','כהן','מודיעין')]);
 assert.equal(result.playerId,null);assert.equal(result.candidates.length,1);
 assert.equal(nameSimilarity('abcdefghij','abcdefxxij'),80);
 const fuzzy=matchRegistration({fullName:'abcde fghij',city:'מודיעין'},[player('abcde','fxxij','מודיעין')]);
 assert.equal(fuzzy.playerId,null);assert.equal(fuzzy.candidates[0].similarity,80);
});

test('released registration must await staff even when an exact candidate exists',()=>{
 const source={fullName:'דוד כהן',city:'רחובות'};
 const match=matchRegistration(source,[player('דוד','כהן','רחובות')]);
 assert.equal(registrationDecision(match,source).choice,'1');
 assert.equal(registrationDecision(match,{...source,manualReview:true}).choice,null);
 assert.equal(registrationDecision(matchRegistration(source,[]),{...source,manualReview:true}).choice,null);
 assert.equal(registrationDecision(matchRegistration(source,[]),source).choice,'new');
});
test('historical approvals cannot affect matching for another source row',()=>{
 const source={fullName:'איתן כהן',city:'מודיעין'};
 const p={...player('איתי','כהן','מודיעין'),approvedAlias:true,rememberAlias:true};
 assert.equal(registrationDecision(matchRegistration(source,[p]),source).choice,null);
});
