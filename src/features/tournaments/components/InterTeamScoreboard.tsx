import type { InterTeamScoreboardSide } from '../../../types/interTeam';

// Display-only match points, identical to the existing management scoreboard.
// These are not the official league points awarded for winning a meeting.
const matchPoints = (side: InterTeamScoreboardSide) => 3 * side.matchWins + side.matchDraws;

export default function InterTeamScoreboard({ sides }: { sides: InterTeamScoreboardSide[] }) {
  if (sides.length !== 2) return null;
  return <section className="space-y-3" dir="rtl" aria-label="מאזן בין הנבחרות" aria-live="polite">
    <h2 className="text-xl font-extrabold">מאזן המפגש</h2>
    <div className="grid grid-cols-2 gap-3">
      {sides.map((side, index) => <div key={index} className="min-w-0 rounded-xl border bg-white text-slate-900 p-3 text-center space-y-1">
        <img src={side.logo || '/pokemon_kids_logo.png'} alt="" className="mx-auto h-14 w-14 object-contain"/>
        <h3 className="font-bold break-words">{side.name}</h3>
        <p className="text-3xl font-black tabular-nums" aria-label={`נקודות ${side.name}`}>{matchPoints(side)} <span className="text-sm font-semibold">נקודות</span></p>
        <p className="text-sm">{side.matchWins} ניצחונות · {side.matchDraws} תיקו</p>
        <p className="text-xs">{side.gameWins} ניצחונות במשחקונים</p>
      </div>)}
    </div>
  </section>;
}
