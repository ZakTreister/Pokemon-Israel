import PageBackButton from '../components/ui/PageBackButton';
import {LeagueLogo} from '../features/siteSettings/LeagueLogo';
import { useCallback, useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { useParams } from 'react-router-dom';
import { publicTournaments, type PublicTournament } from '../services/publicTournaments';
import { subscribePublicTournament } from '../services/tournamentLive';
import { tournamentTypes, tournamentStatuses } from '../../shared/tournamentDomain';
import { requestError } from '../utils/requestError';
import InterTeamScoreboard from '../features/tournaments/components/InterTeamScoreboard';
import TournamentStandings from '../features/tournaments/components/TournamentStandings';
import TournamentFinalResults from '../features/tournaments/components/TournamentFinalResults';
import TournamentLiveIndicator from '../features/tournaments/components/TournamentLiveIndicator';
import PublicRoundBench from '../features/tournaments/components/PublicRoundBench';
import RoundTimer from '../components/tournaments/RoundTimer';
import PublicMatchCard from '../components/tournaments/PublicMatchCard';

export default function TournamentDetailsPage() {
  const { id = '' } = useParams();
  const [t, setTournament] = useState<PublicTournament | null>(null);
  const [error, setError] = useState('');
  const [liveConnection, setLiveConnection] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [timerReceivedAt, setTimerReceivedAt] = useState(() => Date.now());
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const [selectedView, setSelectedView] = useState<{ view: 'rounds' | 'standings'; completed: boolean } | null>(null);
  const refresh = useCallback(async () => {
    try {
      const data = await publicTournaments.get(id);
      setTimerReceivedAt(Date.now());
      setTournament(data);
      setError('');
    } catch (caught) {
      if (isAxiosError(caught) && caught.response?.status === 404)
        setTournament(null);
      setError(requestError(caught));
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    setTournament(null);
    setError('');
    setSelectedRound(null);
    setSelectedView(null);
    void publicTournaments.get(id).then(data => {
      if (active) {setTimerReceivedAt(Date.now());setTournament(data);}
    }).catch(caught => {
      if (active) setError(requestError(caught));
    });
    return () => { active = false; };
  }, [id]);

  // Only a genuinely running Swiss event gets a public socket. A finished
  // event (or a merely past-dated upcoming event) uses HTTP only.
  const live = (t?.type === 'quarterly' || t?.type === 'inter_team') && t.engineVersion === 'swiss-v1' &&
    t.phase === 'running' && t.lifecycle === 'active';
  const awaitingStart = !!t && ['quarterly','inter_team'].includes(t.type) && t.status !== 'completed' && t.lifecycle !== 'completed' && !live;
  useEffect(() => {
    if (!awaitingStart) return;
    const interval=window.setInterval(()=>void refresh(),15000);
    return()=>window.clearInterval(interval);
  },[awaitingStart,refresh]);
  useEffect(() => {
    if (!live) return;
    setLiveConnection('connecting');
    const unsubscribe = subscribePublicTournament(id, () => { void refresh(); },
      connected => setLiveConnection(connected ? 'connected' : 'disconnected'));
    const interval = window.setInterval(() => { void refresh(); }, 15000);
    return () => { window.clearInterval(interval); unsubscribe(); };
  }, [id, live, refresh]);

  const displayedRound = t?.rounds?.find(round => round.number === selectedRound) || t?.rounds?.[t.rounds.length - 1];

  const completed = t?.lifecycle === 'completed';
  const hasRounds = !!t?.rounds?.length && (t.phase === 'running' || completed);
  // Keep the viewer's choice across live updates, but show final results on completion.
  const view = selectedView?.completed === completed
    ? selectedView.view : completed ? 'standings' : 'rounds';

  const cover = t?.image ? <img src={t.image} alt="" className="w-full max-h-72 rounded-lg object-cover" /> : null;

  return (
    <div className="container py-12 space-y-5">
      <PageBackButton to={t?.eventId ? `/events/${t.eventId}` : "/tournaments"} label={t?.eventId?"חזרה לאירוע":"חזרה לאירועים"}/>
      {error && <p role="alert">{error}</p>}
      {!t && !error && <p role="status">טוען טורניר...</p>}
      {t && <>
        <div className={"cs-public-card cs-mag-tournament-heading p-6 space-y-3"+(t.type==="quarterly"?"":" cs-mag-tournament-stars")}>
          {t.type !== 'inter_team' && cover}
          <div className="flex items-center gap-3"><LeagueLogo league={t.type==='quarterly'?'kids':'allStars'} decorative className="size-16 shrink-0"/><h1 className="text-3xl font-extrabold">{t.title}</h1></div>
          <p>{tournamentTypes[t.type]} · {tournamentStatuses[t.lifecycle]}</p>
          {live && <p role="status" className="flex items-center gap-2 text-sm font-semibold" aria-label="מצב עדכונים חיים">
            <TournamentLiveIndicator live={liveConnection === 'connected'}/>
            {liveConnection === 'connected' ? 'מתעדכן בזמן אמת' : liveConnection === 'connecting'
              ? 'מתחבר לעדכונים חיים…' : 'החיבור לעדכונים החיים נותק'}
          </p>}
          {t.type === 'inter_team' && <InterTeamScoreboard sides={t.teamScore || []}/>}
          <p>{new Date(t.date).toLocaleDateString('he-IL')} · {t.location}</p>
          {t.description && <p>{t.description}</p>}
          {t.teamNameSnapshot && <p>{t.teamNameSnapshot}</p>}
          <p>{t.currentParticipants} משתתפים</p>
          {t.type === 'inter_team' && cover}
        </div>
        {hasRounds && (
          <div role="group" aria-label="בחר תצוגת טורניר" className="flex gap-2">
            <button type="button" aria-pressed={view === 'rounds'} onClick={() => setSelectedView({view:'rounds',completed})}
              className={`flex-1 sm:flex-none sm:px-6 rounded-lg border p-3 font-bold ${view === 'rounds' ? 'bg-navy-700 text-white' : 'bg-background text-foreground'}`}>סבבים</button>
            <button type="button" aria-pressed={view === 'standings'} onClick={() => setSelectedView({view:'standings',completed})}
              className={`flex-1 sm:flex-none sm:px-6 rounded-lg border p-3 font-bold ${view === 'standings' ? 'bg-navy-700 text-white' : 'bg-background text-foreground'}`}>טבלת ניקוד</button>
          </div>
        )}
        {hasRounds && view === 'rounds' && (
          <section className="space-y-4" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold">צימודי הטורניר</h2>
              <label className="flex items-center gap-2 text-sm font-semibold">
                סבב
                <select aria-label="בחר סבב להצגה"
                  className="rounded-lg border border-border bg-background p-2 min-h-11"
                  value={selectedRound && t.rounds.some(r => r.number === selectedRound) ? selectedRound : t.rounds[t.rounds.length - 1].number}
                  onChange={event => setSelectedRound(Number(event.target.value))}>
                  {t.rounds.map(round => <option key={round.number} value={round.number}>סבב {round.number}</option>)}
                </select>
              </label>
            </div>
            {!completed && displayedRound?.timer && t.serverTime && <RoundTimer
              key={`${id}:${displayedRound.number}`} tournamentId={id} roundNumber={displayedRound.number}
              endpoint="" readOnly receivedAt={timerReceivedAt}
              publicSnapshot={{roundNumber:displayedRound.number,timer:displayedRound.timer,serverTime:t.serverTime}}/>}
            <div className="grid gap-3 xl:grid-cols-2">
              {displayedRound?.matches
                .slice().sort((a,b) => a.table - b.table).map(match => (
                  <PublicMatchCard key={match.table} match={match} />
                ))}
            </div>
            {t.type === 'inter_team' && displayedRound && <PublicRoundBench round={displayedRound}/>}
          </section>
        )}
        {completed && (!hasRounds || view === 'standings') && (
          <section className="space-y-3">
            <h2 className="text-2xl font-bold">דירוג סופי</h2>
            {t.standings.length
              ? <TournamentFinalResults rows={t.standings} teamPlayers={t.teamPlayers} />
              : <p>טרם הוזן דירוג סופי לטורניר זה.</p>}
          </section>
        )}
        {!completed && ((hasRounds && view === 'standings') || (!hasRounds && (t.lifecycle === 'active' || t.type === 'inter_team'))) && (
          <section className="space-y-3" aria-live="polite">
            <h2 className="text-2xl font-bold">תוצאות נוכחיות</h2>
            {t.standings.length > 0
              ? <TournamentStandings rows={t.standings} teamPlayers={t.teamPlayers} showRoundsCounted={live} />
              : <p role="status">הדירוג יוצג כאשר יהיו תוצאות זמינות.</p>}
          </section>
        )}
      </>}
    </div>
  );
}
