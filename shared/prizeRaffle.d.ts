export interface RaffleRow {player:string;playerName:string;position:number}
export interface RaffleTournament {id:string;title:string;rows:RaffleRow[]}
export interface RaffleWinner extends RaffleRow {drawnAt:number}
export interface RaffleSpin {pool:RaffleRow[];winnerId:string;startedAt:number;duration:number}
export interface RaffleState {selectedIds:string[];winners:RaffleWinner[];spin:RaffleSpin|null}
export const spinDuration:number;
export function uniqueRafflePlayers(tournaments:RaffleTournament[]):RaffleRow[];
export function initialRaffleIds(tournaments:RaffleTournament[],minimumPlaces:Record<string,number>):string[];
export function validateRaffleThresholds(tournaments:RaffleTournament[],drafts:Record<string,string>):{counts:Record<string,number>;invalidIds:string[];selectedIds:string[];valid:boolean};
export function nextRafflePool(players:RaffleRow[],selectedIds:string[],winners:RaffleWinner[],allowRepeat:boolean):RaffleRow[];
export function randomRaffleIndex(size:number,fill?:(array:Uint32Array)=>unknown):number;
export function drawRaffle(players:RaffleRow[],state:RaffleState,allowRepeat:boolean,now?:number,pick?:(size:number)=>number):RaffleState;
