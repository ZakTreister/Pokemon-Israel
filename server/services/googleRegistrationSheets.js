import { createSign } from 'node:crypto';
const base64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
async function request(url, options) {
  const response=await fetch(url,{...options,signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw new Error('Google Sheets connection failed ('+response.status+')');
  return response.json();
}
// Sharing metadata is deliberately separate from OAuth credentials.
export function validSharingEmail(value){
 return typeof value==='string'&&value.length<=254&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.gserviceaccount\.com$/i.test(value);
}
export function configuredSharingEmail(raw=process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON){
 try{
   const email=JSON.parse(raw||'').client_email;
   return validSharingEmail(email)?email:'';
 }catch{return '';}
}
export function sharingAccountInfo(savedEmail='',raw=process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON){
 return {savedEmail:validSharingEmail(savedEmail)?savedEmail:'',configuredEmail:configuredSharingEmail(raw)};
}
async function accessToken(){
  let credentials;
  try { credentials=JSON.parse(process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON||''); }
  catch { throw new Error('Google Sheets credentials are not configured'); }
  if(!credentials.client_email||!credentials.private_key) throw new Error('Google Sheets credentials are incomplete');
  const now=Math.floor(Date.now()/1000);
  const payload=base64({alg:'RS256',typ:'JWT'})+'.'+base64({iss:credentials.client_email,scope:'https://www.googleapis.com/auth/spreadsheets.readonly',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
  const signature=createSign('RSA-SHA256').update(payload).sign(credentials.private_key,'base64url');
  const data=await request('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:payload+'.'+signature})});
  return data.access_token;
}
export function spreadsheetId(input) {
  const match=String(input||'').trim().match(/^(?:https:\/\/docs\.google\.com\/spreadsheets\/d\/)?([A-Za-z0-9_-]{20,})(?:\/[^\s]*)?$/);
  if(!match) throw new Error('כתובת Google Sheets לא תקינה');
  return match[1];
}
export async function readSheet(id, tab) {
  const token=await accessToken();
  const root='https://sheets.googleapis.com/v4/spreadsheets/'+spreadsheetId(id);
  const headers={Authorization:'Bearer '+token};
  const metadata=await request(root+'?fields=sheets.properties.title',{headers});
  const tabs=(metadata.sheets||[]).map(s=>s.properties.title);
  if(!tab) return {tabs,columns:[],rows:[]};
  if(!tabs.includes(tab)) throw new Error('הלשונית אינה קיימת');
  const range="'"+tab.replace(/'/g,"''")+"'";
  const data=await request(root+'/values/'+encodeURIComponent(range)+'?valueRenderOption=FORMATTED_VALUE',{headers});
  const [raw=[],...rows]=data.values||[];
  const columns=raw.map(x=>String(x).trim());
  if(new Set(columns.filter(Boolean)).size!==columns.filter(Boolean).length) throw new Error('שמות העמודות חייבים להיות ייחודיים');
  return {tabs,columns,rows:rows.map(row=>Object.fromEntries(columns.filter(Boolean).map(c=>[c,String(row[columns.indexOf(c)]??'').trim()])))};
}
