import { useState } from 'react';
import Button from '../../../components/ui/Button';
import api from '../../../services/api';
import { requestError } from '../../../utils/requestError';
import { useConfirm } from '../../../components/ui/ConfirmProvider';

const specPath='/api/openapi.json';
export default function ContentApiAccess({userId,suffix,onChanged,disabled=false}:{userId:string;suffix:string|null;onChanged:(value:string|null)=>void;disabled?:boolean}){
 const [token,setToken]=useState('');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const {showConfirm}=useConfirm();
 const specUrl=new URL(specPath,api.defaults.baseURL||window.location.origin).href;
 const instructions=['You are a content editor for CardSchool IL.','Read the OpenAPI specification at '+specUrl+' to discover supported operations and schemas.','Authenticate using Authorization: Bearer with the API token configured separately as a secret. Never share it or send it to external upload URLs.','Write Hebrew by default. Use only documented content operations. For uploads follow the presign, multipart POST, complete and attach workflow in the specification. Never invent tournament results or player information. Verify successful API responses before reporting completion.'].join('\n\n');
 const copy=async(value:string)=>{try{await navigator.clipboard.writeText(value);setMessage('הועתק');setError('');}catch{setError('לא ניתן להעתיק. נסו שוב.');}};
 const change=async(issue:boolean)=>{
  if(busy||disabled)return;
  if((!issue||suffix)&&!await showConfirm({title:issue?'הנפקת מפתח חדש':'ביטול מפתח',message:'המפתח הקודם יפסיק לעבוד מיד.',confirmText:issue?'הנפק':'בטל מפתח',variant:'destructive'}))return;
  setBusy(true);setError('');setMessage('');
  try{
   if(issue){const {data}=await api.post<{token:string;suffix:string}>('/api/users/'+userId+'/api-token');setToken(data.token);onChanged(data.suffix);}
   else{await api.delete('/api/users/'+userId+'/api-token');setToken('');onChanged(null);}
  }catch(e){setError(requestError(e));}finally{setBusy(false);}
 };
 return <section className="border rounded-lg p-3 space-y-3" aria-label="גישת API לסוכני AI">
  <h4 className="font-bold">גישת API לסוכני AI</h4>
  <p className="text-sm">מפתח נפרד לסוכן, המוגבל לעריכת תוכן בלבד.</p>
  <p className="text-sm">{suffix?'מפתח פעיל: ':'אין מפתח פעיל'}{suffix&&<code dir="ltr">cs_live_••••{suffix}</code>}</p>
  <div className="flex flex-wrap gap-2"><Button type="button" disabled={busy||disabled} onClick={()=>void change(true)}>{suffix?'הנפקת מפתח חדש':'יצירת מפתח'}</Button>{suffix&&<Button type="button" variant="destructive" disabled={busy||disabled} onClick={()=>void change(false)}>ביטול מפתח</Button>}</div>
  {token&&<div className="space-y-2 border rounded-md p-2"><p className="text-sm font-bold">המפתח המלא יוצג כאן פעם אחת בלבד. שמור אותו כסוד.</p><code dir="ltr" className="block break-all select-all">{token}</code><Button type="button" variant="outline" onClick={()=>void copy(token)}>העתק מפתח</Button><Button type="button" variant="ghost" onClick={()=>setToken('')}>הסתר מפתח</Button></div>}
  <div className="space-y-2"><p className="font-bold text-sm">מפרט OpenAPI</p><code dir="ltr" className="block break-all select-all">{specUrl}</code>
  <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={()=>void copy(specUrl)}>העתק כתובת</Button><Button asChild size="sm" variant="outline"><a href={specUrl} download="cardschool-openapi.json">הורד OpenAPI</a></Button></div>
  <p className="text-sm">הדבק את ההנחיות בסוכן והגדר את המפתח בנפרד כסוד.</p><Button type="button" variant="outline" onClick={()=>void copy(instructions)}>העתק הנחיות לסוכן AI</Button></div>
  {message&&<p role="status" className="text-sm">{message}</p>}{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 </section>;
}
