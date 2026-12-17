import {Link} from 'react-router-dom';
import {ArrowUpLeft} from 'lucide-react';
export type MagazineStoryProps={title:string;image?:string;to:string;label:string;tone?:'blue'|'purple'|'gold'|'red';description?:string;compact?:boolean;actionLabel?:string};
export default function MagazineStory({title,image,to,label,tone='blue',description,compact=false,actionLabel}:MagazineStoryProps){
 return <article className="cs-mag-story-wrap"><Link to={to} className={'cs-mag-story cs-mag-'+tone+(compact?' cs-mag-story-compact':'')}>
  <div className="cs-mag-story-art">{image?<img src={image} alt="" loading="lazy"/>:<span aria-hidden="true" className="cs-mag-card-art"><i/><i/><i/></span>}<span className="cs-mag-tag">{label}</span></div>
  <div className="cs-mag-story-caption"><h3 title={title}>{title}</h3><ArrowUpLeft size={21} className="shrink-0" aria-hidden="true"/></div>
  {description&&<p className="cs-mag-story-description">{description}</p>}
  {actionLabel&&<span className="cs-mag-story-action">{actionLabel}</span>}
 </Link></article>;
}
