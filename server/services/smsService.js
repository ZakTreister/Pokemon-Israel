import {createHash,createHmac} from 'node:crypto';
const hash=v=>createHash('sha256').update(v).digest('hex');
const hmac=(k,v)=>createHmac('sha256',k).update(v).digest();
export const DEFAULT_SMS_TEMPLATE='כרטיס הכניסה של {{playerName}} לטורניר: {{ticketUrl}}';
export const smsVariables=['playerName','tournamentName','tournamentDate','tournamentLocation','ticketUrl'];
export function normalizePhone(input){
 const raw=String(input??'').trim();
 if(!raw||/[^0-9+()\s.-]/.test(raw))return null;
 let phone=raw.replace(/[()\s.-]/g,'');
 if(phone.startsWith('00'))phone='+'+phone.slice(2);
 if(/^9725\d{8}$/.test(phone))phone='+'+phone;
 if(/^05\d{8}$/.test(phone))phone='+972'+phone.slice(1);
 if(/^5\d{8}$/.test(phone))phone='+972'+phone;
 return /^\+[1-9]\d{7,14}$/.test(phone)&&(!phone.startsWith('+972')||/^\+9725\d{8}$/.test(phone))?phone:null;
}
export function validateSmsTemplate(value=''){
 const body=String(value||DEFAULT_SMS_TEMPLATE).trim();
 if(!body||body.length>500||!body.includes('{{ticketUrl}}')||[...body.matchAll(/\{\{(\w+)\}\}/g)].some(m=>!smsVariables.includes(m[1])))throw new Error('תבנית SMS חייבת לכלול קישור לכרטיס ומשתנים מוכרים');
 return body;
}
export function validateSmsSender(value=''){
 const sender=String(value||'').trim();
 if(sender&&!/^[a-zA-Z0-9_:/+\-]{1,256}$/.test(sender))throw new Error('מזהה שולח SMS לא תקין');
 return sender;
}
export function renderSms(template,values){
 const body=validateSmsTemplate(template).replace(/\{\{(\w+)\}\}/g,(_,k)=>String(values[k]??''));
 if(body.length>1600||!body.includes(values.ticketUrl))throw new Error('תוכן SMS לא תקין');
 return body;
}
export class SmsSendError extends Error{constructor(code){super(code);this.code=code;}}
// Shared AWS credentials alone (e.g. for SES) must never enable SMS.
export function smsConfigured(env=process.env){
 const region=(env.AWS_SMS_REGION||'eu-west-1').trim();
 const access=(env.AWS_ACCESS_KEY_ID||'').trim(),secret=(env.AWS_SECRET_ACCESS_KEY||'').trim();
 const maxPrice=env.AWS_SMS_MAX_PRICE||'0.50';
 try{return !!(access&&secret&&validateSmsSender(env.AWS_SMS_ORIGINATION_ID||'')&&/^([a-z]{2}-[a-z]+-\d)$/.test(region)&&/^\d{0,2}\.\d{1,5}$/.test(maxPrice));}catch{return false;}
}
export function assertSmsConfigured(){if(!smsConfigured())throw new SmsSendError('SMS_NOT_CONFIGURED');}
export function signedSmsRequest({to,message,senderId,dryRun=false},env=process.env,now=new Date()){
 const region=(env.AWS_SMS_REGION||'eu-west-1').trim(),access=(env.AWS_ACCESS_KEY_ID||'').trim(),secret=(env.AWS_SECRET_ACCESS_KEY||'').trim();
 const origination=validateSmsSender(senderId||env.AWS_SMS_ORIGINATION_ID||'');
 const maxPrice=env.AWS_SMS_MAX_PRICE||'0.50';
 if(!/^([a-z]{2}-[a-z]+-\d)$/.test(region)||!access||!secret||!origination||!/^\d{0,2}\.\d{1,5}$/.test(maxPrice))throw new SmsSendError('SMS_NOT_CONFIGURED');
 if(!normalizePhone(to)||typeof message!=='string'||!message.trim()||message.length>1600)throw new SmsSendError('SMS_INVALID');
 const host='sms-voice.'+region+'.amazonaws.com',date=now.toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8);
 const body=JSON.stringify({DestinationPhoneNumber:normalizePhone(to),OriginationIdentity:origination,MessageBody:message,MessageType:'TRANSACTIONAL',MaxPrice:maxPrice,DryRun:!!dryRun,...(env.AWS_SMS_CONFIGURATION_SET?{ConfigurationSetName:env.AWS_SMS_CONFIGURATION_SET}:{})});
 const headers={'content-type':'application/x-amz-json-1.0',host,'x-amz-target':'PinpointSMSVoiceV2.SendTextMessage','x-amz-date':date,'x-amz-content-sha256':hash(body)};
 if(env.AWS_SESSION_TOKEN)headers['x-amz-security-token']=env.AWS_SESSION_TOKEN.trim();
 const keys=Object.keys(headers).sort(),signed=keys.join(';');
 const canonical=['POST','/','',keys.map(k=>k+':'+headers[k].trim()+'\n').join(''),signed,hash(body)].join('\n');
 const scope=day+'/'+region+'/sms-voice/aws4_request';
 const signingKey=hmac(hmac(hmac(hmac('AWS4'+secret,day),region),'sms-voice'),'aws4_request');
 const signature=hmac(signingKey,['AWS4-HMAC-SHA256',date,scope,hash(canonical)].join('\n')).toString('hex');
 headers.authorization='AWS4-HMAC-SHA256 Credential='+access+'/'+scope+', SignedHeaders='+signed+', Signature='+signature;
 return {url:'https://'+host+'/',headers,body};
}
export async function sendSms(options){
 assertSmsConfigured();
 const req=signedSmsRequest(options);
 let response;
 try{response=await fetch(req.url,{method:'POST',headers:req.headers,body:req.body,signal:AbortSignal.timeout(15000)});}
 catch{throw new SmsSendError('SMS_UNCERTAIN');}
 if(!response.ok)throw new SmsSendError(response.status>=500?'SMS_UNCERTAIN':response.status===403||response.status===401?'SMS_ACCESS_DENIED':response.status===429?'SMS_THROTTLED':'SMS_REJECTED');
 try{const data=await response.json();if(!data.MessageId&&!options.dryRun)throw Error();return data.MessageId||'dry-run';}catch{throw new SmsSendError('SMS_UNCERTAIN');}
}
