import Player from '../models/playerModel.js';

const id = value => String(value?._id ?? value);
const fail = message => { const error = new Error(message); error.statusCode = 400; throw error; };
const beforeFirstRound = t => t.phase === 'setup' && t.rounds.length === 0;
const snapshot = player => ({player: player._id, team: player.team,
  nameSnapshot: `${player.firstName} ${player.lastName}`, citySnapshot: player.city || ''});

// The same current-roster query serves setup previews, saves and every draw.
const loadEligiblePlayers = (tournament, ids) => Player.find({
  ...(ids === undefined ? {} : {_id: {$in: ids}}),
  playerType: 'team', isActive: true,
  team: {$in: tournament.interTeamSides.map(side => side.team)},
  teamMembershipStatus: {$ne: 'dismissed'},
}).select('_id team firstName lastName city').sort({firstName:1,lastName:1,_id:1});

function eligibleSelectedIds(tournament, selected, players) {
  const teamsByPlayer = new Map(tournament.playerParticipants.map(row => [id(row.player), id(row.team)]));
  const active = new Map(players.map(player => [id(player._id), id(player.team)]));
  return selected.filter(player => active.has(player) && active.get(player) === teamsByPlayer.get(player));
}

/** Current setup preview only. No Player snapshots are persisted by reading it. */
export async function previewInterTeamParticipants(tournament,
  loadPlayers = ids => loadEligiblePlayers(tournament, ids)) {
  const players = await loadPlayers(undefined);
  const available = new Set(players.map(player => id(player._id)));
  const selected = (tournament.nextRoundParticipantIds ?? players.map(player => player._id)).map(id)
    .filter(player => available.has(player));
  return {playerParticipants: players.map(snapshot), nextRoundParticipantIds: selected,
    currentParticipants: selected.length};
}

/** Save checkbox intent separately from competition history. Setup snapshots
 * are created only by a successful first draw. Running rounds keep all history.
 */
export async function planInterTeamParticipants(tournament, playerIds,
  loadPlayers = ids => loadEligiblePlayers(tournament, ids), {forDraw = false} = {}) {
  const setup = beforeFirstRound(tournament);
  const teams = tournament.interTeamSides.map(side => id(side.team));
  const historical = setup ? [] : tournament.playerParticipants.map(row =>
    typeof row.toObject === 'function' ? row.toObject() : {...row});
  const known = new Map(historical.map(row => [id(row.player), row]));
  const current = new Set((tournament.nextRoundParticipantIds ?? historical.map(row => row.player)).map(id));
  const additions = playerIds.filter(player => !current.has(player) || !known.has(player));
  const players = await loadPlayers(playerIds);
  const eligible = new Map(players.map(player => [id(player._id), player]));
  if (!setup && additions.some(player => !eligible.has(player)))
    fail('ניתן להוסיף לסבב רק שחקנים פעילים מנבחרות המפגש');
  for (const playerId of additions) {
    const player = eligible.get(playerId);
    if (!player) continue; // Setup rosters can change between display and save.
    const previous = known.get(playerId);
    if (previous && id(previous.team) !== id(player.team))
      fail('שיוך השחקן לנבחרת השתנה מאז תחילת המפגש');
    if (!previous) {
      const row = snapshot(player);
      historical.push(row);
      known.set(playerId, row);
    }
  }
  const selected = eligibleSelectedIds({playerParticipants: historical}, playerIds, players);
  if (selected.length > 128) fail('ניתן לשתף עד 128 שחקנים במפגש');
  if (teams.some(team => !selected.some(player => id(known.get(player)?.team) === team)))
    fail('יש לבחור לפחות שחקן פעיל אחד מכל נבחרת');
  return {playerParticipants: setup && !forDraw ? [] : historical,
    nextRoundParticipantIds: selected, currentParticipants: selected.length};
}

export async function planInterTeamDrawParticipants(tournament,
  loadPlayers = ids => loadEligiblePlayers(tournament, ids)) {
  const requested = tournament.nextRoundParticipantIds ??
    (beforeFirstRound(tournament) ? undefined : tournament.playerParticipants.map(row => row.player));
  const players = await loadPlayers(requested);
  const selected = (requested ?? players.map(player => player._id)).map(id);
  return planInterTeamParticipants(tournament, selected, async () => players, {forDraw:true});
}

// Compatibility helper for inspecting the active subset without persisting it.
export async function eligibleInterTeamRoundParticipants(tournament,
  loadPlayers = ids => loadEligiblePlayers(tournament, ids)) {
  const selected = (tournament.nextRoundParticipantIds ?? tournament.playerParticipants.map(row => row.player)).map(id);
  return eligibleSelectedIds(tournament, selected, await loadPlayers(selected));
}
