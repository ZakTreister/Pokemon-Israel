export default function TournamentLiveIndicator({ live }: { live: boolean }) {
  return live ? <span className="inline-flex h-3 w-3 shrink-0 rounded-full bg-red-600 motion-safe:animate-pulse"
    aria-label="LIVE" title="טורניר פעיל" /> : null;
}
