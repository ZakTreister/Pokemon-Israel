export interface MainScreenTimerState { duration:number; remaining:number; deadline:number|null }
export const MAIN_SCREEN_DEFAULT_SECONDS:number;
export const MAIN_SCREEN_MAX_SECONDS:number;
export function initialMainScreenTimer():MainScreenTimerState;
export function mainScreenSecondsLeft(timer:MainScreenTimerState,now?:number):number;
export function restoreMainScreenTimer(raw:string|null,now?:number):MainScreenTimerState;
export function changeMainScreenTimer(timer:MainScreenTimerState,action:'start'|'pause'|'reset'|'configure',now?:number,duration?:number):MainScreenTimerState;

export interface MainScreenState { selected:string[]; full:boolean; timer:MainScreenTimerState; draftMinutes:number; draftSeconds:number }
export function readMainScreenState(params:URLSearchParams,fallbackIds?:string[]):MainScreenState;
export function writeMainScreenState(params:URLSearchParams,state:MainScreenState):URLSearchParams;
