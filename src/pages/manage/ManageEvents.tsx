import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button';
import { eventsService } from '../../services/events';
import type { EventSummary } from '../../types/event';
import { requestError } from '../../utils/requestError';
export default function ManageEvents({contentOnly=false}:{contentOnly?:boolean}={}){
 const [list,setList]=useState<EventSummary[]>([]),[error,setError]=useState('');
 useEffect(()=>{eventsService.manage().then(setList).catch(e=>setError(requestError(e)))},[]);
 return <div className="space-y-4"><header className="flex justify-between gap-3 flex-wrap"><h2 className="text-2xl font-bold">ניהול אירועים</h2>{!contentOnly&&<Button asChild><Link to="/manage/events/new">אירוע חדש</Link></Button>}</header>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 {list.map(ev=><article key={ev.id} className="flex justify-between items-center border rounded-lg p-4 gap-3"><div><strong>{ev.title}</strong><p className="text-sm text-muted-foreground">{ev.category==='club'?'חוגים':'אולסטארז'} · {ev.status==='published'?'מפורסם':'טיוטה'}</p></div><Button asChild variant="outline" size="sm"><Link to={'/manage/events/'+ev.id}>ניהול האירוע</Link></Button></article>)}
 {!list.length&&!error&&<p>אין אירועים.</p>}</div>;
}
