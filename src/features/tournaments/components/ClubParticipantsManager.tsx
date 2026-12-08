import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Search, UserMinus, UserPlus, Undo2 } from 'lucide-react';
import api from '../../../services/api';
import { requestError } from '../../../utils/requestError';
import { useConfirm } from '../../../components/ui/ConfirmProvider';
import { useToast } from '../../../components/ui/ToastProvider';
import Button from '../../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/Card';
import Modal from '../../../components/ui/Modal';
import {useNavigate} from 'react-router-dom';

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
  canLateCheckIn?: boolean;
  canLateAdd?: boolean;
  lateCurrentRound?: number | null;
  requireCheckIn?: boolean;
  isEventDay?: boolean;
}

export interface ClubAttendanceSummary {
  tournamentId: string;
  arrived: number;
  registered: number;
}

export default function ClubParticipantsManager({
  tournamentId,
  onChanged,
  onAttendanceChange,
  startAction,
}: {
  tournamentId: string;
  onChanged?: () => void;
  onAttendanceChange?: (summary: ClubAttendanceSummary) => void;
  startAction?: ReactNode;
}) {
  const { showConfirm } = useConfirm();
  const { showToast } = useToast();
  const [data, setData] = useState<ClubParticipantsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate=useNavigate();
  const [showPicker, setShowPicker] = useState(false);
  const [search, setSearch] = useState('');
  const [rosterSearch,setRosterSearch]=useState('');
  const [onlyAbsent, setOnlyAbsent] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [lateAddChoice,setLateAddChoice]=useState<{player:AvailableClubPlayer;round:number}|null>(null);
  const [lateChoice,setLateChoice]=useState<{person:ClubRegistrant;round:number}|null>(null);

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

  useEffect(() => {
    if (data) onAttendanceChange?.({ tournamentId, arrived: data.registered.filter(person => !!person.checkedInAt).length, registered: data.registered.length });
  }, [data, tournamentId, onAttendanceChange]);

  const visibleRegistrants = (data?.registered ?? []).filter(person =>
    (!onlyAbsent || !person.checkedInAt) &&
    (!rosterSearch || person.name.includes(rosterSearch) || person.city.includes(rosterSearch)),
  );

  const available = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('he-IL');
    return (data?.available || []).filter(player =>
      !query || `${player.name} ${player.city}`.toLocaleLowerCase('he-IL').includes(query),
    );
  }, [data?.available, search]);

  const add = async (player: AvailableClubPlayer,lateRound?:'current'|'next',expectedRoundNumber?:number) => {
    if(data?.canLateAdd&&data.lateCurrentRound&&!lateRound){setLateAddChoice({player,round:data.lateCurrentRound});return;}
    setLateAddChoice(null);
    setPending(player.id);
    setError('');
    try {
      const {data:result}=await api.post<{arrived:boolean;lateArrival?:boolean;placement?:'current'|'next'}>(`/api/tournaments/${tournamentId}/club-participants`, {
        playerId: player.id,lateRound,expectedRoundNumber,
      });
      await reload();
      showToast(player.name+(result.lateArrival?' צורף לסבב '+(result.placement==='current'?'הנוכחי':'הבא'):result.arrived?' נוסף לטורניר וסומן שהגיע':' נוסף לטורניר'), 'success');
      onChanged?.();
    } catch (caught) {
      setError(requestError(caught));
      try{await reload();}catch{/* preserve the original error */}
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
  const checkIn=async(person:ClubRegistrant,arrived:boolean,lateRound?:'current'|'next',expectedRoundNumber?:number)=>{
    if(arrived&&data?.canLateCheckIn&&data.lateCurrentRound&&!lateRound){setLateChoice({person,round:data.lateCurrentRound});return;}
    setLateChoice(null);setPending(person.key);setError('');
    try{const {data:result}=await api.put<{lateArrival?:boolean;placement?:'current'|'next'}>(`/api/tournaments/${tournamentId}/club-participants/${person.source}/${person.registrationId}/check-in`,{arrived,lateRound,expectedRoundNumber});await reload();onChanged?.();if(result.lateArrival)showToast(person.name+' סומן שהגיע וצורף לסבב '+(result.placement==='current'?'הנוכחי':'הבא'),'success');}catch(e){setError(requestError(e));try{await reload();}catch{/* retain original error */}}finally{setPending(null);}
  };
  return (
    <div className="space-y-4">
      {lateChoice&&<Modal title="קליטת מאחר" onClose={()=>setLateChoice(null)}><div className="space-y-3"><p>לאיזה סבב לצרף את {lateChoice.person.name}?</p><div className="flex flex-col gap-2"><Button onClick={()=>void checkIn(lateChoice.person,true,'current',lateChoice.round)}>הסבב הנוכחי ({lateChoice.round})</Button><Button variant="outline" onClick={()=>void checkIn(lateChoice.person,true,'next')}>הסבב הבא</Button><Button variant="ghost" onClick={()=>setLateChoice(null)}>ביטול</Button></div></div></Modal>}
      <div className="flex flex-wrap items-center gap-3">
        {startAction}
        {data?.isEventDay&&(data.canAdd||data.canLateCheckIn)&&<Button variant="outline" disabled={pending!==null} onClick={()=>navigate('/manage/check-in',{state:{openScanner:true}})}>סרוק QR להגעה</Button>}
        {(data?.canAdd||data?.canLateAdd) && (
          <Button disabled={pending!==null} onClick={() => { setSearch(''); setLateAddChoice(null); setShowPicker(true); }}>
            <UserPlus size={16} className="ml-1" /> הוסף משתתף
          </Button>
        )}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>רשימת משתתפים ({data?.registered.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {data&&<div className="space-y-2 mb-3"><p>הגיעו: {data.registered.filter(r=>r.checkedInAt).length} מתוך {data.registered.length}{data.requireCheckIn&&" · רק מי שהגיע ייכלל בהגרלה"}</p><div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center"><input className="border rounded-md p-2 w-full min-w-0 bg-background md:w-auto md:flex-1 md:min-w-[12rem]" aria-label="חפש ברשימת נרשמים" placeholder="חפש ילד לפי שם או עיר" value={rosterSearch} onChange={e=>setRosterSearch(e.target.value)}/><Button type="button" variant={onlyAbsent?'default':'outline'} size="sm" className="w-full md:w-auto" aria-pressed={onlyAbsent} onClick={()=>setOnlyAbsent(value=>!value)}>{onlyAbsent?'הצג את כולם':'הצג רק מי שלא הגיע'} ({onlyAbsent?data.registered.length:data.registered.filter(person=>!person.checkedInAt).length})</Button></div></div>}
          {loading && <p role="status">טוען משתתפים…</p>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {!loading && data && (!data.registered.length
            ? <p className="text-muted-foreground">אין משתתפים רשומים עדיין</p>
            : !visibleRegistrants.length
              ? <p className="text-muted-foreground">{onlyAbsent&&!rosterSearch?'כל המשתתפים הגיעו':'לא נמצאו משתתפים התואמים לסינון'}</p>
              : <div className="space-y-2">
                {visibleRegistrants.map((person, index) => (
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
                    <label className="flex items-center gap-2"><input type="checkbox" aria-label={`הגיע: ${person.name}`} checked={!!person.checkedInAt} disabled={pending!==null||(!data.isEventDay&&!person.checkedInAt)||(!data.canAdd&&(!data.canLateCheckIn||!!person.checkedInAt||person.needsPlayerLink))} onChange={e=>void checkIn(person,e.target.checked)}/>הגיע</label>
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

      {showPicker && (data?.canAdd||data?.canLateAdd) && (
        <Modal title="הוסף שחקן לטורניר חוגים" onClose={() => {setShowPicker(false);setLateAddChoice(null);}}
          panelClassName="max-w-2xl">
          <div className="space-y-4">
            {error&&<p role="alert" className="text-destructive">{error}</p>}
            {lateAddChoice?<div className="space-y-3"><p>לאיזה סבב לצרף את {lateAddChoice.player.name}?</p><div className="flex flex-col gap-2"><Button disabled={pending!==null} onClick={()=>void add(lateAddChoice.player,'current',lateAddChoice.round)}>הסבב הנוכחי ({lateAddChoice.round})</Button><Button variant="outline" disabled={pending!==null} onClick={()=>void add(lateAddChoice.player,'next')}>הסבב הבא</Button><Button variant="ghost" onClick={()=>setLateAddChoice(null)}>חזרה לבחירת שחקן</Button></div></div>:<>
            {(data.isEventDay||data.canLateAdd)&&<p className="text-sm text-muted-foreground">הוספה ידנית מסמנת הגעה אוטומטית.</p>}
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
            </>}
          </div>
        </Modal>
      )}
    </div>
  );
}
