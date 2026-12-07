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
export function sharingAccountInfo(raw=process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON){
 return {configuredEmail:configuredSharingEmail(raw)};
}
async function accessToken(){
  let credentials;
  try { credentials=JSON.parse(process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON||''); }
  catch { throw new Error('Google Sheets credentials are not configured'); }
  if(!credentials.client_email||!credentials.private_key) throw new Error('Google Sheets credentials are incomplete');
  const now=Math.floor(Date.now()/1000);
  const payload=base64({alg:'RS256',typ:'JWT'})+'.'+base64({iss:credentials.client_email,scope:'https://www.googleapis.com/auth/spreadsheets',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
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
  const metadata=await request(root+'?fields=sheets(properties(sheetId,title,gridProperties(columnCount)))',{headers});
  const tabs=(metadata.sheets||[]).map(s=>s.properties.title);
  if(!tab) return {tabs,columns:[],rows:[]};
  if(!tabs.includes(tab)) throw new Error('הלשונית אינה קיימת');
  const range="'"+tab.replace(/'/g,"''")+"'";
  const data=await request(root+'/values/'+encodeURIComponent(range)+'?valueRenderOption=FORMATTED_VALUE',{headers});
  const [raw=[],...rows]=data.values||[];
  const columns=raw.map(x=>String(x).trim());
  const properties=metadata.sheets.find(s=>s.properties.title===tab).properties;
  const width=Math.max(raw.length,...rows.map(r=>r.length));
  if(new Set(columns.filter(Boolean)).size!==columns.filter(Boolean).length) throw new Error('שמות העמודות חייבים להיות ייחודיים');
  return {tabs,columns,width,properties,rows:rows.map(row=>Object.fromEntries(columns.filter(Boolean).map(c=>[c,String(row[columns.indexOf(c)]??'').trim()])))};
}

export const OWNED_ID='CardSchoolRegistrationId';
export const validRegistrationId=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const a1Column=n=>{let result='';for(n++;n>0;n=Math.floor((n-1)/26))result=String.fromCharCode(65+(n-1)%26)+result;return result;};
const rangeFor=(tab,col,row)=>"'"+tab.replace(/'/g,"''")+"'!"+a1Column(col)+row;
async function writeValues(id,data){
 const token=await accessToken();
 try{
  return await request('https://sheets.googleapis.com/v4/spreadsheets/'+spreadsheetId(id)+'/values:batchUpdate',{
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({valueInputOption:'RAW',data})
  });
 }catch(e){const error=new Error('נדרשת הרשאת עריכה בגיליון ובעמודת המזהה של CardSchool');error.code='SHEET_WRITE_FAILED';throw error;}
}
// Writing the owned header (including an existing identical value) checks actual edit rights.
export async function ensureOwnedColumn(id,tab){
 if(!tab)throw new Error('יש לבחור לשונית');
 let sheet=await readSheet(id,tab);
 let col=sheet.columns.indexOf(OWNED_ID);
 if(col<0){
  col=sheet.width;
  if(col>=sheet.properties.gridProperties.columnCount){
   const token=await accessToken();
   try{await request('https://sheets.googleapis.com/v4/spreadsheets/'+spreadsheetId(id)+':batchUpdate',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({requests:[{appendDimension:{sheetId:sheet.properties.sheetId,dimension:'COLUMNS',length:col-sheet.properties.gridProperties.columnCount+1}}]})
   });}catch{const e=new Error('נדרשת הרשאת עריכה בגיליון');e.code='SHEET_WRITE_FAILED';throw e;}
  }
 }
 await writeValues(id,[{range:rangeFor(tab,col,1),values:[[OWNED_ID]]}]);
 sheet=await readSheet(id,tab);
 if(sheet.columns.indexOf(OWNED_ID)!==col)throw new Error('עמודת המזהה השתנתה; יש לבדוק את הגיליון');
 return sheet;
}
const rowSnapshot=row=>JSON.stringify(Object.entries(row||{}).filter(([k])=>k!==OWNED_ID).sort(([a],[b])=>a.localeCompare(b)));
export function validateOwnedIds(rows){
 const seen=new Set();
 for(const row of rows){
  const id=row[OWNED_ID];
  if(!id)continue;
  if(!validRegistrationId(id)||seen.has(id.toLowerCase())){const error=new Error('מזהה CardSchool לא תקין או כפול בגיליון');error.code='SHEET_ID_CONFLICT';throw error;}
  seen.add(id.toLowerCase());
 }
}
// Sheets has no conditional cell-write API. Recheck before and after writing; operators
// must not sort/edit rows during ID assignment or sync. Never overwrite a nonblank ID.
export async function writeOwnedIds(id,tab,snapshot,assignments){
 if(!assignments.length)return snapshot;
 const before=await readSheet(id,tab),col=before.columns.indexOf(OWNED_ID);
 if(col<0||col!==snapshot.columns.indexOf(OWNED_ID))throw new Error('עמודת המזהה השתנתה');
 validateOwnedIds(before.rows);
 for(const {index,value} of assignments){
  if(!validRegistrationId(value)||!before.rows[index]||rowSnapshot(before.rows[index])!==rowSnapshot(snapshot.rows[index])||
    (before.rows[index][OWNED_ID]&&before.rows[index][OWNED_ID]!==value))throw new Error('שורות הגיליון השתנו; יש לבצע בדיקה מחדש');
 }
 await writeValues(id,assignments.map(({index,value})=>({range:rangeFor(tab,col,index+2),values:[[value]]})));
 const after=await readSheet(id,tab);validateOwnedIds(after.rows);
 for(const {index,value} of assignments){
  if(after.rows[index]?.[OWNED_ID]!==value||rowSnapshot(after.rows[index])!==rowSnapshot(snapshot.rows[index]))throw new Error('הגיליון השתנה במהלך הכתיבה; יש לבדוק ידנית לפני המשך');
 }
 return after;
}
