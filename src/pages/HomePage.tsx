import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import LeagueSections from '../features/home/components/LeagueSections';
import MyFavoriteTeam from '../features/home/components/MyFavoriteTeam';
import {useFavoriteSelection} from '../features/teams/hooks/useFavoriteTeam';
import {allStarsService,type Overview,type Meeting} from '../services/allStars';
import {publicTeams} from '../services/publicTeams';
import type {Team} from '../types/team';
import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Newspaper } from 'lucide-react';
import ActivePublicTournaments from '../features/home/components/ActivePublicTournaments';
import { useAppDispatch,useAppSelector } from '../hooks/redux';
import { fetchUpdates } from '../features/updates/updatesSlice';
import { getNationalRankings,type NationalRanking } from '../services/rankings';
import { eventsService } from '../services/events';
import type { EventSummary } from '../types/event';
import { requestError } from '../utils/requestError';
import { TRIAL_REGISTRATION_URL } from '../config/publicSite';
import AllStarsTeamsSection from '../components/teams/AllStarsTeamsSection';
import MagazineHero from '../features/home/components/MagazineHero';
import MagazineStories from '../features/home/components/MagazineStories';
import {siteSettingsService} from '../services/siteSettings';
import type {HomepageFeedItem} from '../types/homepageFeed';
import {useSiteSettings} from '../features/siteSettings/SiteSettingsProvider';
import {activeHomeConfig,defaultHomepage,eventIsCurrent,israelDay,selectHomeFeature} from '../../shared/homepage';
import Button from '../components/ui/Button';
export default function HomePage(){
 const dispatch=useAppDispatch(),{updates,isLoading:updatesBusy,hasLoaded:updatesLoaded,error:updatesError}=useAppSelector(s=>s.updates);
 const [recentContent,setRecentContent]=useState<HomepageFeedItem[]>([]),[recentLoading,setRecentLoading]=useState(true),[recentError,setRecentError]=useState('');
 const [events,setEvents]=useState<EventSummary[]>([]),[leaders,setLeaders]=useState<NationalRanking[]>([]),[error,setError]=useState('');
 const [topMovers,setTopMovers]=useState<NationalRanking[]>([]);
 const [leadersLoading,setLeadersLoading]=useState(true),[eventsLoading,setEventsLoading]=useState(true),[standingsLoading,setStandingsLoading]=useState(true);
 const [leadersError,setLeadersError]=useState(''),[eventsError,setEventsError]=useState(''),[standingsError,setStandingsError]=useState('');
 const [overview,setOverview]=useState<Overview|null>(null),[teams,setTeams]=useState<Team[]|null>(null),[live,setLive]=useState<Meeting[]>([]);
 const favorite=useFavoriteSelection();
 const {settings,status:settingsStatus}=useSiteSettings();
 const [extraEvents,setExtraEvents]=useState<EventSummary[]>([]);
 const [resolvedExtraIds,setResolvedExtraIds]=useState('');
 const today=israelDay(new Date());
 const config=activeHomeConfig(settings.homepage??defaultHomepage(),today);
 const extraIds=[...new Set([...(config.mode==='event'?[config.id]:[]),...config.items.filter(item=>item.kind==='event').map(item=>item.id)])].filter(id=>id&&!events.some(event=>event.id===id)).join(',');
 useEffect(()=>{let active=true;if(!extraIds){setExtraEvents([]);setResolvedExtraIds('');return;}Promise.all(extraIds.split(',').map(id=>eventsService.get(id).catch(()=>null))).then(rows=>{if(active){setExtraEvents(rows.filter((row):row is NonNullable<typeof row>=>!!row));setResolvedExtraIds(extraIds);}});return()=>{active=false};},[extraIds]);
 useEffect(()=>{let active=true;dispatch(fetchUpdates());
  siteSettingsService.recentContent().then(items=>{if(active)setRecentContent(items);}).catch(e=>{if(active)setRecentError(requestError(e));}).finally(()=>{if(active)setRecentLoading(false);});
  Promise.all([eventsService.list({category:'club',pageSize:16}),eventsService.list({category:'all_stars',pageSize:16})]).then(([a,b])=>{if(active)setEvents([...a.items,...b.items]);}).catch(e=>{if(active)setEventsError(requestError(e));}).finally(()=>{if(active)setEventsLoading(false);});
  getNationalRankings({pageSize:3}).then(r=>{if(active){setLeaders(r.rankings);setTopMovers(r.topMovers??[]);}}).catch(e=>{if(active)setLeadersError(requestError(e));}).finally(()=>{if(active)setLeadersLoading(false);});
  publicTeams.list().then(t=>{if(active)setTeams(t);}).catch(e=>{if(active)setError(requestError(e));});
  allStarsService.overview().then(o=>{if(active)setOverview(o);}).catch(e=>{if(active)setStandingsError(requestError(e));}).finally(()=>{if(active)setStandingsLoading(false);});
  return()=>{active=false};
 },[dispatch]);
 useEffect(()=>{if(!favorite.selected)return;let active=true,busy=false;
  const load=async()=>{if(busy)return;busy=true;try{const rows=await allStarsService.live();if(active)setLive(rows);}catch{if(active)setLive([]);}finally{busy=false;}};
  void load();const timer=window.setInterval(()=>void load(),30000);return()=>{active=false;window.clearInterval(timer);};
 },[favorite.selected]);
 const future=events.filter(e=>eventIsCurrent(e,today)).sort((a,b)=>Date.parse(a.startDate!)-Date.parse(b.startDate!));
 const availableEvents=[...events,...extraEvents.filter(e=>!events.some(row=>row.id===e.id))];
 const feature=selectHomeFeature(config,availableEvents,updates,today,recentContent);
 const updatesLoading=updatesBusy||(!updatesLoaded&&!updates.length&&!updatesError);
 const manualCover=(config.mode==='custom'&&feature.kind==='custom')||(config.mode==='event'&&feature.kind==='event'&&feature.event.id===config.id)||(config.mode==='news'&&feature.kind==='news'&&feature.update.id===config.id);
 const coverLoading=settingsStatus==='loading'||(!manualCover&&recentLoading)||(feature.kind==='default'&&(eventsLoading||updatesLoading||resolvedExtraIds!==extraIds))||(config.mode==='event'&&!manualCover&&resolvedExtraIds!==extraIds)||(config.mode==='news'&&!manualCover&&updatesLoading)||(feature.kind==='feed'&&((feature.item.kind==='event'&&eventsLoading)||(feature.item.kind==='news'&&updatesLoading)));
 const featured=feature.kind==='event'?feature.event:undefined;
 const featuredFixtures=featured?.category==='all_stars'?(overview?.fixtures??[]).filter(f=>f.eventId===featured.id).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)):[];
 const selectedTeam=teams?.find(t=>t.id===favorite.selected);
 const sortedUpdates=[...updates].sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime());
 return <div className="cs-mag-home">
 {!!sortedUpdates.length&&<aside aria-label="חדשות קארדסקול" className="cs-ticker py-3 text-white"><div className="container flex gap-4 items-center"><Newspaper className="shrink-0" size={20}/><strong className="shrink-0">חדשות קארדסקול</strong><div className="cs-ticker-scroll flex gap-6 overflow-x-auto whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" tabIndex={0} role="group" aria-label="כותרות חדשות">{sortedUpdates.slice(0,6).map(u=><Link className="hover:text-gold" key={u.id} to={'/news#update-'+u.id}>{u.title} ←</Link>)}</div></div></aside>}
 <div className="container cs-mag-cover">{coverLoading?<LoadingSkeleton label="טוען כתבת שער..." variant="hero"/>:<MagazineHero feature={feature}>
 {!!featuredFixtures.length&&<div className={`mt-4 grid gap-4 ${featuredFixtures.length>1?"lg:grid-cols-2":""}`} aria-label="הנבחרות המתמודדות">{featuredFixtures.map(fixture=><div key={`${fixture.eventId}-${fixture.date}-${fixture.firstTeam.id}-${fixture.secondTeam.id}`} className="min-w-0 flex flex-wrap items-center gap-3 sm:gap-5 max-[681px]:justify-center">{[fixture.firstTeam,fixture.secondTeam].map((team,i)=><div key={team.id} className="flex items-center gap-2">{i===1&&<span className="font-black text-blue-700 text-xl me-2">VS</span>}{team.logo&&<img className="h-12 w-12 object-contain" src={team.logo} alt="" />}{!team.logo&&<span className="hidden max-[681px]:inline-flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 font-bold" aria-hidden="true">{team.name.slice(0,2)}</span>}<strong className="max-[681px]:sr-only">{team.name}</strong></div>)}</div>)}</div>}
 {featured?.startDate&&<p className="mt-2 text-blue-700 font-bold"><Calendar size={17} className="inline ms-1"/> {new Date(featured.startDate).toLocaleDateString('he-IL')}</p>}

 </MagazineHero>}</div>
 <ActivePublicTournaments/>
 {selectedTeam&&<MyFavoriteTeam key={selectedTeam.id} team={{...selectedTeam,fanCount:favorite.counts[selectedTeam.id]??selectedTeam.fanCount}} overview={overview} live={live} updates={updates} overviewLoading={standingsLoading} overviewError={standingsError} updatesLoading={updatesLoading} updatesError={updatesError||''}/>}
 <MagazineStories recentContent={recentContent} items={config.items} feature={feature} loading={recentLoading||coverLoading} error={recentError}/>
 <LeagueSections kidsBannerUrl={config.kidsBannerUrl} allStarsBannerUrl={config.allStarsBannerUrl} leaders={leaders} topMovers={topMovers} standings={overview?.standings??[]} events={future} error={error} leadersLoading={leadersLoading} eventsLoading={eventsLoading} standingsLoading={standingsLoading} leadersError={leadersError} eventsError={eventsError} standingsError={standingsError}/>
 <AllStarsTeamsSection teams={teams} loadError={error} favorite={favorite}/>
 <section className="bg-navy-700 text-white py-9"><div className="container flex items-center justify-between flex-wrap gap-4"><div><h2 className="text-2xl font-extrabold">מצטרפים לחוג הפוקימון</h2><p>לימוד, משחק וחברים קרוב לבית</p></div><Button asChild variant="cta"><a data-analytics-cta="trial_home" href={TRIAL_REGISTRATION_URL} target="_blank" rel="noopener noreferrer">להרשמה לחוג</a></Button></div></section>
 </div>;
}
