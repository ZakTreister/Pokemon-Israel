import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import Button from '../../components/ui/Button';
import FormField from '../../components/ui/FormField';
import DataTable,{type TableColumn} from '../../components/ui/DataTable';
import {Card,CardHeader,CardTitle,CardContent} from '../../components/ui/Card';
import StatCard from '../../components/ui/StatCard';
import {AGGREGATE_ENABLED} from '../../features/analytics/aggregateAnalytics';
import {day,loadReport,downloadReport,pageLabel,readingMean,completion,displayDuration,SOURCE_LABELS,CTA_LABELS,type Report,type PageReport} from '../../features/analytics/report';

function bars(labels:Record<string,string>,counts:Partial<Record<string,number>>){
  return Object.entries(labels).map(([key,label])=>({label,count:counts[key]||0})).sort((a,b)=>b.count-a.count);
}
function CountBars({rows}:{rows:{label:string;count:number}[]}){
  const max=Math.max(1,...rows.map(row=>row.count));
  return <ul className="space-y-3">{rows.map(row=><li key={row.label}>
    <div className="flex justify-between gap-2 text-sm"><span>{row.label}</span><span className="font-bold tabular-nums">{row.count.toLocaleString('he-IL')}</span></div>
    <div className="h-2 rounded bg-muted" aria-hidden="true"><div className="h-full rounded bg-blue-500" style={{width:row.count/max*100+'%'}}/></div>
  </li>)}</ul>;
}
const columns:TableColumn<PageReport>[]=[
  {key:'title',label:'עמוד / מדריך',value:pageLabel,render:r=>r.contentId?<Link className="underline text-primary" to={r.kind==='guide'?'/content/'+r.contentId:r.kind==='event'?'/events/'+r.contentId:'/news#update-'+r.contentId}>{pageLabel(r)}</Link>:pageLabel(r)},
  {key:'views',label:'צפיות',value:r=>r.views},
  {key:'clicks',label:'לחיצות',value:r=>r.clicks},
  {key:'source',label:'מקור מוביל',value:r=>{
    const top=Object.entries(r.sources).sort((a,b)=>b[1]-a[1])[0];
    return top&&top[1]>0?SOURCE_LABELS[top[0] as keyof typeof SOURCE_LABELS]:null;
  }},
  {key:'readingSamples',label:'מדידות קריאה',value:r=>r.kind==='guide'?r.readingSamples:null},
  {key:'reading',label:'זמן קריאה ממוצע',value:readingMean,render:r=>displayDuration(readingMean(r))},
  {key:'completion',label:'השלמה',value:completion,render:r=>completion(r)===null?'—':completion(r)+'%'},
];
export default function ManageSiteAnalytics(){
  const today=day(new Date()),monthAgo=day(new Date(Date.now()-29*86400000));
  const [from,setFrom]=useState(monthAgo),[to,setTo]=useState(today);
  const [range,setRange]=useState({from:monthAgo,to:today});
  const [selected,setSelected]=useState('');
  const [data,setData]=useState<Report|null>(null);
  const [loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError('');setData(null);setSelected('');
    loadReport(range.from,range.to,controller.signal).then(result=>{if(!controller.signal.aborted)setData(result);})
      .catch(()=>{if(!controller.signal.aborted)setError('לא ניתן לטעון את הדוח. בדקו את טווח התאריכים ונסו שוב.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[range]);
  const chosen=data?.pages.find(page=>page.key===selected);
  const valid=!!from&&!!to&&from<=to&&to<=today&&(Date.parse(to)-Date.parse(from))/86400000<=89;
  return <section dir="rtl" className="space-y-5 min-w-0">
    <div><h2 className="text-2xl font-bold">סטטיסטיקות האתר</h2><p className="text-sm text-muted-foreground">מדידה מצטברת של עמודים ציבוריים בלבד. אינה סופרת משתמשים ייחודיים.</p></div>
    <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();if(valid)setRange({from,to});}}>
      <FormField label="מתאריך" htmlFor="stats-from"><input id="stats-from" type="date" className="rounded border bg-background px-3 py-2" value={from} max={to||today} onChange={e=>setFrom(e.target.value)} required/></FormField>
      <FormField label="עד תאריך" htmlFor="stats-to"><input id="stats-to" type="date" className="rounded border bg-background px-3 py-2" value={to} min={from} max={today} onChange={e=>setTo(e.target.value)} required/></FormField>
      <Button type="submit" disabled={!valid||loading}>הצגת דוח</Button>
      {data&&<Button type="button" variant="outline" onClick={()=>downloadReport(data,range.from,range.to)}>ייצוא CSV</Button>}
    </form>
    {!valid&&<p role="alert" className="text-sm text-destructive">יש לבחור טווח עד 90 ימים, ללא תאריכים עתידיים.</p>}
    {loading&&<p role="status">טוען נתונים...</p>}
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {data&&<>
      {(!data.enabled||!AGGREGATE_ENABLED)&&<p role="status" className="rounded border bg-muted p-3">איסוף עצמאי אינו מופעל כרגע. הדוח מציג נתונים שנאספו בעבר, אם קיימים. נתוני Google Analytics אינם מיובאים.</p>}
      <p className="text-xs text-muted-foreground">התקופה המוצגת: <span dir="ltr">{range.from} – {range.to}</span> · שעון ישראל</p>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard compact label="צפיות" value={data.totals.views.toLocaleString('he-IL')}/>
        <StatCard compact label="לחיצות" value={data.totals.clicks.toLocaleString('he-IL')}/>
        <StatCard compact label="זמן קריאה משוער" value={<span dir="ltr">{displayDuration(readingMean(data.totals))}</span>}/>
        <StatCard compact label="השלמת קריאה שנמדדה" value={completion(data.totals)===null?'—':completion(data.totals)+'%'}/>
      </div>
      <Card><CardHeader><CardTitle>צפיות לפי יום</CardTitle></CardHeader><CardContent>
        {data.days.length?<CountBars rows={data.days.map(d=>({label:d.day,count:d.views}))}/>:<p>אין נתוני מדידה לתקופה.</p>}
      </CardContent></Card>
      <FormField label="פילוח מקורות ולחיצות לפי עמוד" htmlFor="stats-page"><select id="stats-page" className="w-full max-w-md rounded border bg-background p-2" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">כל העמודים</option>{data.pages.map(page=><option key={page.key} value={page.key}>{pageLabel(page)}</option>)}</select></FormField>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card><CardHeader><CardTitle>מקורות הגעה</CardTitle></CardHeader><CardContent><CountBars rows={bars(SOURCE_LABELS,chosen?.sources??data.sources)}/></CardContent></Card>
        <Card><CardHeader><CardTitle>לחיצות על כפתורים</CardTitle></CardHeader><CardContent><CountBars rows={bars(CTA_LABELS,chosen?.ctas??data.ctas)}/></CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle>לפי עמוד ומדריך</CardTitle></CardHeader><CardContent>
        <DataTable rows={data.pages} columns={columns} defaultSort="title" rowKey={r=>r.key}/>
      </CardContent></Card>
      <p className="text-sm text-muted-foreground">זמן קריאה: ממוצע זמן שבו מדריך היה בלשונית גלויה, מתוך המדידות שהתקבלו (מעוגל ומוגבל). מספר מדידות קריאה מוצג ליד מספר הצפיות; לא כל צפייה מסתיימת בשליחת מדידה. השלמה: מספר מדידות שבהן הגיעו לסמן סוף המדריך, חלקי מספר מדידות הקריאה. זה אינו אישור שהמדריך נקרא בפועל. מדידות סיום עשויות להיקלט ביום שאחרי הצפייה. לחיצה להרשמה אינה הרשמה שהושלמה. מקור לא מזוהה מסווג כישיר / לא ידוע או אתר אחר; ניווט פנימי מוצג בנפרד.</p>
    </>}
  </section>;
}
