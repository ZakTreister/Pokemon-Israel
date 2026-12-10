export interface RaffleRow {player: string; playerName: string; position: number}
export interface RaffleConfig {excludeTop: number; excludedIds: string[]; prizeCount: number}
export interface RaffleWinner extends RaffleRow {drawnAt: number}
export function raffleEligible(rows: RaffleRow[], config: RaffleConfig, winners?: RaffleWinner[]): RaffleRow[];
export function completedClubRaffle(t: unknown): boolean;
export function raffleRows(t: unknown): RaffleRow[];

export interface CombinedRaffleTournament {id:string;title:string;rows:RaffleRow[]}
export interface CombinedRaffleConfig {positions:Record<string,number[]>;prizeCount:number}
export interface CombinedRaffleState {ids:string[];open:boolean;stage:'settings'|'wheel';config:CombinedRaffleConfig;winnerIds:string[];lastDrawAt:number}
export function combinedRaffleStartedToday(t: unknown, now?: Date): boolean;
export function combinedRaffleCompleted(t: unknown, now?: Date): boolean;
export function combinedRaffleReady(selected:string[],choices:{id:string;phase:string;status:string;startedToday:boolean}[]):boolean;
export function applyInterTeamBenchCredits<T extends {player:unknown;points:number;position:number;matchesPlayed?:number;omp:number|null;gwp:number|null;ogp:number|null}>(standings:T[],rounds:{benchPlayerIds?:unknown[]}[]):(T & {player:string})[];
export function combinedRaffleRows(t:unknown,interTeam?:boolean):RaffleRow[];
export function combinedRafflePool(tournaments:CombinedRaffleTournament[],config:CombinedRaffleConfig,winnerIds?:string[]):RaffleRow[];
export function defaultCombinedRaffleConfig(tournaments:CombinedRaffleTournament[]):CombinedRaffleConfig;
export function validCombinedRaffleConfig(tournaments:CombinedRaffleTournament[],config:unknown):boolean;
export const combinedSpinDuration:number;
export function newCombinedRaffle(tournaments:CombinedRaffleTournament[]):CombinedRaffleState;
export function readCombinedRaffle(params:URLSearchParams,tournaments:CombinedRaffleTournament[]):CombinedRaffleState|null;
export function writeCombinedRaffle(params:URLSearchParams,state:CombinedRaffleState|null):URLSearchParams;
export function combinedRandomIndex(size:number,fill?:(array:Uint32Array)=>unknown):number;
export function drawCombinedRaffle(tournaments:CombinedRaffleTournament[],state:CombinedRaffleState,now?:number,pick?:(size:number)=>number):CombinedRaffleState;
