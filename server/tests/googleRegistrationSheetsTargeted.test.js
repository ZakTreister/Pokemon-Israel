import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccessTokenProvider,readRegistrationSourceRow,OWNED_ID} from '../services/googleRegistrationSheets.js';

const first='92f98e43-46ad-4f1e-b084-000000000001';
const second='92f98e43-46ad-4f1e-b084-000000000002';
const tab="Registrations '26";
let sequence=0;
function sheet(){
 const id='test_sheet_registration_'+(++sequence);
 let rows=[[OWNED_ID,'name','phone','email','venue'],[first,'First','0501111111','','N'],[second,'Second','0502222222','','S']];
 const calls=[];
 let beforeRead;
 const read=async(_id,ranges)=>{
  assert.equal(_id,id);
  calls.push(ranges);
  beforeRead?.(ranges);
  return ranges.map(range=>{
   assert.ok(range.startsWith("'Registrations ''26'!"));
   const a1=range.split('!').at(-1);
   if(a1==='1:1')return [rows[0]];
   const column=/^([A-Z])2:\1$/.exec(a1);
   if(column)return rows.slice(1).map(row=>[row[column[1].charCodeAt(0)-65]]);
   const match=/^(\d+):\1$/.exec(a1);
   assert.ok(match,a1);
   return rows[Number(match[1])-1]?[rows[Number(match[1])-1]]:[];
  });
 };
 return {id,calls,read,get rows(){return rows;},set rows(value){rows=value;},set beforeRead(fn){beforeRead=fn;},lookup:()=>readRegistrationSourceRow(id,tab,first,{read})};
}
test('targeted read fetches only IDs and selected row, and uses live phone on each click',async()=>{
 const s=sheet();
 assert.equal((await s.lookup()).rows[0].phone,'0501111111');
 assert.equal(s.calls.length,3);
 s.rows[1][2]='0523333333';
 assert.equal((await s.lookup()).rows[0].phone,'0523333333');
 assert.equal(s.calls.length,5);
 assert.ok(s.calls.flat().every(range=>!range.endsWith('!3:3')));
 assert.ok(s.calls.flat().every(range=>range.includes('!')));
});
test('targeted read locates a reordered row and handles moved ID column',async()=>{
 const s=sheet();
 await s.lookup();
 [s.rows[1],s.rows[2]]=[s.rows[2],s.rows[1]];
 s.rows=s.rows.map(row=>[row[1],row[0],...row.slice(2)]);
 const result=await s.lookup();
 assert.equal(result.rows[0][OWNED_ID],first);
 assert.equal(result.rows[0].name,'First');
 assert.equal(result.rows[0].phone,'0501111111');
});
test('targeted read retries if row moves between ID lookup and row fetch',async()=>{
 const s=sheet();
 let moved=false;
 s.beforeRead=ranges=>{
  if(ranges.length===3&&!moved){moved=true;[s.rows[1],s.rows[2]]=[s.rows[2],s.rows[1]];}
 };
 assert.equal((await s.lookup()).rows[0].name,'First');
 assert.equal(moved,true);
});
test('targeted read rejects duplicate or malformed IDs anywhere, and missing source returns no row',async()=>{
 const s=sheet();
 s.rows.push([first,'Wrong','0509999999']);
 await assert.rejects(s.lookup(),{code:'SHEET_ID_CONFLICT'});
 s.rows.pop();
 s.rows[2][0]='invalid';
 await assert.rejects(s.lookup(),{code:'SHEET_ID_CONFLICT'});
 s.rows.splice(1);
 assert.deepEqual((await s.lookup()).rows,[]);
});
test('targeted read rejects duplicate introduced before final row read',async()=>{
 const s=sheet();
 s.beforeRead=ranges=>{if(ranges.length===3)s.rows[2][0]=first;};
 await assert.rejects(s.lookup(),{code:'SHEET_ID_CONFLICT'});
});
test('OAuth cache coalesces requests, refreshes early and isolates credential changes',async()=>{
 let time=0,calls=0;
 const token=createAccessTokenProvider(async raw=>({access_token:raw+'-'+(++calls),expires_in:3600}),()=>time);
 assert.deepEqual(await Promise.all([token('A'),token('A')]),['A-1','A-1']);
 time=3500000;
 assert.equal(await token('A'),'A-1');
 time=3540000;
 assert.equal(await token('A'),'A-2');
 assert.equal(await token('B'),'B-3');
});
test('OAuth failure is not cached',async()=>{
 let calls=0;
 const token=createAccessTokenProvider(async()=>{if(++calls===1)throw new Error('offline');return {access_token:'ok',expires_in:3600};});
 await assert.rejects(token('A'),/offline/);
 assert.equal(await token('A'),'ok');
});
