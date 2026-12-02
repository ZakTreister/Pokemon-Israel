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
  const ranked = team.openInternalTournament;
  const unranked = team.openUnrankedInternalTournament;
  const canStart = team.isActive && team.playerCount >= 2;
  const start = async (practiceOnly = false) => {
    const open = practiceOnly ? unranked : ranked;
    if (open) {
      navigate(`/manage/tournaments/${open.id}`);
      return;
    }
    if (lock.current || !canStart) return;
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
        disabled={busy || (!ranked && !canStart)}
        onClick={() => void start()}
      >
        {busy ? 'פותח טורניר…' : ranked ? 'המשך אימון עם ניקוד' : 'טורניר אימון עם ניקוד'}
      </Button>
      {canOpenPractice && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy || (!unranked && !canStart)}
          onClick={() => void start(true)}
        >
          {unranked ? 'המשך אימון ללא ניקוד' : 'טורניר אימון ללא ניקוד'}
        </Button>
      )}
    </div>
  );
}
