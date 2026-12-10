import { isTournamentDay } from '../../../shared/tournamentDomain.js';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { publicTournaments, type PublicTournament } from '../../services/publicTournaments';
import { requestError } from '../../utils/requestError';
import ClubTournamentStartAction from '../../features/tournaments/components/ClubTournamentStartAction';
import Button from '../../components/ui/Button';
import ClubParticipantsManager, { type ClubAttendanceSummary } from '../../features/tournaments/components/ClubParticipantsManager';
export default function ClubTournamentLaunchPage() {
  const { id = '' } = useParams();
  const [tournament, setTournament] = useState<PublicTournament | null>(null);
  const [error, setError] = useState('');
  const [attendance, setAttendance] = useState<ClubAttendanceSummary | null>(null);
  useEffect(() => {
    let active = true;
    setError('');
    setTournament(null);
    publicTournaments.get(id).then(data => {
      if (!active) return;
      if (data.type !== 'quarterly') setError('זה אינו טורניר חוגים');
      else setTournament(data);
    }).catch(caught => {
      if (active) setError(requestError(caught));
    });
    return () => { active = false; };
  }, [id]);
  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {!tournament && !error && <p role="status">טוען טורניר חוגים…</p>}
      {tournament && <>
        <h2 className="text-2xl font-bold">{tournament.title}</h2>
        {isTournamentDay(tournament.date)&&<><Button asChild variant="outline"><Link to={`/manage/main-screen/${id}`}>מסך הקרנה</Link></Button><Button asChild variant="outline"><Link to={`/manage/main-screen/${id}?mode=report`}>דיווח משולב</Link></Button></>}
        <p>{new Date(tournament.date).toLocaleDateString('he-IL')} · {tournament.location}</p>
        <p>{tournament.currentParticipants} שחקנים רשומים</p>
        <p aria-live="polite">הגיעו: {attendance && attendance.tournamentId === id ? `${attendance.arrived} / ${attendance.registered}` : '—'}</p>
        <ClubParticipantsManager key={id} tournamentId={id} onAttendanceChange={setAttendance}
          startAction={<ClubTournamentStartAction tournament={tournament} />}
          onChanged={() => { void publicTournaments.get(id).then(setTournament); }} />
      </>}
    </div>
  );
}
