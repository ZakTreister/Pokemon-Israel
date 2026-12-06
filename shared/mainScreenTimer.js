export const MAIN_SCREEN_DEFAULT_SECONDS=50*60;
export const MAIN_SCREEN_MAX_SECONDS=180*60;
export function initialMainScreenTimer(){
 return {duration:MAIN_SCREEN_DEFAULT_SECONDS,remaining:MAIN_SCREEN_DEFAULT_SECONDS,deadline:null};
}
export function mainScreenSecondsLeft(timer,now=Date.now()){
 return timer.deadline===null?timer.remaining:Math.min(timer.remaining,Math.max(0,Math.ceil((timer.deadline-now)/1000)));
}
export function restoreMainScreenTimer(raw,now=Date.now()){
 try{
   const value=JSON.parse(raw);
   if(!value||!Number.isInteger(value.duration)||value.duration<1||value.duration>MAIN_SCREEN_MAX_SECONDS||
      !Number.isInteger(value.remaining)||value.remaining<0||value.remaining>value.duration||
      (value.deadline!==null&&(!Number.isSafeInteger(value.deadline)||value.deadline<=0)))return initialMainScreenTimer();
   const timer={duration:value.duration,remaining:value.remaining,deadline:value.deadline};
   return timer.deadline!==null&&mainScreenSecondsLeft(timer,now)===0?{...timer,remaining:0,deadline:null}:timer;
 }catch{return initialMainScreenTimer();}
}
export function changeMainScreenTimer(timer,action,now=Date.now(),duration){
 const left=mainScreenSecondsLeft(timer,now);
 const running=timer.deadline!==null&&left>0;
 switch(action){
   case 'start':return !running&&left>0?{...timer,remaining:left,deadline:now+left*1000}:timer;
   case 'pause':return running?{...timer,remaining:left,deadline:null}:timer;
   case 'reset':return !running?{...timer,remaining:timer.duration,deadline:null}:timer;
   case 'configure':return !running&&Number.isInteger(duration)&&duration>=1&&duration<=MAIN_SCREEN_MAX_SECONDS?{duration,remaining:duration,deadline:null}:timer;
   default:return timer;
 }
}

const tournamentIds=values=>[...new Set(values.filter(v=>typeof v==='string'&&/^[a-f0-9]{24}$/i.test(v)).map(v=>v.toLowerCase()))].slice(0,4);
function integerParam(params,key,min,max){
 const raw=params.get(key);
 if(raw===null||!/^\d+$/.test(raw))return undefined;
 const value=Number(raw);
 return Number.isSafeInteger(value)&&value>=min&&value<=max?value:undefined;
}
// The URL is the only source of truth. Remaining is the seconds at the last
// start/resume (or while paused); the absolute timestamp keeps copied links accurate.
export function readMainScreenState(params,fallbackIds=[]){
 const selected=tournamentIds(params.has('tournaments')?(params.get('tournaments')||'').split(','):fallbackIds);
 const duration=integerParam(params,'duration',1,MAIN_SCREEN_MAX_SECONDS)??MAIN_SCREEN_DEFAULT_SECONDS;
 const remaining=integerParam(params,'remaining',0,duration)??duration;
 const startedAt=integerParam(params,'startedAt',1,Number.MAX_SAFE_INTEGER-MAIN_SCREEN_MAX_SECONDS*1000);
 const timer={duration,remaining,deadline:startedAt!==undefined&&remaining>0?startedAt+remaining*1000:null};
 return {selected,full:params.get('full')==='1',timer,
   draftMinutes:integerParam(params,'draftMinutes',0,180)??Math.floor(duration/60),
   draftSeconds:integerParam(params,'draftSeconds',0,59)??duration%60};
}
export function writeMainScreenState(params,state){
 const next=new URLSearchParams(params);
 const {timer}=state;
 next.set('tournaments',tournamentIds(state.selected).join(','));
 next.set('duration',String(timer.duration));
 next.set('remaining',String(timer.remaining));
 if(timer.deadline!==null&&timer.remaining>0)next.set('startedAt',String(timer.deadline-timer.remaining*1000));
 else next.delete('startedAt');
 if(state.full)next.set('full','1');else next.delete('full');
 if(state.draftMinutes!==Math.floor(timer.duration/60))next.set('draftMinutes',String(state.draftMinutes));else next.delete('draftMinutes');
 if(state.draftSeconds!==timer.duration%60)next.set('draftSeconds',String(state.draftSeconds));else next.delete('draftSeconds');
 return next;
}
