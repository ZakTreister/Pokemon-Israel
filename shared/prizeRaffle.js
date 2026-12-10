import { isTournamentDay } from './tournamentDomain.js';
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

export function combinedRaffleStartedToday(t, now = new Date()) {
  const dates = [...(t.rounds || []), ...(t.invalidatedRounds || []).flatMap(item => item.rounds || [])]
    .filter(round => round.number === 1 && round.createdAt != null)
    .map(round => new Date(round.createdAt).getTime()).filter(Number.isFinite);
  return dates.length > 0 && isTournamentDay(Math.min(...dates), now);
}
export function combinedRaffleCompleted(t, now = new Date()) {
  return !!t && ['quarterly','team_internal','inter_team'].includes(t.type) &&
    t.source === 'live' && t.engineVersion === 'swiss-v1' &&
    t.phase === 'completed' && t.status === 'completed' && combinedRaffleStartedToday(t, now);
}
export function combinedRaffleReady(selected, choices) {
  return selected.length > 0 && selected.every(id => choices.some(t =>
    t.id === id && t.phase === 'completed' && t.status === 'completed' && t.startedToday));
}
// The same personal standing adjustment is used for completed inter-team data
// in the browser and for live/public standings on the server.
export function applyInterTeamBenchCredits(standings, rounds) {
  const benches=new Map();
  for(const round of rounds) for(const player of new Set((round.benchPlayerIds??[]).map(String)))
    benches.set(player,(benches.get(player)??0)+1);
  return standings.filter(row=>row.matchesPlayed>0)
    .map(row=>({...row,player:String(row.player),points:row.points+3*(benches.get(String(row.player))??0)}))
    .sort((a,b)=>b.points-a.points||b.omp-a.omp||b.gwp-a.gwp||b.ogp-a.ogp||a.position-b.position)
    .map((row,index)=>({...row,position:index+1}));
}
export function combinedRaffleRows(t, interTeam = false) {
  const finalStandings=interTeam?applyInterTeamBenchCredits(t.finalStandings || [],(t.rounds || []).filter(r=>r.matches.length&&r.matches.every(m=>m.result))):t.finalStandings;
  return raffleRows({...t,finalStandings});
}
export function combinedRafflePool(tournaments, config, winnerIds = []) {
  const seen = new Set(winnerIds);
  const pool = [];
  for (const t of tournaments) {
    const positions = new Set(config.positions[t.id] || []);
    for (const row of t.rows) {
      if (!positions.has(row.position) || seen.has(row.player)) continue;
      seen.add(row.player); pool.push(row);
    }
  }
  return pool;
}
export function defaultCombinedRaffleConfig(tournaments) {
  return {positions:Object.fromEntries(tournaments.map(t => [t.id,t.rows.map(r=>r.position).filter(p=>p>8)])),prizeCount:3};
}
export function validCombinedRaffleConfig(tournaments, config) {
  if (!config || !config.positions || typeof config.positions !== 'object' || Array.isArray(config.positions) ||
      !Number.isInteger(config.prizeCount) || config.prizeCount < 1 ||
      Object.keys(config.positions).length !== tournaments.length) return false;
  for (const t of tournaments) {
    const positions = config.positions[t.id];
    const known = new Set(t.rows.map(r=>r.position));
    if (!Array.isArray(positions) || positions.some(p=>!Number.isInteger(p)||!known.has(p))) return false;
  }
  return true;
}
export const combinedSpinDuration=6500;
export function newCombinedRaffle(tournaments) {
  return {ids:tournaments.map(t=>t.id).sort(),open:true,stage:'settings',config:defaultCombinedRaffleConfig(tournaments),winnerIds:[],lastDrawAt:0};
}
export function readCombinedRaffle(params,tournaments) {
  try {
    const state=JSON.parse(params.get('raffle') || 'null');
    if(!state||!Array.isArray(state.ids)||state.ids.join(',')!==tournaments.map(t=>t.id).sort().join(',')||
       typeof state.open!=='boolean'||!['settings','wheel'].includes(state.stage)||!validCombinedRaffleConfig(tournaments,state.config)||
       !Array.isArray(state.winnerIds)||new Set(state.winnerIds).size!==state.winnerIds.length||
       !Number.isSafeInteger(state.lastDrawAt)||state.lastDrawAt<0||state.lastDrawAt>Date.now()+combinedSpinDuration)return null;
    const pool=combinedRafflePool(tournaments,state.config);
    if(state.winnerIds.some(id=>!pool.some(r=>r.player===id))||state.winnerIds.length>state.config.prizeCount||
       (state.stage==='settings'&&state.winnerIds.length)||(state.stage==='wheel'&&state.config.prizeCount>pool.length)||
       (!!state.winnerIds.length!==!!state.lastDrawAt))return null;
    return state;
  } catch {return null;}
}
export function writeCombinedRaffle(params,state) {
  const next=new URLSearchParams(params);
  if(state)next.set('raffle',JSON.stringify(state));else next.delete('raffle');
  return next;
}
// Unbiased browser random index, with an injectable source for unit tests.
export function combinedRandomIndex(size, fill = array => globalThis.crypto.getRandomValues(array)) {
  if(!Number.isSafeInteger(size)||size<1||size>0x100000000)throw new Error('Invalid raffle pool');
  const limit=Math.floor(0x100000000/size)*size;
  const buffer=new Uint32Array(1);
  do{fill(buffer);}while(buffer[0]>=limit);
  return buffer[0]%size;
}
export function drawCombinedRaffle(tournaments,state,now=Date.now(),pick=combinedRandomIndex) {
  if(state.stage!=='wheel'||state.winnerIds.length>=state.config.prizeCount||
     (state.lastDrawAt&&now<state.lastDrawAt+combinedSpinDuration))return state;
  const pool=combinedRafflePool(tournaments,state.config,state.winnerIds);
  if(!pool.length)return state;
  return {...state,winnerIds:[...state.winnerIds,pool[pick(pool.length)].player],lastDrawAt:now};
}
