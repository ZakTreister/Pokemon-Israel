import test from 'node:test';
import assert from 'node:assert/strict';
import {matchRegistration,normalizeName} from '../services/registrationMatching.js';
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
