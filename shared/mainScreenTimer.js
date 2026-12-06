export const MAIN_SCREEN_DEFAULT_SECONDS=50*60;
export const MAIN_SCREEN_MAX_SECONDS=180*60;
export function initialMainScreenTimer(){
 return {duration:MAIN_SCREEN_DEFAULT_SECONDS,remaining:MAIN_SCREEN_DEFAULT_SECONDS,deadline:null};
}
export function mainScreenSecondsLeft(timer,now=Date.now()){
 return timer.deadline===null?timer.remaining:Math.min(timer.duration,Math.max(0,Math.ceil((timer.deadline-now)/1000)));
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
