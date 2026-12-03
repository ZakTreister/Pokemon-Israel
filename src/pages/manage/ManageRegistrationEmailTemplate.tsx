import {useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import api from '../../services/api';
import Button from '../../components/ui/Button';
import {Card} from '../../components/ui/Card';
import {requestError} from '../../utils/requestError';
import RegistrationEmailTemplateFields,{type EmailTemplate} from '../../features/registration/components/RegistrationEmailTemplateFields';
const endpoint='/api/registration-integrations/email-template';
export default function ManageRegistrationEmailTemplate(){
 const navigate=useNavigate();
 const [template,setTemplate]=useState<EmailTemplate|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>{let active=true;api.get<EmailTemplate>(endpoint).then(({data})=>{if(active)setTemplate(data);}).catch(e=>{if(active)setError(requestError(e));});return()=>{active=false;};},[]);
 const save=async(close:boolean)=>{if(!template||busy)return;setBusy(true);setError('');setMessage('');try{const {data}=await api.put<EmailTemplate>(endpoint,template);setTemplate(data);setMessage('התבנית נשמרה');if(close)navigate('/manage/integrations');}catch(e){setError(requestError(e));}finally{setBusy(false);}};
 const actions=()=> <div className="flex gap-2"><Button disabled={busy||!template} onClick={()=>void save(false)}>שמור</Button><Button disabled={busy||!template} variant="outline" onClick={()=>void save(true)}>שמור וסגור</Button></div>;
 return <div dir="rtl" className="space-y-4"><h2 className="text-2xl font-bold">תבנית מייל כללית לכרטיסי כניסה</h2><p>תבנית זו תשמש אינטגרציות ללא תבנית מותאמת.</p>{error&&<p role="alert" className="text-destructive">{error}</p>}{message&&<p role="status">{message}</p>}{actions()}{template?<Card className="p-4"><RegistrationEmailTemplateFields template={template} onChange={setTemplate} onBusyChange={setBusy}/></Card>:!error&&<p>טוען תבנית...</p>}{actions()}</div>;
}
