import type {TournamentFiltersValue} from './tournamentDomain.js';
export function readTournamentListState(params:URLSearchParams):{filters:TournamentFiltersValue;page:number};
export function writeTournamentListState(params:URLSearchParams,filters:TournamentFiltersValue,page:number):URLSearchParams;
export function tournamentListReturn(search:string):string;
