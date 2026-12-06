import { useState, type FormEvent } from 'react';
import type { Tournament } from '../../../types/tournament';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import api from '../../../services/api';
import { requestError } from '../../../utils/requestError';
import { clubDateKey } from '../../../../shared/tournamentDomain';

export type EditableClubTournament = Pick<Tournament,
  'id' | 'title' | 'description' | 'date' | 'location' | 'image' | 'type' | 'doorsOpenTime' | 'gamesStartTime' | 'estimatedEndTime'>;

interface Props {
  tournament?: EditableClubTournament;
  eventId?: string;
  onClose: () => void;
  onSaved: () => void;
}

const localDateTime=(value:string)=>{
 const date=new Date(value);
 return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
};
export default function ClubTournamentEditDialog({ tournament, eventId, onClose, onSaved }: Props) {
  const club=tournament?.type==='quarterly'||tournament?.type==null;
  const originalDate=tournament?(club?clubDateKey(tournament.date):localDateTime(tournament.date)):'';
  const allowRecurring=!tournament&&!eventId;
  const [values, setValues] = useState({
    title: tournament?.title || '',
    description: tournament?.description || '',
    date: originalDate,
    location: tournament?.location || '',
    doorsOpenTime: tournament?.doorsOpenTime || '',
    gamesStartTime: tournament?.gamesStartTime || '',
    estimatedEndTime: tournament?.estimatedEndTime || '',
    image: tournament?.image || '',
  });
  const [recurring,setRecurring]=useState(false);
  const [lastDate,setLastDate]=useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const update = (key: keyof typeof values, value: string) => {
    setValues(current => ({ ...current, [key]: value }));
    setError('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!values.title.trim() || !values.description.trim() ||
        !values.location.trim() || !values.date) {
      setError('יש למלא שם, תיאור, מיקום ותאריך.');
      return;
    }
    if(allowRecurring&&recurring&&(!lastDate||lastDate<values.date)){setError('יש לבחור תאריך אחרון שאינו מוקדם מתאריך הטורניר.');return;}
    setSaving(true);
    setError('');
    try {
      const payload={
        title: values.title.trim(),
        description: values.description.trim(),
        location: values.location.trim(),
        ...(values.date!==originalDate?{date:club?values.date:new Date(values.date).toISOString()}:{}),
        ...(club?{doorsOpenTime: values.doorsOpenTime,gamesStartTime: values.gamesStartTime,estimatedEndTime: values.estimatedEndTime}:{}),
        image: values.image.trim(),
      };
      if(tournament)await api.put(`/api/tournaments/management/${tournament.id}/details`,payload);
      else await api.post('/api/tournaments',{...payload,type:'quarterly',...(eventId?{eventId}:{}),...(allowRecurring&&recurring?{isRecurring:true,lastTournamentDate:lastDate}:{})});
      onSaved();
    } catch (caught) {
      setError(requestError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={!tournament?"יצירת טורניר חוגים":club?"עריכת טורניר חוגים":"עריכת פרטי טורניר"} onClose={()=>{if(!saving)onClose();}} panelClassName="max-w-lg">
      <form className="space-y-4" dir="rtl" onSubmit={event => void submit(event)}>
        {([
          ['title', 'שם הטורניר', 'text'],
          ['description', 'תיאור', 'text'],
          ['date', club?'תאריך':'תאריך ושעה', club?'date':'datetime-local'],
          ['location', 'מיקום', 'text'],
          ['doorsOpenTime', 'פתיחת דלתות וקבלה', 'time'],
          ['gamesStartTime', 'תחילת המשחקים', 'time'],
          ['estimatedEndTime', 'סיום ואיסוף משוער', 'time'],
          ['image', 'קישור לתמונה (רשות)', 'text'],
        ] as const).filter(([key])=>club||!['doorsOpenTime','gamesStartTime','estimatedEndTime'].includes(key)).map(([key, label, type]) => (
          <label className="block space-y-1" key={key}>
            <span className="text-sm font-medium">{label}</span>
            <input
              type={type}
              className="w-full rounded-md border border-input bg-background px-3 py-2"
              value={values[key]}
              min={key==='date'&&!tournament&&eventId?clubDateKey(new Date()):undefined}
              dir={type==='time'?'ltr':undefined}
              required={key !== 'image' && type !== 'time'}
              disabled={saving}
              onChange={event => update(key, event.target.value)}
            />
          </label>
        ))}
        {values.image&&<div className="flex items-center gap-3"><img key={values.image} src={values.image} alt="תצוגה מקדימה" className="h-20 max-w-full object-cover rounded-md" onError={e=>{e.currentTarget.style.display='none';}}/><Button type="button" variant="outline" disabled={saving} onClick={()=>update('image','')}>הסר תמונה</Button></div>}
        {allowRecurring&&<label className="flex items-center gap-2"><input type="checkbox" checked={recurring} disabled={saving} onChange={e=>setRecurring(e.target.checked)}/>טורניר שבועי</label>}
        {allowRecurring&&recurring&&<label className="block space-y-1"><span>תאריך טורניר אחרון</span><input type="date" required min={values.date||undefined} value={lastDate} disabled={saving} onChange={e=>setLastDate(e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2"/></label>}
        {club&&<p className="text-sm text-muted-foreground">
          הרישום לטורנירי חוגים אינו מוגבל במספר משתתפים. נבחרת אינה חלק מהטורניר הזה.
        </p>}
        {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>ביטול</Button>
          <Button type="submit" disabled={saving}>{saving ? 'שומר...' : tournament?'שמירת שינויים':'צור טורניר'}</Button>
        </div>
      </form>
    </Modal>
  );
}
