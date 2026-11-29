import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Provider} from 'react-redux';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {createServer} from 'vite';
import {planInterTeamParticipants,previewInterTeamParticipants,planInterTeamDrawParticipants} from '../server/services/interTeamParticipants.js';
import {planInterTeamRound} from '../server/services/interTeamPairings.js';
globalThis.localStorage={getItem:()=>null};
globalThis.window={location:{origin:'http://localhost'}};
const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error',
  optimizeDeps:{noDiscovery:true,include:[]},plugins:[{
    name:'meeting-staff-live',enforce:'pre',
    load(id){if(id.endsWith('/src/services/tournamentLive.ts'))return 'export const subscribeTournament=()=>()=>{};';},
  }]});
const el=React.createElement;
const flush=()=>new Promise(resolve=>setImmediate(resolve));
let renderer;
try{
  const load=path=>vite.ssrLoadModule('/src/'+path);
  const {store}=await load('store/index.ts');
  const {default:api}=await load('services/api.ts');
  const {default:teams}=await load('features/teams/teamsService.ts');
  const {default:Page}=await load('pages/manage/InterTeamManagePage.tsx');
  const player=id=>({id,firstName:id,lastName:'Test',isActive:true});
  const rosters={a:[player('a1'),player('a2')],b:[player('b1'),player('b2')]};
  const selected=['a1','a2','b1','b2','aInactive'];
  let data={id:'meeting',title:'בדיקת הרכב',phase:'setup',status:'upcoming',revision:3,
    interTeamSides:[{team:'a',nameSnapshot:'A'},{team:'b',nameSnapshot:'B'}],
    playerParticipants:selected.map(id=>({player:id,team:id[0],nameSnapshot:id})),
    nextRoundParticipantIds:selected,rounds:[],standings:[],teamScore:[]};
  api.get=async()=>({data});teams.getTeam=async id=>({players:rosters[id]});
  const saved=[];let plan;let storedSnapshots;
  api.put=async(path,body)=>{
    saved.push({path,body});
    const updates=await planInterTeamParticipants(data,body.playerIds,ids=>Object.values(rosters).flat().filter(player=>ids.includes(player.id)).map(player=>({...player,_id:player.id,team:player.id[0]})));
    storedSnapshots=updates.playerParticipants;
    data={...data,...updates,revision:data.revision+1};
    data={...data,...await previewInterTeamParticipants(data,()=>Object.values(rosters).flat().map(player=>({...player,_id:player.id,team:player.id[0]})))};return {data};
  };
  api.post=async(_path,body)=>{
    assert.equal(body.expectedRevision,4);
    const prepared=await planInterTeamDrawParticipants(data,ids=>Object.values(rosters).flat().filter(player=>ids===undefined||ids.includes(player.id)).map(player=>({...player,_id:player.id,team:player.id[0]})));
    plan=planInterTeamRound({participants:prepared.playerParticipants,rounds:data.rounds,teamIds:['a','b'],eligibleIds:prepared.nextRoundParticipantIds,random:()=>0});
    return {data:{...data,revision:data.revision+1}};
  };
  await act(async()=>{
    renderer=TestRenderer.create(el(Provider,{store},el(MemoryRouter,{initialEntries:['/manage/inter-team/meeting'],future:{v7_startTransition:true,v7_relativeSplatPath:true}},
      el(Routes,{},el(Route,{path:'/manage/inter-team/:id',element:el(Page)})))));await flush();await flush();
  });
  const button=text=>renderer.root.findAllByType('button').find(node=>node.children.join('')===text);
  const checkbox=id=>renderer.root.findAllByType('label').find(label=>label.children.includes(id)).findByType('input');
  assert.equal(checkbox('a2').props.checked,true);
  await act(async()=>{checkbox('a2').props.onChange({target:{checked:false}});});
  assert.equal(checkbox('a2').props.checked,false);
  assert.equal(renderer.root.findAllByType('input').length,4);
  assert.equal(button('הגרל סבב ראשון').props.disabled,true);
  await act(async()=>{await button('שמור משתתפים').props.onClick();await flush();});
  assert.deepEqual(saved[0].body.playerIds,['a1','b1','b2','aInactive']);
  assert.deepEqual(data.nextRoundParticipantIds,['a1','b1','b2']);
  assert.equal(renderer.root.findAllByProps({role:'alert'}).length,0);
  assert.deepEqual(storedSnapshots,[],'setup saves only checkbox intent, not participant history');
  assert.equal(checkbox('a2').props.checked,false,'unchecked child remains visible after save');
  assert.equal(button('הגרל סבב ראשון').props.disabled,false);
  assert.equal(data.playerParticipants.length,4);
  await act(async()=>{await button('הגרל סבב ראשון').props.onClick();await flush();});
  assert.equal(plan.matches.length,1);
  assert.ok(!plan.matches.flatMap(match=>[match.player1,match.player2]).includes('a2'));
  assert.ok(!plan.benchPlayerIds.includes('a2'));
  assert.equal(checkbox('a2').props.checked,false);
  assert.deepEqual(rosters.a.map(player=>player.id),['a1','a2'],'team roster is unchanged');
  console.log('Inter-team checkbox regression passed: uncheck/save/draw, unchecked child stays visible, team roster/history preserved.');
}finally{if(renderer)act(()=>renderer.unmount());await vite.close();}
