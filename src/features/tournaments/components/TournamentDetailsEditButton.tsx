import {useState} from 'react';
import Button from '../../../components/ui/Button';
import {useToast} from '../../../components/ui/ToastProvider';
import api from '../../../services/api';
import {requestError} from '../../../utils/requestError';
import ClubTournamentEditDialog,{type EditableClubTournament} from './ClubTournamentEditDialog';
export default function TournamentDetailsEditButton({id,onSaved}:{id:string;onSaved:()=>void}){
 const [editing,setEditing]=useState<EditableClubTournament|null>(null);
 const [loading,setLoading]=useState(false);
 const {showToast}=useToast();
 const open=async()=>{
  if(loading)return;
  setLoading(true);
  try{const {data}=await api.get<EditableClubTournament>('/api/tournaments/management/'+id+'/details');setEditing(data);}
  catch(e){showToast(requestError(e),'error');}
  finally{setLoading(false);}
 };
 return <><Button variant="outline" disabled={loading} onClick={()=>void open()}>{loading?'טוען פרטים…':'ערוך פרטים'}</Button>
 {editing&&<ClubTournamentEditDialog key={editing.id} tournament={editing} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);showToast('פרטי הטורניר נשמרו','success');onSaved();}}/>}</>;
}
