export interface RaffleRow {player: string; playerName: string; position: number}
export interface RaffleConfig {excludeTop: number; excludedIds: string[]; prizeCount: number}
export interface RaffleWinner extends RaffleRow {drawnAt: number}
export function raffleEligible(rows: RaffleRow[], config: RaffleConfig, winners?: RaffleWinner[]): RaffleRow[];
export function completedClubRaffle(t: unknown): boolean;
export function raffleRows(t: unknown): RaffleRow[];
