import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import api from '../../services/api';
import {useConfirm} from '../../components/ui/ConfirmProvider';
import Button from '../../components/ui/Button';
import {requestError} from '../../utils/requestError';
import GoogleSharingAccount from '../../features/registration/components/GoogleSharingAccount';
import type {Integration} from './ManageRegistrationIntegrations';

const base='/manage/integrations';
export default function ManageRegistrationIntegrationsList(){
 const {showConfirm}=useConfirm();
 const [busy,setBusy]=useState(false);
 const [items,setItems]=useState<Integration[]|null>(null),[error,setError]=useState('');
 useEffect(()=>{
   let active=true;
   api.get<Integration[]>('/api/registration-integrations').then(({data})=>{if(active)setItems(data);}).catch(e=>{if(active)setError(requestError(e));});
   return()=>{active=false;};
 },[]);
 const remove=async(item:Integration)=>{
   if(busy||!item._id||!await showConfirm({title:'מחיקת אינטגרציה',message:'למחוק את '+item.name+'? הסנכרון והשליחה יופסקו. משתתפים שכבר נרשמו וכרטיסים שכבר נשלחו יישארו תקפים.',confirmText:'מחק',variant:'destructive'}))return;
   setBusy(true);setError('');
   try{await api.delete('/api/registration-integrations/'+item._id);setItems(old=>old?.filter(row=>row._id!==item._id)||[]);}
   catch(e){setError(requestError(e));}finally{setBusy(false);}
 };
 return <section className="space-y-4" dir="rtl">
 <header className="flex flex-wrap items-center justify-between gap-3">
 <h2 className="text-2xl font-bold">אינטגרציות רישום</h2>
 <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to={base+'/email-template'}>תבנית מייל כללית</Link></Button><Button asChild><Link to={base+'/new'}>הוסף אינטגרציה</Link></Button></div>
 </header>
 <GoogleSharingAccount/>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {items===null&&!error&&<p role="status">טוען אינטגרציות…</p>}
 {items?.length===0&&<p className="text-muted-foreground">טרם נוצרו אינטגרציות.</p>}
 {!!items?.length&&<div className="overflow-x-auto"><table className="w-full text-sm">
 <thead><tr className="border-b">{['שם האינטגרציה','סנכרון יומי (שעון ישראל)','סנכרון אחרון','פעולות'].map(label=><th key={label} scope="col" className="p-3 text-start whitespace-nowrap">{label}</th>)}</tr></thead>
 <tbody>{items.map(item=><tr key={item._id} className="border-b">
 <td className="p-3 text-start font-semibold text-foreground">{item.name||'אינטגרציה ללא שם'}</td>
 <td className="p-3 whitespace-nowrap">{item.draft?'טיוטה':item.enabled?'פעיל · '+(item.syncTime??'03:00'):'מושבת'}</td>
 <td className="p-3 whitespace-nowrap">{item.lastRunAt?new Date(item.lastRunAt).toLocaleString('he-IL',{timeZone:'Asia/Jerusalem'}):'טרם בוצע'}</td>
 <td className="p-3"><div className="flex flex-wrap gap-2"><Button asChild variant="outline" size="sm"><Link to={base+'/'+item._id}>ערוך</Link></Button><Button variant="destructive" size="sm" disabled={busy} onClick={()=>void remove(item)}>מחק</Button></div></td>
 </tr>)}</tbody>
 </table></div>}
 </section>;
}
