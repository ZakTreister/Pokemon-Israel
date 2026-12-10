// Pure local wheel rules. No storage, transport or tournament mutations.
export const spinDuration=6500;

export function uniqueRafflePlayers(tournaments) {
  const players=new Map();
  for(const tournament of tournaments) for(const row of tournament.rows)
    if(!players.has(row.player))players.set(row.player,row);
  return [...players.values()];
}
export function initialRaffleIds(tournaments,minimumPlaces) {
  return [...new Set(tournaments.flatMap(t=>t.rows
    .filter(row=>row.position>=(minimumPlaces[t.id]??1)).map(row=>row.player)))];
}
// Draft inputs may be empty or invalid while editing. Each selected
// tournament must contribute at least one eligible row; the combined pool
// must contain at least two distinct Player IDs before opening the wheel.
export function validateRaffleThresholds(tournaments,drafts) {
  const counts={};
  const invalidIds=[];
  const selectedIds=new Set();
  for(const t of tournaments){
    const raw=drafts[t.id];
    const place=typeof raw==='string'&&raw.trim()!==''?Number(raw):NaN;
    const eligible=Number.isSafeInteger(place)&&place>=1
      ?t.rows.filter(row=>row.position>=place):[];
    counts[t.id]=eligible.length;
    if(!eligible.length)invalidIds.push(t.id);
    for(const row of eligible)selectedIds.add(row.player);
  }
  return {counts,invalidIds,selectedIds:[...selectedIds],valid:tournaments.length>0&&invalidIds.length===0&&selectedIds.size>=2};
}
export function nextRafflePool(players,selectedIds,winners,allowRepeat) {
  const selected=new Set(selectedIds);
  const excluded=new Set(allowRepeat?[]:winners.map(w=>w.player));
  return players.filter(row=>selected.has(row.player)&&!excluded.has(row.player));
}
// Unbiased browser random index; source injectable for tests.
export function randomRaffleIndex(size,fill=array=>globalThis.crypto.getRandomValues(array)) {
  if(!Number.isSafeInteger(size)||size<1||size>0x100000000)throw new Error('Invalid raffle pool');
  const limit=Math.floor(0x100000000/size)*size;
  const buffer=new Uint32Array(1);
  do{fill(buffer);}while(buffer[0]>=limit);
  return buffer[0]%size;
}
export function drawRaffle(players,state,allowRepeat,now=Date.now(),pick=randomRaffleIndex) {
  if(state.spin&&now<state.spin.startedAt+state.spin.duration)return state;
  const pool=nextRafflePool(players,state.selectedIds,state.winners,allowRepeat);
  if(!pool.length)return state;
  const winner=pool[pick(pool.length)];
  return {
    selectedIds:allowRepeat?state.selectedIds:state.selectedIds.filter(id=>id!==winner.player),
    winners:[...state.winners,{...winner,drawnAt:now}],
    spin:{pool,winnerId:winner.player,startedAt:now,duration:spinDuration}
  };
}
