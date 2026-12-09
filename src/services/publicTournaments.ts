import type { PageQuery, PageResult } from '../types/pagination';
import api from './api';
import type { Deck } from '../types/deck';
import type { RoundTimerState } from './roundTimer';
import type { InterTeamScoreboardSide } from '../types/interTeam';
import type { Standing } from '../types/internalTournament';
import type {
  TournamentType,
  TournamentLifecycle,
} from '../../shared/tournamentDomain';
export interface PublicTournamentSummary {
  id: string;
  eventId?: string | null;
  title: string;
  description: string;
  date: string;
  location: string;
  doorsOpenTime?: string;
  gamesStartTime?: string;
  estimatedEndTime?: string;
  image: string;
  prizePool?: string;
  type: TournamentType;
  lifecycle: TournamentLifecycle;
  status: string;
  engineVersion?: string | null;
  phase?: string | null;
  isLive?: boolean;
  currentParticipants: number;
  registeredParticipants?: number | null;
  maxParticipants: number | null;
  registrationDeadline: string;
  team: string | null;
  teamNameSnapshot: string;
  canRegister: boolean;
}
export interface PublicTournamentRound {
  number: number;
  timer?: RoundTimerState;
  bench?: { teamName: string; playerNames: string[] }[];
  matches: {
    table: number;
    player1Name: string;
    player2Name: string | null;
    result: { winner: 'player1' | 'player2' | 'draw' | 'bye'; score1: number; score2: number; drawnGames: number } | null;
  }[];
}
export interface PublicTournament extends PublicTournamentSummary {
  serverTime?: string;
  teamScore?: InterTeamScoreboardSide[];
  rounds: PublicTournamentRound[];
  standings: (Standing & { deck?: Deck | null })[];
  teamPlayers: boolean;
}
export interface LiveTournamentSummary {
  id: string;
  title: string;
  description: string;
  location: string;
  date: string;
  image: string;
  currentRound: number | null;
  leaders: Pick<Standing, 'position' | 'playerName' | 'points'>[];
}
export const publicTournaments = {
  live: async () => (await api.get<LiveTournamentSummary[]>('/api/tournaments/live')).data,
  summary: async (type?: string) =>
    (
      await api.get<{
        total: number;
        participants: number;
        capacity: number;
        upcoming: number;
        nearest: PublicTournamentSummary | null;
      }>('/api/tournaments/summary', { params: { type } })
    ).data,
  list: async (
    params?: PageQuery & {
      type?: string;
      status?: string;
      teamId?: string;
      order?: 'asc';
    },
  ) =>
    (
      await api.get<PageResult<PublicTournamentSummary>>('/api/tournaments', {
        params,
      })
    ).data,
  get: async (id: string) =>
    (await api.get<PublicTournament>(`/api/tournaments/${id}`)).data,
};
