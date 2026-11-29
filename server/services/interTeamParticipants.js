import Player from '../models/playerModel.js';

const id = value => String(value?._id ?? value);
const fail = message => { const error = new Error(message); error.statusCode = 400; throw error; };

/** Unchecking a child changes next-round eligibility, never the team roster or
 * historical snapshots. Revalidate current membership only for new selections;
 * rechecking a previously unchecked child is also a new selection.
 */
export async function planInterTeamParticipants(tournament, playerIds, loadPlayers = ids =>
  Player.find({_id: {$in: ids}, playerType: 'team', isActive: true,
    team: {$in: tournament.interTeamSides.map(side => side.team)},
    teamMembershipStatus: {$ne: 'dismissed'}})) {
  const teams = tournament.interTeamSides.map(side => id(side.team));
  const historical = tournament.playerParticipants.map(row =>
    typeof row.toObject === 'function' ? row.toObject() : {...row});
  const known = new Map(historical.map(row => [id(row.player), row]));
  const current = new Set((tournament.nextRoundParticipantIds ?? historical.map(row => row.player)).map(id));
  const additions = playerIds.filter(player => !current.has(player) || !known.has(player));
  const players = additions.length ? await loadPlayers(additions) : [];
  const eligible = new Map(players.map(player => [id(player._id), player]));
  if (additions.some(player => !eligible.has(player)))
    fail('ניתן להוסיף לסבב רק שחקנים פעילים מנבחרות המפגש');
  for (const playerId of additions) {
    const player = eligible.get(playerId);
    const previous = known.get(playerId);
    if (previous && id(previous.team) !== id(player.team))
      fail('שיוך השחקן לנבחרת השתנה מאז תחילת המפגש');
    if (!previous) {
      const snapshot = {player: player._id, team: player.team,
        nameSnapshot: `${player.firstName} ${player.lastName}`, citySnapshot: player.city || ''};
      historical.push(snapshot);
      known.set(playerId, snapshot);
    }
  }
  if (teams.some(team => !playerIds.some(player => id(known.get(player)?.team) === team)))
    fail('יש לבחור לפחות שחקן משתתף אחד מכל נבחרת');
  return {playerParticipants: historical, nextRoundParticipantIds: playerIds, currentParticipants: playerIds.length};
}

/** Pair only currently eligible Players, intersected with the saved checkbox
 * selection. Historical snapshots are retained even when a child is disabled.
 */
export async function eligibleInterTeamRoundParticipants(tournament, loadPlayers = ids =>
  Player.find({_id: {$in: ids}, playerType: 'team', isActive: true,
    team: {$in: tournament.interTeamSides.map(side => side.team)},
    teamMembershipStatus: {$ne: 'dismissed'}}).select('_id team')) {
  const selected=(tournament.nextRoundParticipantIds ?? tournament.playerParticipants.map(row=>row.player)).map(id);
  const teamsByPlayer=new Map(tournament.playerParticipants.map(row=>[id(row.player),id(row.team)]));
  const active=new Map((await loadPlayers(selected)).map(player=>[id(player._id),id(player.team)]));
  return selected.filter(player=>active.has(player)&&active.get(player)===teamsByPlayer.get(player));
}
