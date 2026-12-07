export const normalizeName = value => String(value ?? '').normalize('NFKC')
  .replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, '')
  .replace(/["'״׳\u05BE\-–—]/g, ' ').trim().toLowerCase().replace(/\s+/g, ' ');
const compact = value => normalizeName(value).replace(/\s/g, '');
const consonants = value => compact(value).replace(/[אהוי]/g, '').replace(/[ךםןףץ]/g, x => ({ך:'כ',ם:'מ',ן:'נ',ף:'פ',ץ:'צ'})[x]);
export const NAME_REVIEW_THRESHOLD=80;
function distance(a,b) {
  let row = Array.from({length:b.length+1}, (_,i)=>i);
  for (let i=1;i<=a.length;i++) {
    const next=[i];
    for(let j=1;j<=b.length;j++) next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+Number(a[i-1]!==b[j-1]));
    row=next;
  }
  return row[b.length];
}
// A heuristic for surfacing candidates, not a calibrated probability of identity.
const similarityScore=(a,b,edits)=>a&&b?Math.round(100*(1-edits/Math.max(a.length,b.length))):0;
export function nameSimilarity(left,right){
  const a=compact(left),b=compact(right);
  return similarityScore(a,b,distance(a,b));
}
export function matchRegistration(fields, players) {
  const full=normalizeName(fields.fullName);
  const city=normalizeName(fields.city);
  const words=full.split(' ');
  const compactFull=compact(full),skeletonFull=consonants(full),sortedWords=words.slice().sort().join(' ');
  const candidates=[];
  for(const p of players) {
    const name=normalizeName(p.firstName+' '+p.lastName);
    const parts=name.split(' ');
    const compactName=compact(name);
    const exact=compactName===compactFull;
    const sameCity=!!city&&city===normalizeName(p.city);
    const sameEdges=words.length>1&&parts.length>1&&words[0]===parts[0]&&words.at(-1)===parts.at(-1);
    const skeleton=consonants(name);
    const edits=distance(compactName,compactFull);
    const similarity=similarityScore(compactName,compactFull,edits);
    const similar=exact||similarity>=NAME_REVIEW_THRESHOLD||(skeleton.length>=4&&skeleton===skeletonFull)||
      sortedWords===parts.slice().sort().join(' ')||sameEdges||
      (compactFull.length>=6&&edits<=1);
    if(similar) candidates.push({id:String(p._id),name:p.firstName+' '+p.lastName,city:p.city||'',active:p.isActive,exact,sameCity,similarity,score:(exact?80:45)+(sameCity?20:0)});
  }
  candidates.sort((a,b)=>b.score-a.score);
  // Fuzzy matches cannot prevent an unambiguous exact match, but every exact
  // name (including inactive profiles) counts toward uniqueness.
  const exactMatches=candidates.filter(c=>c.exact);
  const best=exactMatches.length===1?exactMatches[0]:null;
  const competingCityMatch=candidates.some(c=>c.id!==best?.id&&c.sameCity);
  const fillCity=!!(best?.active&&city&&!normalizeName(best.city)&&!competingCityMatch);
  const playerId=best?.active&&(best.sameCity||fillCity)?best.id:null;
  return {playerId,fillCity:!!playerId&&fillCity,exactCount:exactMatches.length,candidates:candidates.slice(0,15)};
}

/** Decisions apply to this source row only. A released row must wait for staff. */
export function registrationDecision(match,{fullName,city,manualReview=false}){
 const exact=match.candidates.find(c=>c.exact);
 const reason=manualReview?'הוחזר לבדיקה ידנית':
   match.exactCount>1?'נמצאו מספר שחקנים עם אותו שם; נדרש אישור':
   exact&&!exact.active?'השחקן אינו פעיל':
   exact&&city&&normalizeName(exact.city)&&!exact.sameCity?'העיר בגיליון שונה מהעיר באתר; נדרש אישור':
   match.candidates.length?'התאמת שם דורשת בדיקה':
   !city||normalizeName(fullName).split(/\s+/).length<2?'חסרים פרטי זיהוי':'';
 return {choice:manualReview?null:match.playerId||(!reason?'new':null),reason};
}
