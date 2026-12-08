import { readRoundTimer } from './roundTimer.js';
import { tournamentLifecycle, clubRegistrationOpen } from '../../shared/tournamentDomain.js';
import { calculateInterTeamScore, calculateInterTeamPersonalStandings } from './interTeamScore.js';
import { calculateStandings } from './swiss.js';
import { tournamentImage } from './tournamentImage.js';
const percentage = (value) =>
  typeof value === 'number' ? (value > 1 ? value / 100 : value) : null;
function legacyResults(t) {
  return t.results.map((row) => ({
    playerName: row.playerName,
    position: row.position,
    points: row.points,
    rawPoints: row.rawPoints,
    omp: percentage(row.omp),
    gwp: percentage(row.gwp),
    ogp: percentage(row.ogp),
    deck: row.deck?.archetype
      ? {
          id: row.deck.id,
          archetype: row.deck.archetype,
          image: row.deck.image,
          iconImage1: row.deck.iconImage1,
          iconImage2: row.deck.iconImage2,
          attackerImage1: row.deck.attackerImage1,
          attackerImage2: row.deck.attackerImage2,
        }
      : null,
  }));
}
export function publicTournament(t, detail = false, eventCoverUrl = '') {
  const lifecycle = tournamentLifecycle(t);
  const type = t.type || 'quarterly';
  // The round engine replaces currentParticipants with the number drawn.
  // Retain the full club registration count, including children not checked in.
  const rosterCount = (t.clubRegistrations?.length || 0) + (t.participants?.length || 0);
  const registeredParticipants = type === 'quarterly' && (rosterCount > 0 || t.requireCheckIn || (t.source === 'live' && t.engineVersion === 'swiss-v1'))
    ? rosterCount
    : lifecycle === 'upcoming' || (type === 'quarterly' && t.status === 'upcoming' && !t.engineVersion)
      ? t.currentParticipants ?? 0
      : null;
  const data = {
    id: t.id,
    eventId: t.eventId ? String(t.eventId) : null,
    title: t.title,
    description: t.description,
    date: t.date,
    location: t.location,
    doorsOpenTime: t.doorsOpenTime || '',
    gamesStartTime: t.gamesStartTime || '',
    estimatedEndTime: t.estimatedEndTime || '',
    image: t.eventId && eventCoverUrl ? eventCoverUrl : tournamentImage(t.image),
    type,
    lifecycle,
    isLive: lifecycle === 'active' && t.phase === 'running' && (t.rounds || []).length > 0,
    status: t.status,
    engineVersion: t.engineVersion || null,
    phase: t.phase || null,
    currentParticipants: t.currentParticipants,
    registeredParticipants,
    maxParticipants: type === 'quarterly' ? null : t.maxParticipants,
    registrationDeadline: t.registrationDeadline,
    team: t.team ? String(t.team) : null,
    teamNameSnapshot: t.teamNameSnapshot || '',
    canRegister: clubRegistrationOpen(t),
    // Legacy public deck statistics use public result fields; never User references.
    results:
      t.engineVersion === 'swiss-v1' || lifecycle === 'upcoming'
        ? []
        : legacyResults(t),
  };
  if (detail) {
    data.serverTime = new Date().toISOString();
    data.teamScore = type === 'inter_team' && t.engineVersion === 'swiss-v1' && t.interTeamSides?.length === 2
      ? calculateInterTeamScore(t).map((score, index) => ({
          name: t.interTeamSides[index].nameSnapshot || 'נבחרת',
          logo: t.interTeamSides[index].logoSnapshot || '',
          matchWins: score.matchWins, matchDraws: score.matchDraws, gameWins: score.gameWins,
        })) : [];
    // Explicit public projection: do not expose player IDs, staff identities,
    // raw match documents, revisions or operational metadata.
    const names = new Map((t.playerParticipants || []).map(row => [String(row.player), row.nameSnapshot]));
    const participantTeams = new Map((t.playerParticipants || []).map(row => [String(row.player), String(row.team)]));
    data.rounds = t.engineVersion === 'swiss-v1' && t.phase !== 'setup'
      ? (t.rounds || []).map(round => ({
          number: round.number,
          timer: ['quarterly', 'inter_team'].includes(type) && t.source === 'live'
            ? readRoundTimer(t.roundTimers?.get?.(String(round.number)) ?? t.roundTimers?.[String(round.number)])
            : undefined,
          bench: type === 'inter_team' ? (t.interTeamSides || []).map(side => ({
            teamName: side.nameSnapshot || 'נבחרת',
            playerNames: (round.benchPlayerIds || [])
              .filter(player => participantTeams.get(String(player)) === String(side.team))
              .map(player => names.get(String(player)) || 'שחקן'),
          })).filter(group => group.playerNames.length > 0) : [],
          matches: round.matches.map(match => ({
            table: match.table,
            player1Name: names.get(String(match.player1)) || 'שחקן',
            player2Name: match.player2 ? names.get(String(match.player2)) || 'שחקן' : null,
            result: match.result ? {
              winner: match.result.winner, score1: match.result.score1,
              score2: match.result.score2, drawnGames: match.result.drawnGames || 0,
            } : null,
          })),
        }))
      : [];
    const completedRounds = (t.rounds || []).filter(round =>
      round.matches.length > 0 && round.matches.every(match => match.result));
    // Count only rounds that contribute to this exact standings snapshot.
    // Inter-team standings include credited bench rounds only after a completed round.
    const creditedBenches = new Map();
    if (type === 'inter_team' && t.engineVersion === 'swiss-v1' && lifecycle === 'active') {
      for (const round of completedRounds) {
        for (const player of new Set((round.benchPlayerIds || []).map(String))) {
          creditedBenches.set(player, (creditedBenches.get(player) || 0) + 1);
        }
      }
    }
    data.standings =
      lifecycle === 'upcoming' || (type === 'inter_team' && t.engineVersion === 'swiss-v1' && !completedRounds.length)
        ? []
        : t.engineVersion === 'swiss-v1'
          ? (type === 'inter_team' ? calculateInterTeamPersonalStandings(t) : lifecycle === 'completed'
              ? t.finalStandings
              : calculateStandings(t.playerParticipants, type === 'inter_team' ? completedRounds : t.rounds)
            ).map((row) => ({
              player: String(row.player),
              playerName: row.playerName,
              position: row.position,
              points: row.points,
              ...(Number.isInteger(row.matchesPlayed) ? {matchesPlayed: row.matchesPlayed} : {}),
              ...(lifecycle === 'active' && Number.isInteger(row.matchesPlayed)
                ? {roundsCounted: row.matchesPlayed + (row.byes || 0) + (creditedBenches.get(String(row.player)) || 0)}
                : {}),
              ...(type === 'inter_team' ? {teamLogo: (t.interTeamSides || []).find(side => String(side.team) === participantTeams.get(String(row.player)))?.logoSnapshot || ''} : {}),
              omp: row.omp ?? null,
              gwp: row.gwp ?? null,
              ogp: row.ogp ?? null,
            }))
          : data.results.map((row, index) => ({
              player: `legacy-${index}`,
              ...row,
            }));
    if (t.engineVersion === 'swiss-v1' &&
        (t.source !== 'historical' || (t.rounds || []).length > 0)) {
      const participated = new Set((t.rounds || []).flatMap(round => round.matches.flatMap(match =>
        [match.player1, match.player2].filter(Boolean).map(String))));
      data.standings = data.standings.filter(row => participated.has(row.player))
        .map((row,index) => ({...row,position:index+1}));
    }
    data.teamPlayers =
      t.engineVersion === 'swiss-v1' && ['team_internal', 'inter_team'].includes(type);
  }
  return data;
}
