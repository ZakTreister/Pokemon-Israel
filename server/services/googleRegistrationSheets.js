import { createSign, createHash } from 'node:crypto';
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
async function requestAccessToken(raw){
  let credentials;
  try { credentials=JSON.parse(raw); }
  catch { throw new Error('Google Sheets credentials are not configured'); }
  if(!credentials.client_email||!credentials.private_key) throw new Error('Google Sheets credentials are incomplete');
  const now=Math.floor(Date.now()/1000);
  const payload=base64({alg:'RS256',typ:'JWT'})+'.'+base64({iss:credentials.client_email,scope:'https://www.googleapis.com/auth/spreadsheets',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
  const signature=createSign('RSA-SHA256').update(payload).sign(credentials.private_key,'base64url');
  const data=await request('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:payload+'.'+signature})});
  if(typeof data.access_token!=='string'||!data.access_token)throw new Error('Google Sheets token missing');
  return data;
}
// Keep only the OAuth token, never sheet rows or contact data. Coalesce
// simultaneous requests and refresh before expiration, including credential changes.
export function createAccessTokenProvider(load,now=Date.now){
 let cached,pending;
 return async raw=>{
  const key=createHash('sha256').update(raw).digest('hex');
  if(cached?.key===key&&cached.expiresAt>now())return cached.token;
  if(pending?.key===key)return pending.promise;
  const start=now();
  const promise=Promise.resolve().then(()=>load(raw)).then(data=>{
   const ttl=Number(data.expires_in);
   if(pending?.promise===promise)cached={key,token:data.access_token,expiresAt:start+Math.max(0,(Number.isFinite(ttl)?ttl:0)*1000-60000)};
   return data.access_token;
  }).finally(()=>{if(pending?.promise===promise)pending=undefined;});
  pending={key,promise};
  return promise;
 };
}
const getAccessToken=createAccessTokenProvider(requestAccessToken);
const accessToken=()=>getAccessToken(process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON||'');
const metadataCache=new Map(), headerHints=new Map();
function remember(cache,key,value,ttl){
 cache.delete(key);
 cache.set(key,{value,expiresAt:Date.now()+ttl});
 if(cache.size>100)cache.delete(cache.keys().next().value);
}
function recall(cache,key){
 const entry=cache.get(key);
 if(!entry||entry.expiresAt<=Date.now()){cache.delete(key);return undefined;}
 return entry.value;
}
const sheetKey=(id,tab)=>JSON.stringify([spreadsheetId(id),tab]);
const normalizeColumns=raw=>{
 const columns=raw.map(x=>String(x??'').trim());
 if(new Set(columns.filter(Boolean)).size!==columns.filter(Boolean).length)throw new Error('שמות העמודות חייבים להיות ייחודיים');
 return columns;
};
function rememberHeader(id,tab,columns){
 remember(headerHints,sheetKey(id,tab),columns.indexOf(OWNED_ID),5*60*1000);
}
export function spreadsheetId(input) {
  const match=String(input||'').trim().match(/^(?:https:\/\/docs\.google\.com\/spreadsheets\/d\/)?([A-Za-z0-9_-]{20,})(?:\/[^\s]*)?$/);
  if(!match) throw new Error('כתובת Google Sheets לא תקינה');
  return match[1];
}
export async function readSheet(id, tab, {cacheMetadata=false}={}){
  const token=await accessToken();
  const key=spreadsheetId(id);
  const root='https://sheets.googleapis.com/v4/spreadsheets/'+key;
  const headers={Authorization:'Bearer '+token};
  // Mutation/inspection paths retain fresh metadata; only explicit read-only
  // callers may reuse it briefly. No metadata cache can authorize a write.
  let metadata=cacheMetadata?recall(metadataCache,key):undefined;
  if(!metadata||(tab&&!metadata.sheets?.some(s=>s.properties.title===tab))){
   metadata=await request(root+'?fields=sheets(properties(sheetId,title,gridProperties(columnCount)))',{headers});
   remember(metadataCache,key,metadata,60000);
  }
  const tabs=(metadata.sheets||[]).map(s=>s.properties.title);
  if(!tab) return {tabs,columns:[],rows:[]};
  if(!tabs.includes(tab)) throw new Error('הלשונית אינה קיימת');
  const range="'"+tab.replace(/'/g,"''")+"'";
  const data=await request(root+'/values/'+encodeURIComponent(range)+'?valueRenderOption=FORMATTED_VALUE',{headers});
  const [raw=[],...rows]=data.values||[];
  const columns=normalizeColumns(raw);
  rememberHeader(id,tab,columns);
  const properties=metadata.sheets.find(s=>s.properties.title===tab).properties;
  const width=Math.max(raw.length,...rows.map(r=>r.length));
  return {tabs,columns,width,properties,rows:rows.map(row=>Object.fromEntries(columns.flatMap((c,i)=>c?[[c,String(row[i]??'').trim()]]:[])))};
}

export const OWNED_ID='CardSchoolRegistrationId';
export const validRegistrationId=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const a1Column=n=>{let result='';for(n++;n>0;n=Math.floor((n-1)/26))result=String.fromCharCode(65+(n-1)%26)+result;return result;};
const rangeFor=(tab,col,row)=>"'"+tab.replace(/'/g,"''")+"'!"+a1Column(col)+row;
// A targeted read never needs spreadsheet metadata. Header and ID reads use
// live values; the only cached hint is the ID column's position.
async function readRanges(id,ranges){
 const token=await accessToken();
 const params=new URLSearchParams({valueRenderOption:'FORMATTED_VALUE',majorDimension:'ROWS'});
 for(const range of ranges)params.append('ranges',range);
 const root='https://sheets.googleapis.com/v4/spreadsheets/'+spreadsheetId(id);
 const data=await request(root+'/values:batchGet?'+params,{headers:{Authorization:'Bearer '+token}});
 if(!Array.isArray(data.valueRanges)||data.valueRanges.length!==ranges.length)throw new Error('תשובת הגיליון אינה מלאה');
 return data.valueRanges.map(range=>range.values||[]);
}
const sameColumns=(a,b)=>a.length===b.length&&a.every((value,i)=>value===b[i]);
const rowChanged=()=>Object.assign(new Error('שורות או עמודות הגיליון השתנו במהלך הקריאה; יש לנסות שוב'),{code:'SHEET_ROW_CHANGED'});
function findSourceRow(ids,sourceKey){
 const rows=ids.map(row=>({[OWNED_ID]:String(row[0]??'').trim()}));
 validateOwnedIds(rows);
 const index=rows.findIndex(row=>row[OWNED_ID]===sourceKey);
 return index<0?null:index+2;
}
export async function readRegistrationSourceRow(id,tab,sourceKey,{read=readRanges}={}){
 if(!validRegistrationId(sourceKey))throw new Error('מזהה הרשמה אינו תקין');
 if(!tab)throw new Error('יש לבחור לשונית');
 const key=sheetKey(id,tab),prefix="'"+tab.replace(/'/g,"''")+"'!";
 const headerRange=prefix+'1:1';
 const idRange=col=>prefix+a1Column(col)+'2:'+a1Column(col);
 for(let attempt=0;attempt<2;attempt++){
  let col=recall(headerHints,key);
  let header,ids;
  if(col>=0){
   [header,ids]=await read(id,[headerRange,idRange(col)]);
  }else{
   [header]=await read(id,[headerRange]);
  }
  let columns=normalizeColumns(header[0]||[]);
  const currentCol=columns.indexOf(OWNED_ID);
  rememberHeader(id,tab,columns);
  if(currentCol<0)return {columns,rows:[]};
  if(col!==currentCol||!ids){
   col=currentCol;
   [header,ids]=await read(id,[headerRange,idRange(col)]);
   columns=normalizeColumns(header[0]||[]);
   rememberHeader(id,tab,columns);
   if(columns.indexOf(OWNED_ID)!==col)continue;
  }
  const rowNumber=findSourceRow(ids,sourceKey);
  if(rowNumber===null)return {columns,rows:[]};
  // Recheck all IDs and header in the same batch as the selected row. If
  // sorting or column edits moved the record, retry rather than sending to
  // an unverified recipient. Sheets offers no transactional read guarantee.
  const [finalHeader,finalIds,data]=await read(id,[headerRange,idRange(col),prefix+rowNumber+':'+rowNumber]);
  const finalColumns=normalizeColumns(finalHeader[0]||[]);
  rememberHeader(id,tab,finalColumns);
  if(!sameColumns(columns,finalColumns))continue;
  if(findSourceRow(finalIds,sourceKey)!==rowNumber)continue;
  const row=Object.fromEntries(finalColumns.flatMap((c,i)=>c?[[c,String(data[0]?.[i]??'').trim()]]:[]));
  if(row[OWNED_ID]!==sourceKey)continue;
  return {columns:finalColumns,rows:[row]};
 }
 throw rowChanged();
}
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
