import LoadingSkeleton from '../../../components/ui/LoadingSkeleton';
import {Link} from 'react-router-dom';
import type {HomeReference,HomeFeature} from '../../../../shared/homepage';
import type {EventSummary} from '../../../types/event';
import type {Update} from '../../../types/update';
import {eventImage,newsImage,newsHref} from '../utils/homeMedia';
import MagazineStory,{type MagazineStoryProps} from './MagazineStory';
type MagazineStoryData=MagazineStoryProps&{key:string};
export default function MagazineStories({events,updates,items,feature,loading,error}:{events:EventSummary[];updates:Update[];items:HomeReference[];feature:HomeFeature;loading:boolean;error:string}){
 const excluded=feature.kind==='event'?'event:'+feature.event.id:feature.kind==='news'?'news:'+feature.update.id:'';
 const refs:HomeReference[]=[...items,...updates.map(u=>({kind:'news' as const,id:u.id})),...events.map(e=>({kind:'event' as const,id:e.id}))];
 const used=new Set([excluded]);
 const stories=refs.flatMap<MagazineStoryData>(ref=>{
  const key=ref.kind+':'+ref.id;if(used.has(key))return [];used.add(key);
  if(ref.kind==='news'){const u=updates.find(u=>u.id===ref.id);return u?[{key,title:u.title,image:newsImage(u),to:newsHref(u),label:'חדשות',tone:'blue' as const}]:[];}
  const e=events.find(e=>e.id===ref.id);return e?[{key,title:e.title,image:eventImage(e),to:'/events/'+e.id,label:e.category==='all_stars'?'אולסטארז':'אירועים',tone:e.category==='all_stars'?'purple' as const:'gold' as const}]:[];
 }).slice(0,7);
 if(!stories.length&&!loading&&!error)return null;
 return <section className="container cs-mag-section" aria-label="חדשות ואירועים">{stories.length>4&&<div className="cs-mag-briefs" aria-label="עוד סיפורים ואירועים">{stories.slice(4).map(({key,...story})=><MagazineStory key={key} {...story} compact/>)}</div>}<div className="cs-mag-section-head"><h2 className="cs-mag-ribbon">מה חדש בקהילה?</h2><Link to="/news" className="font-bold">לכל החדשות ←</Link></div>
 {loading&&!stories.length&&<LoadingSkeleton label="טוען עדכונים..." variant="story" count={4}/>}{error&&!stories.length&&<p role="alert">{error}</p>}
 <div className="cs-mag-stories">{stories.slice(0,4).map(({key,...story},i)=><MagazineStory key={key} {...story} tone={story.tone==='blue'?(['red','blue','gold','purple'] as const)[i]:story.tone}/>)}</div></section>;
}
