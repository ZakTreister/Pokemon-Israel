// Projection URL stores display preferences only; the server owns all clocks.
const tournamentIds=values=>[...new Set(values.filter(v=>typeof v==='string'&&/^[a-f0-9]{24}$/i.test(v)).map(v=>v.toLowerCase()))].slice(0,4);
export function readMainScreenState(params,fallbackIds=[]){
  return {selected:tournamentIds(params.has('tournaments')?(params.get('tournaments')||'').split(','):fallbackIds),
    full:params.get('full')==='1'};
}
export function writeMainScreenState(params,state){
  const next=new URLSearchParams(params);
  next.set('tournaments',tournamentIds(state.selected).join(','));
  if(state.full)next.set('full','1');else next.delete('full');
  for(const key of ['duration','remaining','startedAt','draftMinutes','draftSeconds'])next.delete(key);
  return next;
}

// Combined reporting keeps tournament selection, never historical round or fullscreen state.
export function writeReportSelection(params, selected){
  const next=writeMainScreenState(params,{selected,full:false});
  next.delete('round');
  // Strip the retired URL-persisted raffle from old reporting links.
  next.delete('raffle');
  return next;
}
