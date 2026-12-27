import type {CSSProperties,ReactNode} from 'react';
import {Link} from 'react-router-dom';
import {ArrowUpLeft} from 'lucide-react';
import {ComicBurst} from '../../../components/ui/MagazineDecoration';
import type {HomeFeature} from '../../../../shared/homepage';
import {eventImage,newsImage,newsHref,feedHref} from '../utils/homeMedia';
function heroContent(feature:HomeFeature){
 const c=feature.config;
 if(feature.kind==='event')return {title:c.title||feature.event.title,description:c.description||feature.event.description,image:c.imageUrl||eventImage(feature.event),label:'האירוע המרכזי',cta:c.ctaText||'למשחקים ולעדכונים',url:c.ctaUrl||'/events/'+feature.event.id};
 if(feature.kind==='news')return {title:c.title||feature.update.title,description:c.description||feature.update.description||feature.update.content,image:c.imageUrl||newsImage(feature.update),label:'כתבת השער',cta:c.ctaText||'לכתבה ולתמונות',url:c.ctaUrl||newsHref(feature.update)};
 if(feature.kind==='feed')return {title:feature.item.title,description:'',image:feature.item.image,label:feature.item.category,cta:feature.item.kind==='event'?'לפרטי האירוע':feature.item.kind==='news'?'לכתבה ולתמונות':'לתוכן המלא',url:feedHref(feature.item)};
 if(feature.kind==='custom')return {title:c.title,description:c.description,image:c.imageUrl,label:'בקהילה שלנו',cta:c.ctaText,url:c.ctaUrl};
 return {title:'המשחק שלך. הקהילה שלנו.',description:'מגלים את הליגה הישראלית לילדים ואת ליגת האולסטארז במקום אחד.',image:'',label:'CardSchool IL',cta:'לכל האירועים',url:'/tournaments'};
}
export default function MagazineHero({feature,children,preview=false,small=false}:{feature:HomeFeature;children?:ReactNode;preview?:boolean;small?:boolean}){
 const content=heroContent(feature),c=feature.config;
 const style={'--cs-focus':c.focusX+'% '+c.focusY+'%','--cs-focus-mobile':c.mobileFocusX+'% '+c.mobileFocusY+'%'} as CSSProperties;
 const action=<span className="cs-mag-action-inner">{content.cta}<ArrowUpLeft aria-hidden="true" size={21}/></span>;
 const Heading=preview?'h3':'h1';
 return <section aria-label={preview?'תצוגה מקדימה של כתבת השער':'כתבת השער'} className={'cs-mag-hero'+(small?' cs-mag-hero-small':'')} style={style}>
  <div className="cs-mag-hero-art"><div className="cs-mag-card-art cs-mag-hero-fallback" aria-hidden="true"><i/><i/><i/></div>{content.image&&<img key={content.image} src={content.image} alt="" fetchPriority={preview?'auto':'high'} onError={event=>{event.currentTarget.style.display='none';}}/>}</div>
  <div className="cs-mag-hero-copy"><ComicBurst className="cs-mag-burst"/><span className="cs-mag-tag">{content.label}</span><Heading>{content.title}</Heading>{content.description&&<p className="cs-mag-hero-description">{content.description}</p>}{children}
  {preview?<span className="cs-mag-action">{action}</span>:content.url.startsWith('/')?<Link className="cs-mag-action" to={content.url}>{action}</Link>:<a className="cs-mag-action" href={content.url} target="_blank" rel="noopener noreferrer">{action}</a>}
  </div>
 </section>;
}
