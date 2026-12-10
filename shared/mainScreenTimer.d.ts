export interface MainScreenState {selected:string[];full:boolean}
export function readMainScreenState(params:URLSearchParams,fallbackIds?:string[]):MainScreenState;
export function writeMainScreenState(params:URLSearchParams,state:MainScreenState):URLSearchParams;

export function writeReportSelection(params:URLSearchParams,selected:string[]):URLSearchParams;
