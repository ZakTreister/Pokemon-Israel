import {Link} from 'react-router-dom';
import {ArrowUpLeft} from 'lucide-react';
type Props={title:string;image?:string;to:string;label:string;tone?:'blue'|'purple'|'gold'|'red';description?:string};
export default function MagazineStory({title,image,to,label,tone='blue',description}:Props){
 return <Link to={to} className={'cs-mag-story cs-mag-'+tone}>
  <div className="cs-mag-story-art">{image?<img src={image} alt="" loading="lazy"/>:<span aria-hidden="true" className="cs-mag-card-art"><i/><i/><i/></span>}<span className="cs-mag-tag">{label}</span></div>
  <div className="cs-mag-story-caption"><h3>{title}</h3><ArrowUpLeft size={21} className="shrink-0" aria-hidden="true"/></div>
  {description&&<p className="cs-mag-story-description">{description}</p>}
 </Link>;
}
