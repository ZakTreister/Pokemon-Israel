import PageBackButton from '../components/ui/PageBackButton';
import { Card } from '../components/ui/Card';
import { useEffect,useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import { eventsService } from '../services/events';
import { publicTeams } from '../services/publicTeams';
import type { EventDetails } from '../types/event';
import type { Team } from '../types/team';
import { PageHero } from '../components/ui/PageHero';
import { requestError } from '../utils/requestError';
import Button from '../components/ui/Button';
import PublicUpdateCard from '../features/updates/components/PublicUpdateCard';
import TournamentLiveIndicator from '../features/tournaments/components/TournamentLiveIndicator';
import SafeHtml from '../components/content/SafeHtml';
export default function EventDetailsPage(){
 const {id=''}=useParams();
 return <EventDetails key={id} id={id}/>;
}
function EventDetails({id}:{id:string}){
 const [event,setEvent]=useState<EventDetails|null>(null),[error,setError]=useState(''),[teams,setTeams]=useState<Team[]>([]);
 useEffect(()=>{let active=true;eventsService.get(id).then(r=>{if(active)setEvent(r)}).catch(e=>{if(active)setError(requestError(e))});publicTeams.list().then(t=>{if(active)setTeams(t)}).catch(()=>{});return ()=>{active=false};},[id]);
 const name=(id:string)=>teams.find(t=>t.id===id)?.name||'נבחרת';
 if(error)return <div className="container py-8"><p role="alert" className="text-destructive">{error}</p></div>;
 if(!event)return null;
 const allStars=event.category==='all_stars';
 return <div data-analytics-kind="event" data-analytics-id={event.status==='published'?event.id:undefined}><PageHero league={allStars?'allStars':'kids'} variant={allStars?'all-stars':'dark'} title={event.title} highlightWord="אירוע" subtitle={event.description}>
 <p className="text-sm font-bold text-white/90" aria-label="סוג ותאריך האירוע">{event.category==='club'?'אירוע חוגים':'אירוע אולסטארז'} {event.startDate&&'· '+new Date(event.startDate).toLocaleDateString('he-IL')}</p>
 </PageHero>
 <div className="container py-8 space-y-8">
 <PageBackButton to="/tournaments" label="חזרה לאירועים"/>
 <>
 {(event.bodyHtml||event.mobileEnabled&&event.mobileHtml)&&<Card variant="public" className="p-5" role="article" aria-label="תוכן האירוע"><SafeHtml html={event.bodyHtml||''} mobileHtml={event.mobileHtml} mobileEnabled={event.mobileEnabled}/></Card>}
 {!!event.updates?.length&&<section className="space-y-4" aria-label="עדכונים"><h2 className="text-2xl font-extrabold">עדכונים</h2>
 <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{event.updates.map(u=><PublicUpdateCard key={u.id} update={u}/>)}</div>
 </section>}
 {(event.tournaments.length>0||event.fixtures?.some(f=>!f.tournamentId))&&<section className="space-y-3"><h2 className="text-2xl font-extrabold">טורנירי האירוע ותוצאות</h2>
 {event.tournaments.map(t=>{
  const completed=t.lifecycle==='completed';
  const started=completed||t.phase==='running'||(t.lifecycle==='active'&&t.status!=='upcoming');
  const count=t.registeredParticipants??t.currentParticipants;
  const countLabel=t.registeredParticipants!=null||!started?'משתתפים רשומים':'משתתפים';
  return <Card key={t.id} variant="public" role="article" className="p-4 flex flex-col items-stretch gap-3 md:flex-row md:flex-wrap md:justify-between md:items-center">
   <div className="min-w-0">
    <h3 className="font-bold flex items-center gap-2"><TournamentLiveIndicator live={t.isLive === true}/>{t.title}</h3>
    <p className="text-sm text-muted-foreground">{new Date(t.date).toLocaleDateString('he-IL')} · {completed?'הסתיים':started?'פעיל':'מתוכנן'}</p>
    {Number.isFinite(count)&&<p className="mt-1 text-sm font-semibold">{count} {countLabel}</p>}
   </div>
   {(t.type==='quarterly'||t.type==='inter_team'||completed)?<Button variant="outline" className="w-full md:w-auto" asChild><Link to={'/tournaments/'+t.id}>{started?'צפייה בתוצאות':'לפרטים המלאים'}</Link></Button>:<span className="text-sm text-muted-foreground">התוצאות יפורסמו בסיום המפגש</span>}
  </Card>;
 })}
 {event.fixtures?.filter(f=>!f.tournamentId).map(f=><Card key={f.id} variant="public" role="article" className="p-4"><strong>{name(f.firstTeam)} נגד {name(f.secondTeam)}</strong><p className="text-sm text-muted-foreground">{new Date(f.date).toLocaleString('he-IL')} {f.location} · מפגש מתוכנן</p></Card>)}</section>}
 {!!event.contentPages?.length&&<Card variant="public" role="region" aria-label="מידע נוסף" className="p-5 space-y-3"><h2 className="text-xl font-extrabold">מידע נוסף</h2>{event.contentPages.map(page=><Link key={page.id} to={'/content/'+page.id} className="block rounded-lg border p-3 hover:border-blue-500"><strong>{page.title}</strong>{page.subtitle&&<p className="text-sm text-muted-foreground">{page.subtitle}</p>}</Link>)}</Card>}

 </>
 <div data-analytics-end aria-hidden="true" className="h-px"/>
 </div></div>;
}
