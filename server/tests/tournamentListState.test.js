import test from 'node:test';
import assert from 'node:assert/strict';
import {readTournamentListState,writeTournamentListState,tournamentListReturn} from '../../shared/tournamentListState.js';
test('tournament filters, Hebrew search and page round-trip in URL',()=>{
 const filters={status:'upcoming',type:'quarterly',search:'חנוכה'};
 const params=writeTournamentListState(new URLSearchParams('other=keep'),filters,3);
 assert.deepEqual(readTournamentListState(new URLSearchParams(params.toString())),{filters,page:3});
 assert.equal(params.get('other'),'keep');
 assert.equal(tournamentListReturn(params.toString()),'/manage/tournaments?status=upcoming&type=quarterly&search='+encodeURIComponent('חנוכה')+'&page=3');
});
test('changing filters resets page and clearing filters removes defaults only',()=>{
 const next=writeTournamentListState(new URLSearchParams('page=4&status=active&other=keep'),{status:'',type:'',search:''},1);
 assert.equal(next.toString(),'other=keep');
});
test('invalid URL filters and pages fall back safely',()=>{
 for(const page of ['0','-2','2.5','abc','999999999999999999999']){
  assert.deepEqual(readTournamentListState(new URLSearchParams({page,status:'invalid',type:'bad'})),{filters:{status:'',type:'',search:''},page:1});
 }
});
