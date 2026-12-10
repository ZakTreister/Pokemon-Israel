import Button from '../../../components/ui/Button';

export default function TournamentSelection({ available, selected, loading, error, onChange, includeCompleted = false }: {
  available: {id:string;title:string;phase?:string}[];
  includeCompleted?: boolean;
  selected: string[];
  loading: boolean;
  error: string;
  onChange: (ids:string[]) => void;
}) {
  return <fieldset className="border rounded-lg p-3 space-y-2">
    <legend className="font-bold px-2">{includeCompleted?'בחר טורנירים פעילים או שהסתיימו היום (עד 4)':'בחר טורנירים פעילים (עד 4)'}</legend>
    {loading&&<p role="status">טוען טורנירים…</p>}{error&&<p role="alert" className="text-destructive">{error}</p>}
    {available.map(t=><label key={t.id} className="flex gap-2 items-center">
      <input type="checkbox" checked={selected.includes(t.id)} disabled={!selected.includes(t.id)&&selected.length>=4}
        onChange={e=>onChange(e.target.checked?[...selected,t.id]:selected.filter(v=>v!==t.id))}/><span>{t.title}{includeCompleted&&t.phase==='completed'?' · הסתיים':''}</span>
    </label>)}
    {selected.filter(v=>!available.some(t=>t.id===v)&&!loading).map(v=><Button key={v} variant="outline" size="sm" onClick={()=>onChange(selected.filter(x=>x!==v))}>{includeCompleted?'הסר טורניר שאינו זמין':'הסר טורניר שאינו פעיל'}</Button>)}
  </fieldset>;
}
