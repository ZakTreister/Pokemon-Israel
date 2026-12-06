import {Copy} from 'lucide-react';
import Button from '../../../components/ui/Button';
import {useToast} from '../../../components/ui/ToastProvider';

export default function CopyPublicTournamentLink({id,size='sm'}:{id:string;size?:'sm'|'default'}){
 const {showToast}=useToast();
 const copy=async()=>{
   const url=new URL('/tournaments/'+encodeURIComponent(id),window.location.origin).href;
   try{
     await navigator.clipboard.writeText(url);
     showToast('הקישור הציבורי הועתק','success');
   }catch{
     window.prompt('העתיקו את הקישור הציבורי לטורניר',url);
   }
 };
 return <Button type="button" size={size} variant="outline" onClick={()=>void copy()}><Copy size={16} aria-hidden="true" className="ml-1"/>העתק קישור ציבורי</Button>;
}
