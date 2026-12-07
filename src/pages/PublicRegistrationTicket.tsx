import {useEffect,useState} from 'react';
import api from '../services/api';
type Ticket={playerName:string;tournamentName:string;tournamentDate:string;tournamentLocation:string;doorsOpenTime:string;gamesStartTime:string;estimatedEndTime:string;qr:string};
export default function PublicRegistrationTicket(){
 const [ticket,setTicket]=useState<Ticket|null>(null),[loading,setLoading]=useState(true),[demo,setDemo]=useState(false);
 useEffect(()=>{
  const token=window.location.hash.slice(1);
  if(token==='demo'){setDemo(true);setLoading(false);return;}
  if(!/^[a-f0-9]{32}$/.test(token)){setLoading(false);return;}
  let active=true;
  void api.post<Ticket>('/api/registration-tickets/view',{token}).then(({data})=>{if(active)setTicket(data);}).catch(()=>{}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[]);
 return <main dir="rtl" className="max-w-md mx-auto p-4">
  <div className="rounded-2xl border bg-background p-6 text-center space-y-4 shadow-sm">
   <h1 className="font-bold text-2xl">CardSchool IL</h1><h2 className="text-xl font-bold">כרטיס כניסה דיגיטלי</h2>
   {loading?<p role="status">טוען כרטיס...</p>:demo?<p>כרטיס דוגמה בלבד – אינו מאפשר כניסה לטורניר.</p>:ticket?<>
    <p className="font-bold text-xl">{ticket.playerName}</p><p>{ticket.tournamentName}</p><p>{ticket.tournamentLocation} · {ticket.tournamentDate}</p>
    <div className="text-sm space-y-1">{ticket.doorsOpenTime&&<p>פתיחת דלתות: {ticket.doorsOpenTime}</p>}{ticket.gamesStartTime&&<p>תחילת משחקים: {ticket.gamesStartTime}</p>}{ticket.estimatedEndTime&&<p>סיום משוער: {ticket.estimatedEndTime}</p>}</div>
    <img className="w-64 h-64 mx-auto bg-white" src={ticket.qr} alt="קוד QR לכרטיס כניסה"/>
    <p className="font-semibold">הציגו את הקוד לשופט בכניסה</p>
   </>:<p role="alert">הכרטיס אינו זמין. פנו לצוות קארדסקול לבירור.</p>}
  </div>
 </main>;
}
