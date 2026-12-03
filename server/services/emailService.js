import {createHash,createHmac} from 'node:crypto';
const hash=v=>createHash('sha256').update(v).digest('hex');
const hmac=(k,v)=>createHmac('sha256',k).update(v).digest();
export const validAddress=value=>typeof value==='string'&&value.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value);
export const DEFAULT_SENDER_NAME='CardSchool';
export function validateSenderName(value=''){
 if(typeof value!=='string'||value.length>100||/[\u0000-\u001f\u007f-\u009f]/u.test(value))throw new Error('שם השולח אינו תקין');
 return value.trim();
}
export function formatSenderAddress(address,name){
 const value=validateSenderName(name)||DEFAULT_SENDER_NAME;
 // RFC 2047 words are at most 75 characters. Split only at Unicode code point boundaries.
 if(/^[\x20-\x7e]+$/.test(value)&&!value.includes('=?')){
   return '"'+value.replace(/["\\]/g,'\\export class EmailSendError')+'" <'+address+'>';
 }
 const chunks=[];let chunk='';
 for(const char of value){
   if(Buffer.byteLength(chunk+char,'utf8')>45){chunks.push(chunk);chunk='';}
   chunk+=char;
 }
 if(chunk)chunks.push(chunk);
 return chunks.map(part=>'=?UTF-8?B?'+Buffer.from(part,'utf8').toString('base64')+'?=').join(' ')+' <'+address+'>';
}
export class EmailSendError extends Error {
 constructor(code,detail=''){super(code);this.code=code;this.detail=detail;}
}
export function emailErrorDescription(error){
 const messages={
   SES_NOT_CONFIGURED:'חסרה הגדרת SES בשרת או שהיא אינה תקינה',
   INVALID_EMAIL:'כתובת הנמען או נושא המייל אינם תקינים',
   SES_ACCESS_DENIED:'AWS דחתה את הרשאת השליחה. בדקו ses:SendEmail עבור משתמש ה-IAM של השרת והדומיין באזור אירלנד.',
   SES_INVALID_CREDENTIALS:'AWS דחתה את פרטי ההתחברות של השרת. בדקו את מפתחות AWS ותוקף Session Token אם קיים.',
   SES_SIGNATURE:'AWS דחתה את חתימת הבקשה. בדקו את מפתחות הגישה ושעון השרת.',
   SES_IDENTITY:'כתובת או דומיין אינם מאומתים ב-SES באזור השליחה, או שהחשבון עדיין מוגבל ל-Sandbox.',
   SES_MAIL_FROM:'דומיין MAIL FROM אינו מאומת. בדקו את הגדרות ה-DNS של SES.',
   SES_PAUSED:'יכולת השליחה בחשבון SES מושבתת או מוגבלת.',
   SES_THROTTLED:'חריגה ממגבלת קצב או מכסת השליחה של SES.',
   SES_CONTENT:'SES דחתה את תוכן המייל או הקובץ המצורף.',
   SES_REJECTED:'SES דחתה את הבקשה לשליחת המייל.',
   SES_UNCERTAIN:'לא התקבל אישור חד-משמעי מ-SES. יש לבדוק אם המייל התקבל לפני ניסיון חוזר.',
 };
 if(!(error instanceof EmailSendError))return null;
 const message=messages[error.code]||messages.SES_REJECTED;
 return message+(error.detail?' ('+error.detail+')':'')+' ['+error.code+']';
}
// Classify AWS responses without exposing request bodies, addresses, ARNs or signatures.
export function classifySesFailure(status,awsType='',awsMessage=''){
 const type=String(awsType).split('#').pop().split(':')[0];
 const message=String(awsMessage);
 if(status>=500)return new EmailSendError('SES_UNCERTAIN');
 if(status===429||/Throttl|TooManyRequests|LimitExceeded/i.test(type)||/quota exceeded|maximum sending rate/i.test(message))return new EmailSendError('SES_THROTTLED');
 if(/SignatureDoesNotMatch|InvalidSignature|RequestExpired|IncompleteSignature/i.test(type)||/signature.*(does not match|invalid|expired)/i.test(message))return new EmailSendError('SES_SIGNATURE');
 if(/InvalidClientTokenId|UnrecognizedClient|ExpiredToken|InvalidAccessKeyId|MissingAuthenticationToken/i.test(type)||/security token.*(invalid|expired)/i.test(message))return new EmailSendError('SES_INVALID_CREDENTIALS');
 if(status===401||status===403||/AccessDenied|NotAuthorized|Unauthorized/i.test(type))return new EmailSendError('SES_ACCESS_DENIED');
 if(/MailFromDomainNotVerified/i.test(type))return new EmailSendError('SES_MAIL_FROM');
 if(/SendingPaused|AccountSuspended/i.test(type))return new EmailSendError('SES_PAUSED');
 if(/not verified|verification failed|sandbox/i.test(message))return new EmailSendError('SES_IDENTITY');
 if(/MessageRejected|BadRequest|ValidationException/i.test(type))return new EmailSendError('SES_CONTENT');
 return new EmailSendError('SES_REJECTED','HTTP '+status);
}
export function signedSesRequest(payload,env=process.env,now=new Date(),senderName){
 const region=(env.AWS_SES_REGION||'eu-west-1').trim(),from=(env.AWS_SES_FROM_EMAIL||'').trim();
 const accessKey=(env.AWS_ACCESS_KEY_ID||'').trim(),secret=(env.AWS_SECRET_ACCESS_KEY||'').trim(),sessionToken=(env.AWS_SESSION_TOKEN||'').trim();
 const missing=[];
 if(!/^([a-z]{2}-[a-z]+-\d)$/.test(region))missing.push('AWS_SES_REGION');
 if(!validAddress(from))missing.push('AWS_SES_FROM_EMAIL');
 if(!accessKey)missing.push('AWS_ACCESS_KEY_ID');
 if(!secret)missing.push('AWS_SECRET_ACCESS_KEY');
 if(missing.length)throw new EmailSendError('SES_NOT_CONFIGURED',missing.join(', '));
 const host='email.'+region+'.amazonaws.com',path='/v2/email/outbound-emails';
 const body=JSON.stringify({...payload,FromEmailAddress:senderName===undefined?from:formatSenderAddress(from,senderName)});
 const date=now.toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8);
 const headers={'content-type':'application/json',host,'x-amz-date':date,'x-amz-content-sha256':hash(body)};
 if(sessionToken)headers['x-amz-security-token']=sessionToken;
 const keys=Object.keys(headers).sort(),signed=keys.join(';');
 const canonical=['POST',path,'',keys.map(k=>k+':'+headers[k].trim()+'\n').join(''),signed,hash(body)].join('\n');
 const scope=day+'/'+region+'/ses/aws4_request';
 const signingKey=hmac(hmac(hmac(hmac('AWS4'+secret,day),region),'ses'),'aws4_request');
 const signature=hmac(signingKey,['AWS4-HMAC-SHA256',date,scope,hash(canonical)].join('\n')).toString('hex');
 headers.authorization='AWS4-HMAC-SHA256 Credential='+accessKey+'/'+scope+', SignedHeaders='+signed+', Signature='+signature;
 return {url:'https://'+host+path,body,headers};
}
// SES v2 Simple content supports CID attachments; no external QR server and no address logging.
export async function sendEmail({to,subject,html,text,qr,senderName=DEFAULT_SENDER_NAME}){
 if(!validAddress(to)||typeof subject!=='string'||!subject.trim()||/[\r\n]/.test(subject)||subject.length>300)throw new EmailSendError('INVALID_EMAIL');
 const Simple={Subject:{Data:subject,Charset:'UTF-8'},Body:{Html:{Data:html,Charset:'UTF-8'},Text:{Data:text,Charset:'UTF-8'}}};
 if(qr)Simple.Attachments=[{RawContent:qr.toString('base64'),FileName:'ticket.png',ContentType:'image/png',ContentDisposition:'INLINE',ContentId:'cardschool-ticket',ContentTransferEncoding:'BASE64'}];
 const request=signedSesRequest({Destination:{ToAddresses:[to]},Content:{Simple}},process.env,new Date(),senderName);
 let response;
 try{response=await fetch(request.url,{method:'POST',headers:request.headers,body:request.body,signal:AbortSignal.timeout(15000)});}
 catch{throw new EmailSendError('SES_UNCERTAIN');}
 if(!response.ok){
   let data={};
   try{data=await response.json();}catch{/* non-JSON response */}
   throw classifySesFailure(response.status,response.headers.get('x-amzn-errortype')||data?.__type||data?.code||data?.Code||'',data?.message||data?.Message||'');
 }
 try{const data=await response.json();if(!data.MessageId)throw new Error();return data.MessageId;}catch{throw new EmailSendError('SES_UNCERTAIN');}
}
