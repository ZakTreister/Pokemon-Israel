import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import api from '../../services/api';
import Button from '../../components/ui/Button';
import {requestError} from '../../utils/requestError';
import type {Integration} from './ManageRegistrationIntegrations';

const base='/manage/integrations';
export default function ManageRegistrationIntegrationsList(){
 const [items,setItems]=useState<Integration[]|null>(null),[error,setError]=useState('');
 useEffect(()=>{
   let active=true;
   api.get<Integration[]>('/api/registration-integrations').then(({data})=>{if(active)setItems(data);}).catch(e=>{if(active)setError(requestError(e));});
   return()=>{active=false;};
 },[]);
 return <section className="space-y-4" dir="rtl">
 <header className="flex flex-wrap items-center justify-between gap-3">
 <h2 className="text-2xl font-bold">אינטגרציות רישום</h2>
 <Button asChild><Link to={base+'/new'}>הוסף אינטגרציה</Link></Button>
 </header>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {items===null&&!error&&<p role="status">טוען אינטגרציות…</p>}
 {items?.length===0&&<p className="text-muted-foreground">טרם נוצרו אינטגרציות.</p>}
 {!!items?.length&&<div className="overflow-x-auto"><table className="w-full text-sm">
 <thead><tr className="border-b">{['שם האינטגרציה','לשונית מקור','מיפויים','סנכרון לילי','סנכרון אחרון','פעולות'].map(label=><th key={label} scope="col" className="p-3 text-start whitespace-nowrap">{label}</th>)}</tr></thead>
 <tbody>{items.map(item=><tr key={item._id} className="border-b">
 <th scope="row" className="p-3 text-start font-medium">{item.name}</th>
 <td className="p-3">{item.tab||'—'}</td>
 <td className="p-3">{item.mappings.length}</td>
 <td className="p-3 whitespace-nowrap">{item.draft?'טיוטה':item.enabled?'פעיל':'מושבת'}</td>
 <td className="p-3 whitespace-nowrap">{item.lastRunAt?new Date(item.lastRunAt).toLocaleString('he-IL',{timeZone:'Asia/Jerusalem'}):'טרם בוצע'}</td>
 <td className="p-3"><Button asChild variant="outline" size="sm"><Link to={base+'/'+item._id}>ערוך</Link></Button></td>
 </tr>)}</tbody>
 </table></div>}
 </section>;
}
