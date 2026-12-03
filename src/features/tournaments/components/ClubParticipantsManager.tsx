import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Search, UserMinus, UserPlus, Undo2 } from 'lucide-react';
import api from '../../../services/api';
import { requestError } from '../../../utils/requestError';
import { useConfirm } from '../../../components/ui/ConfirmProvider';
import { useToast } from '../../../components/ui/ToastProvider';
import Button from '../../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/Card';
import Modal from '../../../components/ui/Modal';
import TicketScanner from './TicketScanner';

export interface ClubRegistrant {
  key: string;
  source: 'user' | 'player';
  registrationId: string;
  playerId: string | null;
  name: string;
  city: string;
  registeredAt: string;
  needsPlayerLink: boolean;
  checkedInAt?: string | null;
}
export interface AvailableClubPlayer {
  id: string;
  name: string;
  city: string;
}
export interface RemovedClubParticipant {
  id:string;name:string;city:string;removedAt:string;
}
export interface ClubParticipantsResponse {
  removed?:RemovedClubParticipant[];
  registered: ClubRegistrant[];
  available: AvailableClubPlayer[];
  canAdd: boolean;
  requireCheckIn?: boolean;
}

export default function ClubParticipantsManager({
  tournamentId,
  onChanged,
  startAction,
}: {
  tournamentId: string;
  onChanged?: () => void;
  startAction?: ReactNode;
}) {
  const { showConfirm } = useConfirm();
  const { showToast } = useToast();
  const [data, setData] = useState<ClubParticipantsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showScanner,setShowScanner]=useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [search, setSearch] = useState('');
  const [rosterSearch,setRosterSearch]=useState('');
  const [pending, setPending] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const response = await api.get<ClubParticipantsResponse>(
      `/api/tournaments/${tournamentId}/club-participants`,
    );
    setData(response.data);
  }, [tournamentId]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setData(null);
    api.get<ClubParticipantsResponse>(
      `/api/tournaments/${tournamentId}/club-participants`,
    ).then(({ data: result }) => {
      if (active) setData(result);
    }).catch(caught => {
      if (active) setError(requestError(caught));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [tournamentId]);

  const available = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('he-IL');
    return (data?.available || []).filter(player =>
      !query || `${player.name} ${player.city}`.toLocaleLowerCase('he-IL').includes(query),
    );
  }, [data?.available, search]);

  const add = async (player: AvailableClubPlayer) => {
    setPending(player.id);
    setError('');
    try {
      await api.post(`/api/tournaments/${tournamentId}/club-participants`, {
        playerId: player.id,
      });
      await reload();
      showToast(`${player.name} נוסף לטורניר`, 'success');
      onChanged?.();
    } catch (caught) {
      setError(requestError(caught));
    } finally {
      setPending(null);
    }
  };

  const remove = async (person: ClubRegistrant) => {
    if (!(await showConfirm({
      title: 'הסרת משתתף',
      message: `להסיר את ${person.name} מהטורניר?`,
      confirmText: 'הסר משתתף',
      variant: 'destructive',
    }))) return;
    setPending(person.key);
    setError('');
    try {
      await api.delete(
        `/api/tournaments/${tournamentId}/club-participants/${person.source}/${person.registrationId}`,
      );
      await reload();
      showToast(`${person.name} הוסר מהטורניר`, 'success');
      onChanged?.();
    } catch (caught) {
      setError(requestError(caught));
    } finally {
      setPending(null);
    }
  };

  const restore=async(person:RemovedClubParticipant)=>{
    if(!(await showConfirm({title:'שחזור משתתף',message:'לשחזר את '+person.name+' לטורניר? ההגעה לא תסומן אוטומטית.',confirmText:'שחזר'})))return;
    setPending(person.id);setError('');
    try{
      await api.post(`/api/tournaments/${tournamentId}/club-participants/removed/${person.id}/restore`);
      await reload();onChanged?.();showToast(person.name+' שוחזר לטורניר','success');
    }catch(e){setError(requestError(e));}finally{setPending(null);}
  };
  const checkIn=async(person:ClubRegistrant,arrived:boolean)=>{
    setPending(person.key);setError('');
    try{await api.put(`/api/tournaments/${tournamentId}/club-participants/${person.source}/${person.registrationId}/check-in`,{arrived});await reload();onChanged?.();}catch(e){setError(requestError(e));}finally{setPending(null);}
  };
  const scanTicket=async(token:string)=>{
    setShowScanner(false);setPending('ticket');setError('');
    try{
      const {data:result}=await api.post<{name:string;alreadyArrived:boolean}>(`/api/tournaments/${tournamentId}/club-participants/ticket-check-in`,{token});
      await reload();onChanged?.();showToast(result.name+(result.alreadyArrived?' כבר סומן שהגיע':' סומן שהגיע'),'success');
    }catch(e){setError(requestError(e));}finally{setPending(null);}
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {startAction}
        {data?.requireCheckIn&&data.canAdd&&<Button variant="outline" disabled={pending!==null} onClick={()=>setShowScanner(true)}>סרוק QR להגעה</Button>}
        {data?.canAdd && (
          <Button onClick={() => { setSearch(''); setShowPicker(true); }}>
            <UserPlus size={16} className="ml-1" /> הוסף משתתף
          </Button>
        )}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>רשימת משתתפים ({data?.registered.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {data?.requireCheckIn&&<div className="space-y-2 mb-3"><p>הגיעו: {data.registered.filter(r=>r.checkedInAt).length} מתוך {data.registered.length} · רק מי שהגיע ייכלל בהגרלה</p><input className="border rounded-md p-2 w-full bg-background" aria-label="חפש ברשימת נרשמים" placeholder="חפש ילד לפי שם או עיר" value={rosterSearch} onChange={e=>setRosterSearch(e.target.value)}/></div>}
          {loading && <p role="status">טוען משתתפים…</p>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {!loading && data && (!data.registered.length
            ? <p className="text-muted-foreground">אין משתתפים רשומים עדיין</p>
            : <div className="space-y-2">
                {data.registered.filter(person=>!data.requireCheckIn||!rosterSearch||person.name.includes(rosterSearch)||person.city.includes(rosterSearch)).map((person, index) => (
                  <div key={person.key} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-md border border-border">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-muted-foreground">#{index + 1}</span>
                      <span className="font-medium">{person.name}</span>
                      {person.city && <span className="text-sm text-muted-foreground">· {person.city}</span>}
                      <span className="text-sm text-muted-foreground">
                        · נרשם: {new Date(person.registeredAt).toLocaleDateString('he-IL')}
                      </span>
                      {person.needsPlayerLink &&
                        <span className="text-sm text-amber-700">· נדרש שיוך לפרופיל שחקן לפני הגרלת סבבים</span>}
                    </div>
                    {data.requireCheckIn&&<label className="flex items-center gap-2"><input type="checkbox" checked={!!person.checkedInAt} disabled={!data.canAdd||pending!==null} onChange={e=>void checkIn(person,e.target.checked)}/>הגיע</label>}
                    {data.canAdd && (
                      <Button contextual variant="destructive" size="sm"
                        disabled={pending !== null}
                        onClick={() => void remove(person)}>
                        <UserMinus size={16} className="ml-1" />
                        {pending === person.key ? 'מסיר…' : 'הסר'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>)}
        </CardContent>
      </Card>
      {!!data?.removed?.length&&<Card>
        <CardContent className="pt-4">
          <details className="space-y-3">
            <summary className="cursor-pointer font-semibold">משתתפים שהוסרו ({data.removed.length})</summary>
            <div className="space-y-2">{data.removed.map(person=><div key={person.id} className="border rounded-md p-3 flex flex-wrap items-center justify-between gap-3">
              <div><p className="font-medium">{person.name}{person.city?' · '+person.city:''}</p><p className="text-sm text-muted-foreground">הוסר ידנית · {new Date(person.removedAt).toLocaleString('he-IL',{timeZone:'Asia/Jerusalem'})}</p></div>
              {data.canAdd&&<Button variant="outline" size="sm" disabled={pending!==null} onClick={()=>void restore(person)}><Undo2 size={16} className="ml-1"/>{pending===person.id?'משחזר…':'שחזר'}</Button>}
            </div>)}</div>
          </details>
        </CardContent>
      </Card>}
      {showScanner&&<TicketScanner onClose={()=>setShowScanner(false)} onScan={token=>void scanTicket(token)}/>}
      {showPicker && data?.canAdd && (
        <Modal title="הוסף שחקן לטורניר חוגים" onClose={() => setShowPicker(false)}
          panelClassName="max-w-2xl">
          <div className="space-y-4">
            <label className="block relative">
              <span className="sr-only">חיפוש שחקן</span>
              <Search className="absolute right-3 top-3 text-muted-foreground" size={19}/>
              <input className="w-full border rounded-md bg-background py-2 pr-10 pl-3"
                placeholder="חפש שחקן לפי שם או עיר"
                value={search} onChange={event => setSearch(event.target.value)}/>
            </label>
            <div className="max-h-[50vh] overflow-y-auto space-y-2">
              {available.length === 0
                ? <p className="text-muted-foreground py-4">
                    {search ? 'לא נמצאו שחקנים התואמים לחיפוש' : 'אין שחקנים זמינים להוספה'}
                  </p>
                : available.map(player => (
                  <div key={player.id} className="flex flex-wrap items-center justify-between gap-3 p-3 border rounded-md">
                    <span>{player.name}{player.city ? ` · ${player.city}` : ''}</span>
                    <Button disabled={pending !== null} size="sm"
                      onClick={() => void add(player)}>
                      {pending === player.id ? 'מוסיף…' : 'הוסף'}
                    </Button>
                  </div>
                ))}
            </div>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setShowPicker(false)}>סגור</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
