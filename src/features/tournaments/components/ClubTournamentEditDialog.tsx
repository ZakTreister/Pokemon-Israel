import { useState, type FormEvent } from 'react';
import type { Tournament } from '../../../types/tournament';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import api from '../../../services/api';
import { requestError } from '../../../utils/requestError';
import { clubDateKey } from '../../../../shared/tournamentDomain';

type EditableClubTournament = Pick<Tournament,
  'id' | 'title' | 'description' | 'date' | 'location' | 'image' | 'type' | 'doorsOpenTime' | 'gamesStartTime' | 'estimatedEndTime'>;

interface Props {
  tournament: EditableClubTournament;
  onClose: () => void;
  onSaved: () => void;
}

const localDateTime=(value:string)=>{
 const date=new Date(value);
 return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
};
export default function ClubTournamentEditDialog({ tournament, onClose, onSaved }: Props) {
  const club=tournament.type==='quarterly'||tournament.type==null;
  const originalDate=club?clubDateKey(tournament.date):localDateTime(tournament.date);
  const [values, setValues] = useState({
    title: tournament.title,
    description: tournament.description,
    date: originalDate,
    location: tournament.location,
    doorsOpenTime: tournament.doorsOpenTime || '',
    gamesStartTime: tournament.gamesStartTime || '',
    estimatedEndTime: tournament.estimatedEndTime || '',
    image: tournament.image || '',
  });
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
    setSaving(true);
    setError('');
    try {
      await api.put(`/api/tournaments/management/${tournament.id}/details`, {
        title: values.title.trim(),
        description: values.description.trim(),
        location: values.location.trim(),
        ...(values.date!==originalDate?{date:club?values.date:new Date(values.date).toISOString()}:{}),
        ...(club?{doorsOpenTime: values.doorsOpenTime,gamesStartTime: values.gamesStartTime,estimatedEndTime: values.estimatedEndTime}:{}),
        image: values.image.trim(),
      });
      onSaved();
    } catch (caught) {
      setError(requestError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={club?"עריכת טורניר חוגים":"עריכת פרטי טורניר"} onClose={onClose} panelClassName="max-w-lg">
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
              required={key !== 'image' && type !== 'time'}
              disabled={saving}
              onChange={event => update(key, event.target.value)}
            />
          </label>
        ))}
        {club&&<p className="text-sm text-muted-foreground">
          הרישום לטורנירי חוגים אינו מוגבל במספר משתתפים. נבחרת אינה חלק מהטורניר הזה.
        </p>}
        {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>ביטול</Button>
          <Button type="submit" disabled={saving}>{saving ? 'שומר...' : 'שמירת שינויים'}</Button>
        </div>
      </form>
    </Modal>
  );
}
