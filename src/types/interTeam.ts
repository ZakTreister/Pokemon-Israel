/** Public-safe cumulative match balance for one side of an inter-team meeting. */
export interface InterTeamScoreboardSide {
  name: string;
  logo?: string;
  matchWins: number;
  matchDraws: number;
  gameWins: number;
}
