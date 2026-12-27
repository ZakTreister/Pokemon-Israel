import LoadingSkeleton from '../../../components/ui/LoadingSkeleton';
import {Link} from 'react-router-dom';
import type {HomeReference,HomeFeature} from '../../../../shared/homepage';
import type {HomepageFeedItem} from '../../../types/homepageFeed';
import {feedHref} from '../utils/homeMedia';
import MagazineStory,{type MagazineStoryProps} from './MagazineStory';
const keyFor=(row:{kind:string;id:string})=>row.kind+':'+row.id;
const toStory=(row:HomepageFeedItem):MagazineStoryProps&{key:string}=>({
 key:keyFor(row),title:row.title,image:row.image,
 to:feedHref(row),
 label:row.category,tone:row.kind==='event'?(row.category.includes('אולסטארז')?'purple':'gold'):row.category==='אתגר השבוע'?'purple':'blue',
 date:row.date,dateKind:row.dateKind
});
export default function MagazineStories({recentContent,items,feature,loading,error}:{recentContent:HomepageFeedItem[];items:HomeReference[];feature:HomeFeature;loading:boolean;error:string}){
 const excluded=feature.kind==='event'?'event:'+feature.event.id:feature.kind==='news'?'news:'+feature.update.id:feature.kind==='feed'?keyFor(feature.item):'';
 const byKey=new Map(recentContent.map(row=>[keyFor(row),row]));
 const used=new Set([excluded]);
 const stories=[...items.map(ref=>byKey.get(keyFor(ref))),...recentContent].flatMap(row=>{
  if(!row||used.has(keyFor(row)))return [];
  used.add(keyFor(row));return [toStory(row)];
 }).slice(0,7);
 if(!stories.length&&!loading&&!error)return null;
 return <section className="container cs-mag-section" aria-label="מה חדש בקהילה?"><div className="cs-mag-section-head"><h2 className="cs-mag-ribbon">מה חדש בקהילה?</h2><Link to="/news" className="font-bold">לכל החדשות ←</Link></div>
 {loading&&!stories.length&&<LoadingSkeleton label="טוען עדכונים..." variant="story" count={4}/>}{error&&!stories.length&&<p role="alert">{error}</p>}
 <div className="cs-mag-stories">{stories.slice(0,4).map(({key,...story})=><MagazineStory key={key} {...story}/>)}</div>
 {stories.length>4&&<div className="cs-mag-briefs cs-mag-recent-briefs" aria-label="עוד תכנים חדשים">{stories.slice(4).map(({key,...story})=><MagazineStory key={key} {...story} compact/>)}</div>}</section>;
}
