import {newsImage} from '../../home/utils/homeMedia';
import type {Update} from '../../../types/update';
import SafeHtml from '../../../components/content/SafeHtml';
import UpdateAction from './UpdateAction';
export default function PublicUpdateCard({update,full=false}:{update:Update;full?:boolean}){
 const image=newsImage(update);
 const photos=full?(update.mediaItems??[]).filter(item=>item.kind==='image'&&item.url&&item.url!==image):[];
 return <article id={'update-'+update.id} className={full?"cs-public-card cs-mag-news-article flex flex-col overflow-hidden min-w-0":"cs-public-card h-[380px] box-border p-5 border-t-4 border-t-gold flex flex-col gap-3 overflow-hidden min-w-0"}>
 {update.date&&<p className={full?"p-3 text-sm text-blue-500 font-bold":"shrink-0 text-sm text-blue-500 font-bold"}>{new Date(update.date).toLocaleDateString('he-IL')}</p>}
 {image&&<img src={image} alt="" loading="lazy" className={full?"w-full max-h-[560px] object-contain bg-muted":"shrink-0 w-full h-28 object-cover rounded-md"}/>}
 <h3 className={full?"cs-mag-news-heading":"shrink-0 font-extrabold text-xl line-clamp-2"}>{update.title}</h3>
 <div className={full?"px-4 py-3 break-words overflow-x-hidden":"flex-1 min-h-0 overflow-y-auto overflow-x-hidden break-words overscroll-contain"} tabIndex={0} role="region" aria-label={'תוכן העדכון: '+update.title}>
 {update.descriptionHtml!==undefined?<SafeHtml html={update.descriptionHtml} mobileHtml={update.mobileHtml} mobileEnabled={update.mobileEnabled}/>:<p className="whitespace-pre-wrap">{update.description??update.content}</p>}
 </div>
 {photos.length>0&&<div className="grid gap-3 p-4 sm:grid-cols-2">{photos.map(photo=><figure key={photo.id}><img className="w-full rounded-md" src={photo.url} alt={photo.caption||""} loading="lazy"/>{photo.caption&&<figcaption className="text-sm">{photo.caption}</figcaption>}</figure>)}</div>}
 <div className={full?"p-4 empty:hidden":"shrink-0 empty:hidden"}><UpdateAction update={update}/></div>
 </article>;
}
