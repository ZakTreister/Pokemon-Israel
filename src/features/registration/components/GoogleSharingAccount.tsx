import {useEffect,useState} from 'react';
import {Copy} from 'lucide-react';
import api from '../../../services/api';
import Button from '../../../components/ui/Button';
import {Card} from '../../../components/ui/Card';
import {requestError} from '../../../utils/requestError';

type AccountInfo={savedEmail:string;configuredEmail:string};
const endpoint='/api/registration-integrations/google-account';
export default function GoogleSharingAccount(){
 const [info,setInfo]=useState<AccountInfo|null>(null);
 const [email,setEmail]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const load=async()=>{
   setBusy(true);setError('');setMessage('');
   try{const {data}=await api.get<AccountInfo>(endpoint);setInfo(data);setEmail(data.savedEmail||data.configuredEmail);}
   catch(e){setError(requestError(e));}
   finally{setBusy(false);}
 };
 useEffect(()=>{
   let active=true;
   api.get<AccountInfo>(endpoint).then(({data})=>{if(active){setInfo(data);setEmail(data.savedEmail||data.configuredEmail);}}).catch(e=>{if(active)setError(requestError(e));});
   return()=>{active=false;};
 },[]);
 const save=async()=>{
   if(busy||!info)return;
   setBusy(true);setError('');setMessage('');
   try{const {data}=await api.put<AccountInfo>(endpoint,{email:email.trim()});setInfo(data);setEmail(data.savedEmail||data.configuredEmail);setMessage('כתובת חשבון השירות נשמרה');}
   catch(e){setError(requestError(e));}
   finally{setBusy(false);}
 };
 const copy=async(value:string)=>{
   setError('');setMessage('');
   try{await navigator.clipboard.writeText(value);setMessage('הכתובת הועתקה');}
   catch{setError('לא ניתן להעתיק אוטומטית. ניתן לסמן את הכתובת ולהעתיק ידנית.');}
 };
 const mismatch=!!(info?.configuredEmail&&info.savedEmail&&info.configuredEmail.toLowerCase()!==info.savedEmail.toLowerCase());
 return <Card className="p-4 space-y-3">
   <h3 className="font-bold">חשבון שירות של Google – הרשאת קריאה לגיליונות</h3>
   <p className="text-sm text-muted-foreground">כתובת משותפת לכל האינטגרציות. ב-Google Sheets לחצו על שיתוף, הדביקו את הכתובת ובחרו בהרשאת צפייה (Viewer).</p>
   {error&&<p role="alert" className="text-destructive text-sm">{error}</p>}
   {message&&<p role="status" className="text-sm">{message}</p>}
   {!info?(error?<Button variant="outline" disabled={busy} onClick={()=>void load()}>נסה שוב</Button>:<p role="status" className="text-sm">טוען כתובת חשבון שירות…</p>):<>
     <label className="block space-y-1"><span>כתובת חשבון השירות לשמירה</span><input type="email" autoComplete="off" dir="ltr" value={email} onChange={e=>{setEmail(e.target.value);setMessage('');}} disabled={busy} className="w-full border rounded-md p-2 bg-background" placeholder="name@project.iam.gserviceaccount.com"/></label>
     <div className="flex flex-wrap gap-2">
       <Button disabled={busy||email.trim()===info.savedEmail} onClick={()=>void save()}>שמור כתובת</Button>
       {info.savedEmail&&<Button variant="outline" disabled={busy} onClick={()=>void copy(info.savedEmail)}><Copy size={16} className="ml-2"/>העתק כתובת שמורה</Button>}
     </div>
     {info.configuredEmail?<div className="space-y-2">
       <p className="text-sm font-medium">הכתובת המזוהה בהגדרות השרת</p>
       <input aria-label="חשבון השירות המזוהה בשרת" readOnly dir="ltr" value={info.configuredEmail} className="w-full border rounded-md p-2 bg-background"/>
       <Button variant="outline" onClick={()=>void copy(info.configuredEmail)}><Copy size={16} className="ml-2"/>העתק כתובת מהשרת</Button>
       {mismatch&&<p role="alert" className="text-sm text-destructive">הכתובת השמורה שונה מהכתובת המזוהה בשרת. לשיתוף הגיליון השתמשו בכתובת המזוהה בשרת.</p>}
     </div>:<p className="text-sm text-muted-foreground">לא זוהתה כתובת חשבון שירות בהגדרות השרת. ניתן לשמור כתובת ידנית, אך לא ניתן לאמת שהיא החשבון המשמש לחיבור.</p>}
     <p className="text-xs text-muted-foreground">שמירת הכתובת כאן מיועדת לשיתוף בלבד. היא אינה מגדירה מפתח גישה ואינה מעניקה הרשאות אוטומטית.</p>
   </>}
 </Card>;
}
