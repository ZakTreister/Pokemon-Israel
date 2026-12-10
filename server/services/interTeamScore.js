import { calculateStandings } from './swiss.js';
const id = value => String(value?._id ?? value);

/**
 * Compute the actual meeting scoreboard from completed cross-team matches.
 * Bench players are deliberately not counted, and match wins are not
 * confused with individual Swiss ranking points.
 */
export function calculateInterTeamScore(tournament) {
  const teams = (tournament.interTeamSides ?? []).map(side => id(side.team));
  const scores = teams.map(team => ({
    team, matchWins: 0, matchDraws: 0, gameWins: 0, gameDraws: 0, gamesPlayed: 0,
  }));
  const teamsByPlayer = new Map(
    (tournament.playerParticipants ?? []).map(row => [id(row.player), id(row.team)]),
  );
  for (const round of tournament.rounds ?? []) {
    for (const match of round.matches ?? []) {
      if (!match.player2 || !match.result || match.result.winner === 'bye') continue;
      const first = teams.indexOf(teamsByPlayer.get(id(match.player1)));
      const second = teams.indexOf(teamsByPlayer.get(id(match.player2)));
      if (first < 0 || second < 0 || first === second)
        throw new Error('Invalid inter-team pairing in saved competition');
      const result = match.result;
      scores[first].gameWins += result.score1 ?? 0;
      scores[second].gameWins += result.score2 ?? 0;
      scores[first].gameDraws += result.drawnGames ?? 0;
      scores[second].gameDraws += result.drawnGames ?? 0;
      const played = (result.score1 ?? 0) + (result.score2 ?? 0) + (result.drawnGames ?? 0);
      scores[first].gamesPlayed += played;
      scores[second].gamesPlayed += played;
      if (result.winner === 'draw') {
        scores[first].matchDraws++;
        scores[second].matchDraws++;
      } else {
        scores[result.winner === 'player1' ? first : second].matchWins++;
      }
    }
  }
  return scores;
}

// Personal points include bench rounds only after at least one completed real match.
export function calculateInterTeamPersonalStandings(tournament) {
  const rounds=(tournament.rounds??[]).filter(r=>r.matches.length>0&&r.matches.every(m=>m.result));
  const benches=new Map();
  for(const round of rounds) for(const player of new Set((round.benchPlayerIds??[]).map(id))) benches.set(player,(benches.get(player)??0)+1);
  return calculateStandings(tournament.playerParticipants??[],rounds)
    .filter(row=>row.matchesPlayed>0)
    .map(row=>({...row,points:row.points+3*(benches.get(row.player)??0)}))
    .sort((a,b)=>b.points-a.points||b.omp-a.omp||b.gwp-a.gwp||b.ogp-a.ogp||a.position-b.position)
    .map((row,index)=>({...row,position:index+1}));
}
