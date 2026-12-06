import {tournamentTypes,tournamentStatuses} from './tournamentDomain.js';
const valid=(value,options)=>value&&Object.hasOwn(options,value)?value:'';
export function readTournamentListState(params){
 const raw=params.get('page');
 const number=raw&&/^\d+$/.test(raw)?Number(raw):1;
 return {filters:{status:valid(params.get('status'),tournamentStatuses),type:valid(params.get('type'),tournamentTypes),search:params.get('search')||''},page:Number.isSafeInteger(number)&&number>=1?number:1};
}
export function writeTournamentListState(params,filters,page){
 const next=new URLSearchParams(params);
 for(const key of ['status','type','search']){
  if(filters[key])next.set(key,filters[key]);else next.delete(key);
 }
 if(Number.isSafeInteger(page)&&page>1)next.set('page',String(page));else next.delete('page');
 return next;
}
export function tournamentListReturn(search){
 const params=new URLSearchParams(search);
 const {filters,page}=readTournamentListState(params);
 const query=writeTournamentListState(new URLSearchParams(),filters,page).toString();
 return '/manage/tournaments'+(query?'?'+query:'');
}
