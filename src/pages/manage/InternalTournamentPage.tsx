import { isTournamentDay } from '../../../shared/tournamentDomain.js';
import { isAxiosError } from 'axios';
import TournamentDetailsEditButton from '../../features/tournaments/components/TournamentDetailsEditButton';
import { subscribeTournament } from '../../services/tournamentLive';
import { useCallback, useEffect, useState, useRef, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { internalTournaments } from '../../services/internalTournaments';
import { clubTournamentRounds } from '../../services/clubTournamentRounds';
import teamsService from '../../features/teams/teamsService';
import { requestError } from '../../utils/requestError';
import type {
  InternalTournament,
  InternalMatch,
  MatchResult,
} from '../../types/internalTournament';
import type { TeamRosterPlayer } from '../../types/team';
import Button from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useAppSelector } from '../../hooks/redux';
import MatchEditor from '../../components/MatchEditor';
import RoundPairingsEditor from '../../components/tournaments/RoundPairingsEditor';
import FullscreenPairings from '../../components/tournaments/FullscreenPairings';
import RoundTimer from '../../components/tournaments/RoundTimer';
import type { RoundTimerNotification } from '../../services/roundTimer';
import TrialPlayerDialog from '../../components/tournaments/TrialPlayerDialog';
import TournamentStandings from '../../features/tournaments/components/TournamentStandings';
import { PublicFinalResults } from '../../features/tournaments/components/TournamentFinalResults';
import { PrizeRaffleManager } from '../../features/tournaments/components/PrizeRaffle';
import ParticipantList from '../../features/tournaments/components/ParticipantList';
import {
  participantPlan,
  participantPlanOptions,
  sameSelection,
} from '../../features/tournaments/utils/participantPlan';
import { useConfirm } from '../../components/ui/ConfirmProvider';

export default function InternalTournamentPage({ mode = 'team', backAction }: { mode?: 'team' | 'club'; backAction?: ReactNode }) {
  const club = mode === 'club';
  const tournamentActions = club ? clubTournamentRounds : internalTournaments;
  const role = useAppSelector((state) => state.auth.user?.role);
  const judge = role === 'judge';
  const { id = '' } = useParams();
  const { showConfirm } = useConfirm();
  const [tournament, setTournament] = useState<InternalTournament | null>(null);
  const [timerEvent, setTimerEvent] = useState<RoundTimerNotification | null>(null);
  const [roster, setRoster] = useState<TeamRosterPlayer[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [roundNumber, setRoundNumber] = useState(0);
  const [participantsView, setParticipantsView] = useState(false);
  const planDirtyRef = useRef(false);
  const planRevisionRef = useRef(-1);
  const planSelectionRef = useRef<string[]>([]);
  const canonicalRef = useRef<InternalTournament | null>(null);
  const [resultsView, setResultsView] = useState(false);
  const [pairingsView, setPairingsView] = useState(false);
  const [trialDialog, setTrialDialog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [failedMatches, setFailedMatches] = useState<string[]>([]);
  const busyRef = useRef(false);
  const [pendingResults, setPendingResults] = useState(0);
  const pendingResultsRef = useRef(0);
  const connectedRef = useRef(false);
  const [connected, setConnected] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const revisionRef = useRef(-1);
  const accept = useCallback((data: InternalTournament) => {
    if (data.revision <= revisionRef.current) return;
    revisionRef.current = data.revision;
    canonicalRef.current = data;
    setTournament(data);
    if (
      !planDirtyRef.current ||
      sameSelection(planSelectionRef.current, participantPlan(data))
    ) {
      planDirtyRef.current = false;
      planSelectionRef.current = participantPlan(data);
      setSelected(planSelectionRef.current);
      planRevisionRef.current = data.revision;
    }
    setRoundNumber((current) =>
      current && current <= data.rounds.length ? current : data.rounds.length,
    );
  }, []);
  const reload = useCallback(async () => {
    const data = await tournamentActions.get(id);
    accept(data);
    return data;
  }, [id, accept, tournamentActions]);
  useEffect(() => {
    let active = true;
    revisionRef.current = -1;
    planDirtyRef.current = false;
    planRevisionRef.current = -1;
    planSelectionRef.current = [];
    canonicalRef.current = null;
    setParticipantsView(false);
    setPairingsView(false);
    setTrialDialog(false);
    setDeleted(false);
    setSaveFailed(false);
    setFailedMatches([]);
    setSyncError('');
    setRoster([]);
    setTournament(null);
    setError('');
    tournamentActions
      .get(id)
      .then(async (data) => {
        if (!active) return;
        accept(data);
        if (!club && data.team) {
          const team = await teamsService.getTeam(data.team);
          if (active) setRoster(team.players);
        }
      })
      .catch((e) => {
        if (active) setError(requestError(e));
      });
    return () => {
      active = false;
    };
  }, [id, accept, tournamentActions, club]);
  const live =
    !!tournament &&
    ['admin', 'judge'].includes(role || '') &&
    tournament.source === 'live' &&
    ['setup', 'running'].includes(tournament.phase) &&
    tournament.status !== 'completed' &&
    !deleted;
  useEffect(() => {
    let active = true;
    if (!live) {
      connectedRef.current = false;
      setConnected(false);
      return;
    }
    const sync = async (removed?: boolean) => {
      if (removed) {
        setDeleted(true);
        return;
      }
      try {
        const data = await tournamentActions.get(id);
        if (active) {
          accept(data);
          setSyncError('');
        }
      } catch (e) {
        if (active && isAxiosError(e) && e.response?.status === 404)
          setDeleted(true);
        else if (active)
          setSyncError(
            'לא הצלחנו לרענן את הטורניר. אפשר לצפות במצב האחרון; בדקו את החיבור ונסו לרענן.',
          );
      }
    };
    const unsubscribe = subscribeTournament(
      id,
      (removed) => {
        if (active) void sync(removed);
      },
      (value) => {
        if (active) {
          setConnected(value);
          connectedRef.current = value;
        }
      },
      (event) => { if (active) setTimerEvent(event); },
    );
    // Automatically recover canonical state while a socket connection is unavailable.
    const fallback = window.setInterval(() => {
      if (active && !connectedRef.current) void sync();
    }, 10000);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(fallback);
    };
  }, [id, accept, live, club]);
  const participantTeam = tournament?.team;
  useEffect(() => {
    if (club || !participantsView || !participantTeam) return;
    let active = true;
    teamsService
      .getTeam(participantTeam)
      .then((team) => {
        if (active) setRoster(team.players);
      })
      .catch((e) => {
        if (active) setError(requestError(e));
      });
    return () => {
      active = false;
    };
  }, [participantsView, participantTeam, club]);
  if (deleted)
    return (
      <div>
        <p>הטורניר נמחק על ידי מנהל.</p>
      </div>
    );
  const mutate = async (
    operation: () => Promise<InternalTournament>,
    after?: (data: InternalTournament) => void,
    resultMutation = false,
  ): Promise<'saved' | 'failed'> => {
    if (
      (!resultMutation && (busyRef.current || pendingResultsRef.current > 0)) ||
      (resultMutation && busyRef.current)
    )
      return 'failed';
    if (resultMutation) {
      pendingResultsRef.current++;
      setPendingResults(pendingResultsRef.current);
    } else {
      busyRef.current = true;
      setBusy(true);
    }
    setError('');
    try {
      const data = await operation();
      accept(data);
      after?.(data);
      if (!resultMutation) setSaveFailed(false);
      return 'saved';
    } catch (e) {
      if (!resultMutation) setSaveFailed(true);
      setError(
        `השינוי לא אושר כשמור. ${requestError(e)} אל תמשיכו לסיבוב הבא או לסיום לפני אישור השמירה.`,
      );
      try {
        await reload();
      } catch {
        /* Keep the visible error and last server snapshot for retry. */
      }
      return 'failed';
    } finally {
      if (resultMutation) {
        pendingResultsRef.current--;
        setPendingResults(pendingResultsRef.current);
      } else {
        busyRef.current = false;
        setBusy(false);
      }
    }
  };
  if (!tournament)
    return (
      <div>
        {error && <p role="alert">{error}</p>}
        {error ? (
          <Button
            onClick={() => {
              setError('');
              void reload()
                .then(async (data) => {
                  if (!club && data.team) {
                    const team = await teamsService.getTeam(data.team);
                    setRoster(team.players);
                  }
                })
                .catch((e) =>
                  setError(`לא הצלחנו לטעון את הטורניר. ${requestError(e)}`),
                );
            }}
          >
            נסה לטעון שוב
          </Button>
        ) : (
          <p role="status">טוען טורניר...</p>
        )}
      </div>
    );
  const closed =
    tournament.phase === 'completed' || tournament.status === 'completed';
  const readOnly =
    closed ||
    (judge &&
      (tournament.source !== 'live' ||
        !['setup', 'running'].includes(tournament.phase)));
  const round = tournament.rounds.find((r) => r.number === roundNumber);
  const showPairingsActions = !!round && !resultsView && !readOnly && round.number === tournament.rounds.length && tournament.phase === 'running';
  const canAdmitLate = club && isTournamentDay(tournament.date) && !readOnly && tournament.phase === 'running';
  const name = (player: string | null) =>
    tournament.playerParticipants.find((p) => p.player === player)
      ?.nameSnapshot || 'Bye';
  const allComplete =
    !!tournament.rounds.length &&
    tournament.rounds.every((r) => r.matches.every((m) => m.result));
  const participantsChanged = !sameSelection(
    selected,
    participantPlan(tournament),
  );
  const changeSelection = (value: string[]) => {
    if (!planDirtyRef.current) planRevisionRef.current = tournament.revision;
    planDirtyRef.current = !sameSelection(value, participantPlan(tournament));
    planSelectionRef.current = value;
    setSelected(value);
  };
  const resetSelection = (data = tournament) => {
    const current =
      canonicalRef.current && canonicalRef.current.revision > data.revision
        ? canonicalRef.current
        : data;
    planDirtyRef.current = false;
    planRevisionRef.current = current.revision;
    planSelectionRef.current = participantPlan(current);
    setSelected(planSelectionRef.current);
  };
  const saveResult = async (
    match: InternalMatch,
    result: MatchResult,
    revision: number,
  ) => {
    if (!round) return 'cancelled' as const;
    const changed =
      !match.result ||
      (['winner', 'score1', 'score2', 'drawnGames'] as const).some(
        (key) => result[key] !== match.result?.[key],
      );
    const invalidate = changed && round.number < tournament.rounds.length;
    if (
      invalidate &&
      !(await showConfirm({
        title: 'תיקון סיבוב קודם',
        message:
          'תיקון זה יבטל את כל הסיבובים המאוחרים ותוצאותיהם מהדירוג. הם יישמרו בארכיון, ויש להגריל אותם מחדש.',
        confirmText: 'תקן ובטל סיבובים מאוחרים',
        variant: 'destructive',
      }))
    )
      return 'cancelled' as const;
    const outcome = await mutate(
      () =>
        tournamentActions.result(
          id,
          tournament.revision,
          round.number,
          match._id,
          result,
          invalidate,
          revision,
        ),
      undefined,
      !invalidate,
    );
    setFailedMatches((current) =>
      outcome === 'saved'
        ? current.filter((value) => value !== match._id)
        : [...new Set([...current, match._id])],
    );
    return outcome;
  };
  const pair = () =>
    mutate(
      () => tournamentActions.pair(id, tournament.revision),
      (data) => {
        setRoundNumber(data.rounds.length);
        setResultsView(false);
        setParticipantsView(false);
      },
    );
  const close = async () => {
    if (
      await showConfirm({
        title: 'סיום טורניר',
        message:
          club
            ? 'התוצאות הסופיות יישמרו והניקוד יתווסף לדירוג הארצי. לאחר הסיום לא ניתן לערוך סבבים.'
            : tournament.practiceOnly
              ? 'התוצאות הסופיות יישמרו בהיסטוריית האימונים. הניקוד לא יתווסף לדירוג הנבחרת. לאחר הסיום הטורניר אינו ניתן לעריכה.'
              : 'התוצאות הסופיות יישמרו והניקוד יתווסף לדירוג הנבחרת. לאחר הסיום הטורניר אינו ניתן לעריכה.',
        confirmText: 'סיים טורניר',
      })
    )
      await mutate(
        () => tournamentActions.close(id, tournament.revision),
        () => setResultsView(true),
      );
  };
  const cancelRound = async () => {
    if (!round || round.number !== tournament.rounds.length) return;
    if (
      !(await showConfirm({
        title: 'ביטול הסיבוב האחרון',
        message:
          'הסיבוב ותוצאותיו יוסרו מהדירוג ויישמרו בארכיון. בחירת המשתתפים לסיבוב הבא תישמר. לבטל?',
        confirmText: 'בטל סיבוב',
        variant: 'destructive',
      }))
    )
      return;
    await mutate(
      () =>
        tournamentActions.cancelRound(id, tournament.revision, round.number),
      () => setResultsView(false),
    );
  };
  return (
    <FullscreenPairings title={`ניהול טורניר · ${tournament.title}`} backAction={backAction}>
      <div className="space-y-3 sm:space-y-5">
      {trialDialog && !club && !readOnly && <TrialPlayerDialog
        tournamentId={id}
        revision={tournament.revision}
        onClose={() => setTrialDialog(false)}
        onAdded={async data => {
          accept(data);
          resetSelection(data);
          const team = await teamsService.getTeam(data.team);
          setRoster(team.players);
        }}
      />}
      <div className="flex flex-wrap gap-3 justify-between">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
            <h2 className="text-xl sm:text-2xl font-bold">{tournament.title}</h2>
            {role==='admin'&&<TournamentDetailsEditButton id={id} onSaved={()=>{void reload();}}/>}
            {isTournamentDay(tournament.date)&&<><Button asChild variant="outline"><Link to={`/manage/main-screen/${id}?from=rounds&kind=${club?'quarterly':'team_internal'}`}>מסך הקרנה</Link></Button><Button asChild variant="outline"><Link to={`/manage/main-screen/${id}?from=rounds&kind=${club?'quarterly':'team_internal'}&mode=report`}>דיווח משולב</Link></Button></>}
            {canAdmitLate&&!showPairingsActions&&<Button asChild variant="outline"><Link to={`/manage/tournaments/regular/${id}`}>קליטת מאחרים</Link></Button>}
            {!club && (
              <Badge variant={tournament.practiceOnly ? 'warning' : 'info'}>
                {tournament.practiceOnly
                  ? 'הניקוד לא נספר לדירוג הנבחרת'
                  : 'הניקוד נספר לדירוג הנבחרת'}
              </Badge>
            )}
          </div>
          {!club && (
            <Link to={`/manage/teams/${tournament.team}`} className="text-blue-500">
              {tournament.teamNameSnapshot}
            </Link>
          )}
          <p className="pt-1 text-xs text-muted-foreground">
            {new Date(tournament.date).toLocaleDateString('he-IL')} ·{' '}
            {tournament.currentParticipants} משתתפים ·{' '}
            {closed
              ? 'הסתיים'
              : tournament.phase === 'setup'
                ? 'הכנה'
                : 'בתהליך'}
            {tournament.source === 'historical' ? ' · הזנה היסטורית ידנית' : ''}
          </p>
        </div>
        {connected && (
          <span role="status" className="text-xs text-green-700">
            ● עדכון חי מחובר
          </span>
        )}
      </div>
      {!readOnly && tournament.phase === 'running' && tournament.rounds.length > 0 && (
        <RoundTimer key={`${id}:${tournament.rounds.length}`}
          tournamentId={id} roundNumber={tournament.rounds.at(-1)!.number}
          endpoint={`${club?`/api/tournaments/${id}/round-management`:`/api/internal-tournaments/${id}`}/rounds/${tournament.rounds.at(-1)!.number}/timer`}
          notification={timerEvent} />
      )}
      {(tournament.rounds.length > 0 || live) && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-navy-700 p-3 text-white">
          {tournament.rounds.length > 0 && (
            <label className="flex flex-1 min-w-0 items-center gap-2 text-sm font-bold">
              סיבוב{' '}
              <select
                aria-label="סיבוב נוכחי"
                className="min-w-0 h-10 p-2 border border-navy-400 rounded-md bg-navy-600 text-white"
                disabled={
                  busy ||
                  pendingResults > 0 ||
                  saveFailed ||
                  failedMatches.length > 0
                }
                value={roundNumber}
                onChange={(e) => {
                  setRoundNumber(Number(e.target.value));
                  setResultsView(false);
                  setPairingsView(false);
                }}
              >
                {tournament.rounds.map((r) => (
                  <option key={r.number} value={r.number}>
                    סיבוב {r.number}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tournament.rounds.length > 0 && (
            <Button
              contextual
              className="h-auto min-h-10 whitespace-normal px-3 py-2"
              variant="outline"
              disabled={
                busy ||
                pendingResults > 0 ||
                saveFailed ||
                failedMatches.length > 0
              }
              onClick={() => { setResultsView(!resultsView); setPairingsView(false); }}
            >
              {resultsView ? 'חזור למשחקים' : 'טבלה'}
            </Button>
          )}
          {!readOnly && (
            <Button
              contextual
              variant="outline"
              aria-expanded={participantsView || tournament.phase === 'setup'}
              onClick={() => setParticipantsView(!participantsView)}
            >
              משתתפים
            </Button>
          )}
        </div>
      )}
      {(error || saveFailed) && (
        <div className="space-y-2" aria-live="polite">
          {error && (
            <p
              role="alert"
              className="p-3 bg-destructive/10 text-destructive rounded-md"
            >
              {error}
            </p>
          )}
          {saveFailed && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                void reload()
                  .then(() => {
                    setSaveFailed(false);
                    setError('');
                  })
                  .catch(() =>
                    setError(
                      'לא הצלחנו לבדוק אם השינוי נשמר. בדקו את החיבור ונסו שוב.',
                    ),
                  )
              }
            >
              בדוק את המצב האחרון מהשרת לפני המשך
            </Button>
          )}
        </div>
      )}
      {live && !connected && (
        <p
          role="status"
          className="rounded-md bg-amber-50 p-2 text-xs text-amber-900"
        >
          עדכון חי מנותק. מנסים להתחבר מחדש; אפשר לצפות במצב האחרון.
        </p>
      )}
      {syncError && (
        <div role="status">
          <p>{syncError}</p>
          <Button
            variant="outline"
            onClick={() =>
              void reload()
                .then(() => setSyncError(''))
                .catch(() =>
                  setSyncError('הרענון נכשל. בדקו את החיבור ונסו שוב.'),
                )
            }
          >
            רענן טורניר
          </Button>
        </div>
      )}
      {!readOnly && (tournament.phase === 'setup' || participantsView) && (
        <div className="border rounded-lg p-4 space-y-4">
          <h3 className="font-bold">
            משתתפים לסיבוב {tournament.rounds.length + 1}
          </h3>
          <p className="text-sm">
            הבחירה קובעת מי ישחק בסיבוב הבא שטרם נוצר. המשחקים והתוצאות של
            הסיבוב הקיים אינם משתנים.
          </p>
          {!club && <div>
            <Button contextual variant="outline"
              disabled={busy || pendingResults > 0 || participantsChanged}
              onClick={() => setTrialDialog(true)}>
              הוסף שחקן ניסיון
            </Button>
          </div>}
          <ParticipantList
            options={club
              ? tournament.playerParticipants.map(p => ({ id: p.player, label: p.nameSnapshot }))
              : participantPlanOptions(tournament, roster)}
            selected={selected}
            disabled={busy}
            onChange={changeSelection}
          />
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-4">
            <Button
              disabled={busy || selected.length < 2 || !participantsChanged}
              onClick={() =>
                void mutate(
                  () =>
                    tournamentActions.participants(
                      id,
                      planRevisionRef.current,
                      selected,
                    ),
                  resetSelection,
                )
              }
            >
              {busy ? 'שומר…' : 'שמור משתתפים'}
            </Button>
            {participantsChanged && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => resetSelection()}
              >
                בטל שינויים במשתתפים
              </Button>
            )}
            {tournament.phase === 'setup' && (
              <Button
                variant="outline"
                disabled={
                  busy ||
                  pendingResults > 0 ||
                  saveFailed ||
                  failedMatches.length > 0 ||
                  participantsChanged
                }
                onClick={() => void pair()}
              >
                הגרל סיבוב 1
              </Button>
            )}
          </div>
        </div>
      )}
      {(resultsView || readOnly) && (
        <>
          <h3 className="font-bold text-xl">
            {closed ? 'דירוג סופי' : 'דירוג נוכחי'}
          </h3>
          {closed ? (
            <PublicFinalResults
              id={id}
              afterPodium={club && tournament.source === 'live' ? <PrizeRaffleManager key={id} id={id} /> : undefined}
            />
          ) : <TournamentStandings rows={tournament.standings} />}
          <p className="text-xs text-muted-foreground">
            3 נקודות לניצחון, 1 לתיקו. שוברי שוויון: OMP, GWP, OGP. אחוזים שאינם
            ידועים בהזנה היסטורית מוצגים כ־—.
          </p>
        </>
      )}
      {showPairingsActions && (
        <div className="flex flex-wrap items-center gap-2 justify-start">
          <Button variant="outline" disabled={busy || pendingResults > 0 || saveFailed || failedMatches.length > 0}
            onClick={() => setPairingsView(value => !value)}>
            {pairingsView ? 'חזור לניהול תוצאות' : 'עריכת צימודים'}
          </Button>
          {canAdmitLate&&<Button asChild variant="outline"><Link to={`/manage/tournaments/regular/${id}`}>קליטת מאחרים</Link></Button>}
        </div>
      )}
      {round && !resultsView && pairingsView && (
        <RoundPairingsEditor
          key={round.number}
          round={round}
          name={name}
          revision={tournament.revision}
          disabled={busy || pendingResults > 0}
          onCancel={() => setPairingsView(false)}
          onSave={(matches, clearResults, expectedRevision) =>
            mutate(
              () => tournamentActions.editPairings(id, round.number, expectedRevision, matches, clearResults),
              () => { setPairingsView(false); setFailedMatches([]); },
            )}
        />
      )}
      {round && !resultsView && !closed && !pairingsView && (
        <div className="grid min-w-0 gap-3 xl:grid-cols-2 group-data-[fullscreen=true]:!grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))]">
          {round.matches.map((match) => (
            <MatchEditor
              key={match._id}
              match={match}
              name={name}
              revision={match.resultRevision ?? 0}
              discard={async () => {
                await reload();
                setFailedMatches((current) =>
                  current.filter((value) => value !== match._id),
                );
                setError('');
              }}
              readOnly={readOnly}
              disabled={busy}
              save={(result, revision) => saveResult(match, result, revision)}
            />
          ))}
        </div>
      )}
      {!readOnly && !pairingsView && tournament.phase === 'running' && (
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-4">
          <Button
            variant="cta"
            disabled={
              busy ||
              pendingResults > 0 ||
              saveFailed ||
              failedMatches.length > 0 ||
              (!allComplete && tournament.rounds.length > 0) ||
              tournament.rounds.length >= 16 ||
              participantsChanged
            }
            onClick={() => void pair()}
          >
            {tournament.rounds.length ? 'הגרל סיבוב נוסף' : 'הגרל סיבוב 1'}
          </Button>
          <Button
            variant="outline"
            disabled={
              busy ||
              pendingResults > 0 ||
              saveFailed ||
              failedMatches.length > 0 ||
              !allComplete
            }
            onClick={() => void close()}
          >
            סיים טורניר
          </Button>
          {round && round.number === tournament.rounds.length && (
            <Button
              variant="destructive"
              disabled={
                busy ||
                pendingResults > 0 ||
                saveFailed ||
                failedMatches.length > 0
              }
              onClick={() => void cancelRound()}
            >
              בטל סיבוב
            </Button>
          )}
          {!allComplete && tournament.rounds.length > 0 && (
            <p className="text-sm text-muted-foreground">
              יש לשמור את כל תוצאות הסיבוב לפני ההמשך או הסיום.
            </p>
          )}
        </div>
      )}
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer py-2">מידע על שמירה וסנכרון</summary>
        <p className="pt-2">
          התוצאות שנשמרו נמצאות בשרת. לאחר רענון או כניסה ממכשיר אחר אפשר להמשיך
          מכאן. עדכונים במשחקים אחרים נשמרים בלי למחוק את הבחירות שלכם; שינוי
          מקביל באותו משחק דורש בדיקה.
        </p>
      </details>
      {!!tournament.invalidatedRounds.length && (
        <p className="text-sm text-muted-foreground">
          {tournament.invalidatedRounds.length} ביטולים או תיקונים תועדו;
          הסיבובים המקוריים נשמרו בארכיון בשרת.
        </p>
      )}
      </div>
    </FullscreenPairings>
  );
}
