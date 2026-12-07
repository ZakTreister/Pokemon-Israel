import {useState} from 'react';
import api from '../../../services/api';
import {requestError} from '../../../utils/requestError';
import Button from '../../../components/ui/Button';

type Candidate={id:string;name:string;city:string;active?:boolean};
type Props={
 integrationId:string;sourceName:string;candidates:Candidate[];disabled:boolean;
 assignedId?:string;assignedName?:string;hasIssuedTicket?:boolean;
 onChoose:(choice:string,rotateTicket?:boolean)=>Promise<void>;
};

// Restore the original inline candidate buttons; search is optional, not a separate form.
export default function RegistrationCorrection({integrationId,sourceName,candidates,disabled,assignedId,assignedName,hasIssuedTicket,onChoose}:Props){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(sourceName),[results,setResults]=useState<Candidate[]>([]);
 const [searching,setSearching]=useState(false),[searched,setSearched]=useState(false),[error,setError]=useState(''),[rotateTicket,setRotateTicket]=useState(false);
 const search=async()=>{
  if(searching||query.trim().length<2)return;
  setSearching(true);setError('');setSearched(false);
  try{const {data}=await api.get<Candidate[]>('/api/registration-integrations/'+integrationId+'/player-search',{params:{q:query}});setResults(data);setSearched(true);}
  catch(e){setResults([]);setError(requestError(e));}finally{setSearching(false);}
 };
 const listed=new Map(candidates.map(c=>[c.id,c]));
 if(assignedId&&!listed.has(assignedId))listed.set(assignedId,{id:assignedId,name:assignedName||sourceName,city:''});
 const choose=(choice:string)=>void onChoose(choice,rotateTicket);
 const candidateRow=(c:Candidate)=><div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
  <span className="min-w-0 break-words text-sm">{c.name}{c.city?' · '+c.city:''}{c.id===assignedId?' (משויך כרגע)':''}{c.active===false?' · לא פעיל':''}</span>
  <Button size="sm" variant="outline" disabled={disabled||c.active===false} onClick={()=>choose(c.id)}>בחר שחקן</Button>
 </div>;
 return <div className="space-y-2">
  {[...listed.values()].map(candidateRow)}
  <div className="flex flex-wrap gap-2">
   <Button variant="outline" disabled={disabled} onClick={()=>choose('new')}>צור שחקן חדש</Button>
   <Button variant="outline" disabled={disabled} onClick={()=>setOpen(v=>!v)}>{open?'סגור חיפוש':'חפש שחקן אחר'}</Button>
  </div>
  {open&&<div className="space-y-2">
   <div className="flex flex-wrap gap-2"><input aria-label="חיפוש שחקן" className="min-w-0 flex-1 border rounded-md p-2 bg-background" value={query} onChange={e=>{setQuery(e.target.value);setResults([]);setSearched(false);}}/><Button disabled={disabled||searching||query.trim().length<2} onClick={()=>void search()}>חפש</Button></div>
   {error&&<p role="alert" className="text-destructive">{error}</p>}
   {results.filter(c=>!listed.has(c.id)).map(candidateRow)}
   {searched&&!results.length&&<p className="text-sm text-muted-foreground">לא נמצאו שחקנים.</p>}
  </div>}
  {hasIssuedTicket&&<details className="text-xs text-muted-foreground"><summary>אפשרות במקרה של כרטיס שנשלח לאדם הלא נכון</summary><label className="flex gap-2 items-start mt-2"><input type="checkbox" checked={rotateTicket} disabled={disabled} onChange={e=>setRotateTicket(e.target.checked)}/>בטל את הכרטיס הקודם. הכרטיס החדש יונפק רק בשליחה הבאה.</label></details>}
 </div>;
}
