import { useRef, useState } from 'react';
import { useAppSelector } from '../../../hooks/redux';
import { useNavigate } from 'react-router-dom';
import Button from '../../../components/ui/Button';
import { useToast } from '../../../components/ui/ToastProvider';
import { internalTournaments } from '../../../services/internalTournaments';
import { requestError } from '../../../utils/requestError';
import type { Team } from '../../../types/team';
export default function TeamTournamentAction({ team }: { team: Team }) {
  const user = useAppSelector(state => state.auth.user);
  const canOpenPractice = user?.role === 'admin' || (user?.role === 'judge' && team.teacher?.id === user.id);
  const navigate = useNavigate();
  const { showToast } = useToast();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const start = async (practiceOnly = false) => {
    if (team.openInternalTournament) {
      navigate(`/manage/tournaments/${team.openInternalTournament.id}`);
      return;
    }
    if (lock.current || !team.isActive || team.playerCount < 2) return;
    lock.current = true;
    setBusy(true);
    try {
      const tournament = await internalTournaments.create(team.id, practiceOnly);
      navigate(`/manage/tournaments/${tournament.id}`);
    } catch (e) {
      showToast(requestError(e), 'error');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        disabled={
          busy ||
          (!team.openInternalTournament &&
            (!team.isActive || team.playerCount < 2))
        }
        onClick={() => void start()}
      >
        {busy
          ? 'פותח טורניר…'
          : team.openInternalTournament
            ? 'המשך טורניר'
            : 'טורניר אימון עם ניקוד'}
      </Button>
      {!team.openInternalTournament && canOpenPractice && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy || !team.isActive || team.playerCount < 2}
          onClick={() => void start(true)}
        >
          טורניר אימון ללא ניקוד
        </Button>
      )}
    </div>
  );
}
