import {createHash,createHmac} from 'node:crypto';
const hash=v=>createHash('sha256').update(v).digest('hex');
const hmac=(k,v)=>createHmac('sha256',k).update(v).digest();
export const validAddress=value=>typeof value==='string'&&value.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value);
export function signedSesRequest(payload,env=process.env,now=new Date()){
 const region=env.AWS_SES_REGION||'eu-west-1',from=env.AWS_SES_FROM_EMAIL;
 if(!/^([a-z]{2}-[a-z]+-\d)$/.test(region)||!validAddress(from)||!env.AWS_ACCESS_KEY_ID||!env.AWS_SECRET_ACCESS_KEY)throw new Error('SES_NOT_CONFIGURED');
 const host='email.'+region+'.amazonaws.com',path='/v2/email/outbound-emails';
 const body=JSON.stringify({...payload,FromEmailAddress:from});
 const date=now.toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8);
 const headers={'content-type':'application/json',host,'x-amz-date':date,'x-amz-content-sha256':hash(body)};
 if(env.AWS_SESSION_TOKEN)headers['x-amz-security-token']=env.AWS_SESSION_TOKEN;
 const keys=Object.keys(headers).sort(),signed=keys.join(';');
 const canonical=['POST',path,'',keys.map(k=>k+':'+headers[k].trim()+'\n').join(''),signed,hash(body)].join('\n');
 const scope=day+'/'+region+'/ses/aws4_request';
 const signingKey=hmac(hmac(hmac(hmac('AWS4'+env.AWS_SECRET_ACCESS_KEY,day),region),'ses'),'aws4_request');
 const signature=hmac(signingKey,['AWS4-HMAC-SHA256',date,scope,hash(canonical)].join('\n')).toString('hex');
 headers.authorization='AWS4-HMAC-SHA256 Credential='+env.AWS_ACCESS_KEY_ID+'/'+scope+', SignedHeaders='+signed+', Signature='+signature;
 return {url:'https://'+host+path,body,headers};
}
// SES v2 Simple content supports CID attachments; no external QR server and no address logging.
export async function sendEmail({to,subject,html,text,qr}){
 if(!validAddress(to)||typeof subject!=='string'||!subject.trim()||/[\r\n]/.test(subject)||subject.length>300)throw new Error('INVALID_EMAIL');
 const Simple={Subject:{Data:subject,Charset:'UTF-8'},Body:{Html:{Data:html,Charset:'UTF-8'},Text:{Data:text,Charset:'UTF-8'}}};
 if(qr)Simple.Attachments=[{RawContent:qr.toString('base64'),FileName:'ticket.png',ContentType:'image/png',ContentDisposition:'INLINE',ContentId:'cardschool-ticket',ContentTransferEncoding:'BASE64'}];
 const request=signedSesRequest({Destination:{ToAddresses:[to]},Content:{Simple}});
 let response;
 try{response=await fetch(request.url,{method:'POST',headers:request.headers,body:request.body,signal:AbortSignal.timeout(15000)});}
 catch{throw new Error('SES_UNCERTAIN');}
 if(!response.ok)throw new Error(response.status>=500?'SES_UNCERTAIN':response.status===429?'SES_THROTTLED':'SES_REJECTED');
 try{const data=await response.json();if(!data.MessageId)throw new Error();return data.MessageId;}catch{throw new Error('SES_UNCERTAIN');}
}
