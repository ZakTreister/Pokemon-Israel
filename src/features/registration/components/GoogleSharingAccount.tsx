import {useEffect,useState} from 'react';
import {Copy} from 'lucide-react';
import api from '../../../services/api';
import Button from '../../../components/ui/Button';
import {Card} from '../../../components/ui/Card';
import {requestError} from '../../../utils/requestError';

type AccountInfo={configuredEmail:string};
const endpoint='/api/registration-integrations/google-account';
export default function GoogleSharingAccount(){
 const [info,setInfo]=useState<AccountInfo|null>(null);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
   let active=true;
   api.get<AccountInfo>(endpoint).then(({data})=>{if(active)setInfo(data);}).catch(e=>{if(active)setError(requestError(e));});
   return()=>{active=false;};
 },[retry]);
 const copy=async()=>{
   if(!info?.configuredEmail)return;
   setError('');setMessage('');
   try{await navigator.clipboard.writeText(info.configuredEmail);setMessage('הכתובת הועתקה');}
   catch{setError('לא ניתן להעתיק אוטומטית. ניתן לסמן את הכתובת ולהעתיק ידנית.');}
 };
 return <Card className="p-4 space-y-3">
   <h3 className="font-bold">חשבון שירות Google Sheets</h3>
   <p className="text-sm text-muted-foreground">החשבון משותף לכל האינטגרציות. בשיתוף גיליון Google Sheets, הדביקו את הכתובת ובחרו בהרשאת עריכה (Editor). הרשאת העריכה נדרשת ליצירה ולעדכון של עמודת מזהי ההרשמה של CardSchool.</p>
   {error&&<p role="alert" className="text-destructive text-sm">{error}</p>}
   {message&&<p role="status" className="text-sm">{message}</p>}
   {!info?(error?<Button variant="outline" onClick={()=>{setError('');setRetry(v=>v+1);}}>נסה שוב</Button>:<p role="status" className="text-sm">טוען כתובת חשבון שירות…</p>):info.configuredEmail?
     <div className="flex flex-wrap items-center gap-2">
       <input aria-label="כתובת חשבון השירות של Google" readOnly dir="ltr" value={info.configuredEmail} className="min-w-0 flex-1 border rounded-md p-2 bg-background" onFocus={e=>e.target.select()}/>
       <Button variant="outline" onClick={()=>void copy()}><Copy size={16} className="ml-2"/>העתק כתובת</Button>
     </div>:<p className="text-sm text-muted-foreground">לא זוהתה כתובת חשבון שירות בהגדרות השרת.</p>}
 </Card>;
}
