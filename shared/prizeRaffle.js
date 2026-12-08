// Pure functions shared by the judge UI and the isolated completed-club API.
export function raffleEligible(rows, config, winners = []) {
  const excluded = new Set([...config.excludedIds, ...winners.map(w => w.player)]);
  return rows.filter(row => row.position > config.excludeTop && !excluded.has(row.player));
}
export function completedClubRaffle(t) {
  return !!t && (t.type === 'quarterly' || t.type == null) && t.source === 'live' &&
    t.engineVersion === 'swiss-v1' && t.status === 'completed' && t.phase === 'completed';
}
export function raffleRows(t) {
  const played = new Set((t.rounds || []).flatMap(round => (round.matches || [])
    .filter(match => match.result)
    .flatMap(match => [match.player1, match.player2].filter(Boolean).map(String))));
  const seen = new Set();
  return (t.finalStandings || []).filter(row => {
    const id = String(row.player);
    if (!played.has(id) || seen.has(id)) return false;
    seen.add(id); return true;
  }).map((row, index) => ({player: String(row.player), playerName: row.playerName, position: index + 1}));
}
