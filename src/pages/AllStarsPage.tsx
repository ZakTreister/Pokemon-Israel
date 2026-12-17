import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { eventsService } from '../services/events';
import { publicTeams } from '../services/publicTeams';
import WeeklyTrainingResults from '../features/teams/components/WeeklyTrainingResults';
import TeamTeachers from '../features/teams/components/TeamTeachers';
import type { EventSummary } from '../types/event';
import type { Team } from '../types/team';
import {TeamFanCards} from '../components/teams/AllStarsTeamsSection';
import {useFavoriteSelection} from '../features/teams/hooks/useFavoriteTeam';
import {updateForTeam} from '../features/home/utils/favoriteContent';
import MagazineStory from '../features/home/components/MagazineStory';
import {eventImage,newsImage,newsHref} from '../features/home/utils/homeMedia';
import ManagedPageIntro from '../components/content/ManagedPageIntro';
import { Card } from '../components/ui/Card';
import RankingFreshness from '../components/rankings/RankingFreshness';
import { requestError } from '../utils/requestError';
import updatesService from '../features/updates/updatesService';
import type { Update } from '../types/update';
import type { LeagueRow } from '../services/allStars';
interface RecentMeeting {id:string;date:string;eventId:string|null;teams:Array<{id:string;name:string}>;gameWins:number[];matchWins:number[];}
interface Fixture {phase?:string|null;openingRound?:boolean;eventStartDate?:string|null;id:string;eventId:string;date:string;location:string;firstTeam:{id:string;name:string};secondTeam:{id:string;name:string};tournamentId:string|null;}
export default function AllStarsPage(){
 const [lastUpdatedAt,setLastUpdatedAt]=useState<string|null>(null);
 const [updates,setUpdates]=useState<Update[]>([]),[recentMeetings,setRecentMeetings]=useState<RecentMeeting[]>([]),[teams,setTeams]=useState<Team[]>([]),[table,setTable]=useState<LeagueRow[]>([]),[fixtures,setFixtures]=useState<Fixture[]>([]),[events,setEvents]=useState<EventSummary[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;Promise.all([
 publicTeams.list(),
 api.get<{standings:LeagueRow[];lastUpdatedAt?:string|null;fixtures:Fixture[];recentMeetings:RecentMeeting[]}>('/api/all-stars/overview').then(r=>r.data),
 eventsService.list({category:'all_stars',pageSize:20}),
 updatesService.getUpdates(),
 ]).then(([t,overview,e,u])=>{if(active){setTeams(t);setTable(overview.standings);setLastUpdatedAt(overview.lastUpdatedAt??null);setFixtures(overview.fixtures);setRecentMeetings(overview.recentMeetings||[]);setEvents(e.items);setUpdates(u);}}).catch(e=>{if(active)setError(requestError(e));}).finally(()=>{if(active)setLoading(false);});return()=>{active=false};},[]);
 const now=Date.now(),upcoming=fixtures.filter(f=>f.phase!=='completed'&&new Date(f.date).getTime()>=now);
 const fan=useFavoriteSelection();
 const favorite=fan.selected;
 const leagueUpdates=updates.filter(u=>u.teamIds?.length||u.eventId&&events.some(ev=>ev.id===u.eventId)).sort((a,b)=>{
   const preferred=(u:Update)=>Number(!!favorite&&updateForTeam(u,favorite,fixtures));
   return preferred(b)-preferred(a)||new Date(b.date).getTime()-new Date(a.date).getTime();
 });
 return <div>
 <ManagedPageIntro pageId="all-stars"/>
 <div className="container py-8 sm:py-12 space-y-10">
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {loading?<p role="status">טוען פעילות ליגה...</p>:<>
 <section id="matches" className="scroll-mt-24"><Card variant="public" className="space-y-3 p-4 sm:p-6"><h2 className="text-2xl font-extrabold">המשחקים הקרובים</h2>
 {upcoming.filter((f,i,a)=>f.openingRound&&a.findIndex(x=>x.eventId===f.eventId)===i).map(f=><h3 key={f.eventId} className="font-bold text-lg">מחזור הפתיחה{f.eventStartDate?' · '+new Date(f.eventStartDate).toLocaleDateString('he-IL',{weekday:'long',day:'numeric',month:'numeric',timeZone:'Asia/Jerusalem'}):''}</h3>)}
 {upcoming.length?upcoming.slice(0,6).map(f=><article key={f.id} className="cs-public-card p-5 flex flex-wrap gap-3 justify-between items-center">
 <div><h3 className="font-extrabold text-xl">{f.firstTeam.name} מול {f.secondTeam.name}</h3><p className="text-muted-foreground">{new Date(f.date).toLocaleString('he-IL')}{f.location?' · '+f.location:''}</p></div>
 <Link className="text-blue-500 font-bold" to={'/events/'+f.eventId}>למשחק ולעדכונים ←</Link></article>):<p>המפגש הקרוב יופיע לאחר פרסום לוח המשחקים.</p>}
 {!!recentMeetings.length&&<div className="space-y-2"><h3 className="font-bold text-lg">תוצאות אחרונות</h3>{recentMeetings.slice(0,4).map(m=><Link key={m.id} to={'/tournaments/'+m.id} className="block border rounded-lg p-3 hover:border-blue-500"><strong>{m.teams.map(t=>t.name).join(' מול ')}</strong><p className="text-sm text-muted-foreground">{new Date(m.date).toLocaleDateString('he-IL')} · ניצחונות במשחקונים {m.gameWins.join(' : ')}</p></Link>)}</div>}</Card></section>
 <section id="standings" className="scroll-mt-24"><Card variant="public" className="space-y-3 p-4 sm:p-6"><h2 className="text-2xl font-extrabold">טבלת הנבחרות</h2>
 <RankingFreshness lastUpdatedAt={lastUpdatedAt}/>
 <ul className="space-y-3 md:hidden">
 {table.map(t=>(
   <li key={t.id}>
     <Card className="p-3">
       <div className="flex flex-wrap items-center justify-between gap-3">
         <div className="flex min-w-0 flex-1 items-center gap-2">
           {t.logo&&<img src={t.logo} alt="" className="size-9 shrink-0 object-contain"/>}
           <div className="min-w-0">
             <Link to={'/teams/'+t.id} className="break-words font-bold hover:underline">
               <bdi>{t.name}</bdi>
             </Link>
             <p className="text-sm text-muted-foreground">מקום {t.position}</p>
           </div>
         </div>
         <div className="shrink-0 rounded-md bg-muted px-3 py-1 text-center">
           <strong className="block text-xl tabular-nums">{t.leaguePoints}</strong>
           <span className="text-xs text-muted-foreground">נקודות</span>
         </div>
       </div>
       <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2 border-t border-border pt-3 text-center min-[360px]:grid-cols-4">
         {[
           {label:'משחקים',value:t.played},
           {label:'ניצחונות',value:t.wins},
           {label:'תיקו',value:t.draws},
           {label:'הפסדים',value:t.losses},
         ].map(({label,value})=>(
           <div key={label}>
             <dt className="text-xs text-muted-foreground">{label}</dt>
             <dd className="font-semibold tabular-nums">{value}</dd>
           </div>
         ))}
       </dl>
     </Card>
   </li>
 ))}
 </ul>
 <div className="hidden md:block"><table className="w-full text-sm sm:text-base"><thead><tr className="bg-navy-700 text-white">{['מקום','נבחרת','ניקוד','משחקים','ניצחונות','תיקו','הפסדים'].map(h=><th key={h} className="p-2 text-start">{h}</th>)}</tr></thead><tbody>{table.map(t=><tr key={t.id} className="border-b"><td className="p-2">{t.position}</td><td className="p-2 font-bold"><Link to={'/teams/'+t.id}>{t.name}</Link></td><td className="p-2 font-bold">{t.leaguePoints}</td><td className="p-2">{t.played}</td><td className="p-2">{t.wins}</td><td className="p-2">{t.draws}</td><td className="p-2">{t.losses}</td></tr>)}</tbody></table></div>
 <p className="text-sm text-muted-foreground">ניצחון במשחק: 3 נקודות · תיקו: נקודה אחת</p><details className="text-sm"><summary className="cursor-pointer font-bold">איך נקבע הדירוג?</summary><p>הדירוג נקבע לפי סך הנקודות במשחקים ששוחקו במפגשי הליגה שהסתיימו. הפסד מזכה ב־0 נקודות. נבחרות עם ניקוד שווה חולקות את אותו מקום.</p></details></Card></section>
 <section className="space-y-4"><h2 className="text-2xl font-extrabold">איזו נבחרת אתם מעודדים?</h2><TeamFanCards teams={teams} favorite={fan}/></section>
 <WeeklyTrainingResults teams={teams} favoriteId={favorite}/>
 <TeamTeachers teams={teams}/>
 <section><Card variant="public" className="space-y-3 p-4 sm:p-6"><h2 className="text-2xl font-extrabold">מה חדש בליגה?</h2><div className="grid gap-3 sm:grid-cols-2">{events.map(ev=><MagazineStory key={ev.id} title={ev.title} image={eventImage(ev)} to={'/events/'+ev.id} label="אירועים" tone="purple" description={ev.description}/>)}</div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{leagueUpdates.slice(0,6).map(u=><MagazineStory key={u.id} title={u.title} image={newsImage(u)} to={newsHref(u)} label="חדשות" tone="purple"/>)}</div></Card></section>
 </>}</div></div>;
}
