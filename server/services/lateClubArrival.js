// Late entry never redraws or alters other matches.
export function lateRoundChoice(round) {
  return round && round.matches.some(match => match.player2 && !match.result)
    ? round.number : null;
}

export function planLateClubArrival(round, playerId, choice = 'next') {
  if (choice !== 'current' || !lateRoundChoice(round)) return {placement:'next'};
  if (round.matches.some(match => [match.player1,match.player2].some(id => id != null && String(id) === String(playerId))))
    return {placement:'current',matches:round.matches};
  const bye = round.matches.findIndex(match => !match.player2 && match.result?.winner === 'bye');
  if (bye >= 0) return {placement:'current',matches:round.matches.map((match,index) => index === bye
    ? {...match,player2:playerId,result:null,resultRevision:(match.resultRevision || 0)+1} : match)};
  return {placement:'current',matches:[...round.matches,{table:Math.max(0,...round.matches.map(match=>match.table))+1,
    player1:playerId,player2:null,resultRevision:0,result:{winner:'bye',score1:0,score2:0,drawnGames:0}}]};
}
