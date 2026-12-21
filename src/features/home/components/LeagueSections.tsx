import LoadingSkeleton from '../../../components/ui/LoadingSkeleton';
import {LeagueLogo} from '../../siteSettings/LeagueLogo';
import {Shield,Trophy} from 'lucide-react';
import {Link} from 'react-router-dom';
import {Card} from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import ContentSwiper from '../../../components/ui/ContentSwiper';
import {eventImage} from '../utils/homeMedia';
import MagazineStory from './MagazineStory';
import type {NationalRanking} from '../../../services/rankings';
import type {LeagueRow} from '../../../services/allStars';
import type {EventSummary} from '../../../types/event';
function Upcoming({events,allStars,loading,error}:{events:EventSummary[];allStars?:boolean;loading:boolean;error:string}){
 return <div className="space-y-3 min-w-0"><h3 className="cs-mag-panel-title text-xl font-bold">{allStars?'מפגשי נבחרות ואירועים קרובים':'טורנירים ואירועים קרובים'}</h3>
 {loading?<LoadingSkeleton label="טוען אירועים..." count={3}/>:error?<p role="alert">{error}</p>:events.length?<ContentSwiper variant="media" label={allStars?'אירועי אולסטארז קרובים':'אירועי ילדים קרובים'}>{events.map(ev=><MagazineStory key={ev.id} to={'/events/'+ev.id} title={ev.title} image={eventImage(ev)} label={ev.startDate?new Date(ev.startDate).toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem'}):'אירוע'} tone={allStars?'purple':'blue'} actionLabel="לפרטי האירוע"/>)}</ContentSwiper>:<p className="text-muted-foreground">אירועים קרובים יופיעו לאחר פרסומם.</p>}
 <Link className="font-bold" to={allStars?'/all-stars#matches':'/tournaments'}>{allStars?'לכל מפגשי הנבחרות':'לכל האירועים'} ←</Link>
 </div>;
}
function LeagueBanner({allStars=false,image}:{allStars?:boolean;image?:string}){
 return <Link to={allStars?'/all-stars':'/rankings'} className={'cs-mag-league '+(allStars?'cs-mag-league-stars':'cs-mag-league-kids')}>
 {image&&<img className="cs-mag-league-art" src={image} alt="" onError={event=>{event.currentTarget.hidden=true;}} key={image}/>}
 <div className="cs-mag-league-copy">
  <div className="cs-mag-league-sigil" aria-hidden="true">{allStars?'✦ ★ ✦':'✦ ◆'}</div>
  <LeagueLogo league={allStars?'allStars':'kids'} decorative className="cs-mag-league-logo" fallback={allStars?<Shield className="text-amber-300 shrink-0" size={42}/>:<Trophy className="text-yellow-300 shrink-0" size={42}/>}/>
  <div><h2 className="text-2xl font-black">{allStars?'ליגת האולסטארז':'הליגה הישראלית לילדים'}</h2><p>{allStars?'נבחרות למתקדמים':'חוגים וטורנירי ילדים ונוער'}</p><span className="cs-mag-league-cta">לכל הפרטים ←</span></div>
 </div></Link>;
}
export default function LeagueSections({kidsBannerUrl,allStarsBannerUrl,leaders,topMovers=[],standings,events,error,leadersLoading=false,eventsLoading=false,standingsLoading=false,leadersError='',eventsError='',standingsError=''}:{kidsBannerUrl?:string;allStarsBannerUrl?:string;leaders:NationalRanking[];topMovers?:NationalRanking[];standings:LeagueRow[];events:EventSummary[];error:string;leadersLoading?:boolean;eventsLoading?:boolean;standingsLoading?:boolean;leadersError?:string;eventsError?:string;standingsError?:string}){
 return <section className="container py-8 space-y-3">
 {error&&<p role="alert">{error}</p>}
 <div className="grid gap-5 lg:grid-cols-2 items-stretch">
  <Card variant="public" className="cs-mag-league-panel min-w-0 flex flex-col">
   <LeagueBanner image={kidsBannerUrl}/>
   <div className="cs-mag-league-body flex flex-1 flex-col gap-4 p-5"><div className="space-y-4"><h3 className="cs-mag-panel-title text-xl font-bold">דירוג השחקנים הארצי</h3>{leadersLoading?<><LoadingSkeleton label="טוען דירוג..." variant="ranking"/><LoadingSkeleton label="טוען עליות בדירוג" count={2}/></>:leadersError?<p role="alert">{leadersError}</p>:leaders.length?<table className="w-full text-sm cs-mag-rank-table"><thead><tr><th>מקום</th><th>שם שחקן</th><th>נקודות</th></tr></thead><tbody>{leaders.slice(0,3).map(row=><tr key={row.playerId}><td>{row.position}</td><td>{row.playerName}</td><td>{row.points}</td></tr>)}</tbody></table>:<p>הדירוג יופיע כשיהיו תוצאות.</p>}<Button asChild variant="outline"><Link to="/rankings">מצאו את עצמכם בדירוג ←</Link></Button></div>{!leadersLoading&&!leadersError&&topMovers.length>0&&<section className="space-y-2 border-t pt-3"><h3 className="text-lg font-bold">העלייה הגדולה בדירוג</h3><ul className="space-y-1 text-sm">{topMovers.slice(0,3).map(row=><li key={row.playerId} className="flex items-center justify-between gap-2"><span className="font-semibold min-w-0 break-words">{row.playerName}</span><span className="shrink-0 font-bold text-emerald-700 dark:text-emerald-400">↑ {row.rankChange} מקומות</span></li>)}</ul></section>}<div className="mt-auto space-y-4"><hr/><Upcoming loading={eventsLoading} error={eventsError} events={events.filter(e=>e.category==='club')}/></div></div>
  </Card>
  <Card variant="public" className="min-w-0 overflow-hidden flex flex-col">
   <LeagueBanner allStars image={allStarsBannerUrl}/>
   <div className="flex flex-1 flex-col gap-4 p-5"><div className="space-y-4"><h3 className="cs-mag-panel-title text-xl font-bold">טבלת הנבחרות</h3>{standingsLoading?<LoadingSkeleton label="טוען טבלת נבחרות..." variant="ranking" count={4}/>:standingsError?<p role="alert">{standingsError}</p>:standings.length?<table className="w-full text-sm cs-mag-rank-table"><thead><tr className="border-b"><th className="text-start p-2">מקום</th><th className="text-start p-2">נבחרת</th><th className="text-start p-2">נקודות</th></tr></thead><tbody>{standings.slice(0,5).map(t=><tr key={t.id} className="border-b"><td className="p-2">{t.played?t.position:'—'}</td><td className="p-2"><Link to={'/teams/'+t.id} className="flex items-center gap-2 font-bold">{t.logo&&<img className="size-8 object-contain" src={t.logo} alt=""/>}{t.name}</Link></td><td className="p-2 font-bold">{t.leaguePoints}</td></tr>)}</tbody></table>:<p>אין נבחרות להצגה.</p>}<Button asChild variant="outline"><Link to="/all-stars#standings">עקבו אחר הנבחרות ←</Link></Button></div><div className="mt-auto space-y-4"><hr/><Upcoming allStars loading={eventsLoading} error={eventsError} events={events.filter(e=>e.category==='all_stars')}/><Link className="block font-bold" to="/all-stars">לטורנירי האימון השבועיים ←</Link></div></div>
  </Card>
 </div></section>;
}
