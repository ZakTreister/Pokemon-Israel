import {useEffect,useRef,useState} from 'react';
import jsQR from 'jsqr';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';

type CameraCapabilities = MediaTrackCapabilities & {
  focusMode?: string[];
  zoom?: {min:number;max:number};
};
type CameraConstraintSet = MediaTrackConstraintSet & {focusMode?:string;zoom?:number};

// Camera controls are optional: unsupported hardware or denied zoom must not prevent scanning.
async function configureScannerCamera(track:MediaStreamTrack|undefined){
  if(!track?.getCapabilities||!track.applyConstraints)return;
  try{
    const capabilities=track.getCapabilities() as CameraCapabilities;
    const advanced:CameraConstraintSet[]=[];
    if(capabilities.focusMode?.includes('continuous'))advanced.push({focusMode:'continuous'});
    const zoom=capabilities.zoom;
    if(zoom&&Number.isFinite(zoom.min)&&Number.isFinite(zoom.max)&&zoom.min<=zoom.max){
      advanced.push({zoom:Math.min(zoom.max,Math.max(zoom.min,1))});
    }
    if(advanced.length){
      const current=track.getConstraints();
      await track.applyConstraints({...current,advanced:[...(current.advanced??[]),...advanced]});
    }
  }catch{
    // Keep the working camera stream with its default settings.
  }
}

const ticketPattern=/^CS:[A-F0-9]{32}$/i;
const ticketToken=(value:string)=>ticketPattern.test(value.trim())?value.trim().toUpperCase():null;
export default function TicketScanner({onClose,onScan}:{onClose:()=>void;onScan:(token:string)=>void}){
 const video=useRef<HTMLVideoElement|null>(null);
 const manualInput=useRef<HTMLInputElement|null>(null);
 const [code,setCode]=useState(''),[camera,setCamera]=useState(()=>!!navigator.mediaDevices?.getUserMedia),[notice,setNotice]=useState('');
 const callback=useRef(onScan);
 const delivered=useRef(false);
 useEffect(()=>{callback.current=onScan;},[onScan]);
 const submit=(value:string)=>{
   const token=ticketToken(value);
   if(!token||delivered.current)return;
   delivered.current=true;
   manualInput.current?.blur();
   setCamera(false);callback.current(token);
 };
 useEffect(()=>{
   if(!camera)return;
   let disposed=false,stream:MediaStream|null=null,frame=0;
   let element:HTMLVideoElement|null=null;
   const canvas=document.createElement('canvas');
   const context=canvas.getContext('2d',{willReadFrequently:true});
   let lastScan=-Infinity,lastForeignNotice=-Infinity,scanCount=0;
   const stop=()=>{stream?.getTracks().forEach(t=>t.stop());if(element)element.srcObject=null;};
   async function start(){
     if(!navigator.mediaDevices?.getUserMedia||!context){setNotice('סריקת מצלמה אינה זמינה בדפדפן זה. אפשר להזין את הקוד ידנית.');setCamera(false);return;}
     try{
       stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
       if(disposed){stop();return;}
       element=video.current;
       if(!element)throw new Error('camera unavailable');
       element.srcObject=stream;await element.play();
       if(disposed)return;
       await configureScannerCamera(stream.getVideoTracks()[0]);
       if(disposed)return;
       setNotice('כוונו את המצלמה לקוד ה-QR בכרטיס הכניסה.');
       const scan=(now:number)=>{
         if(disposed||delivered.current)return;
         if(now-lastScan>=150&&element&&context&&element.readyState>=2&&element.videoWidth>0&&element.videoHeight>0){
           lastScan=now;
           try{
             // Decode actual video pixels locally; no dependence on BarcodeDetector or network.
             const scale=Math.min(1,960/Math.max(element.videoWidth,element.videoHeight));
             const width=Math.max(1,Math.round(element.videoWidth*scale)),height=Math.max(1,Math.round(element.videoHeight*scale));
             if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
             context.drawImage(element,0,0,width,height);
             // Prefer the normal black-on-white ticket; periodically retain inverted-code compatibility.
             const result=jsQR(context.getImageData(0,0,width,height).data,width,height,{inversionAttempts:++scanCount%5===0?'attemptBoth':'dontInvert'});
             if(result){
               const token=ticketToken(result.data);
               if(token){delivered.current=true;stop();setCamera(false);callback.current(token);return;}
               if(now-lastForeignNotice>2000){lastForeignNotice=now;setNotice('זוהה QR שאינו כרטיס כניסה של קארדסקול. נסו שוב עם הכרטיס הנכון.');}
             }
           }catch{
             // A transient unreadable video frame must not end the scanning session.
           }
         }
         frame=requestAnimationFrame(scan);
       };
       frame=requestAnimationFrame(scan);
     }catch{if(!disposed){stop();setNotice('לא ניתן להפעיל את המצלמה. בדקו הרשאות או הזינו קוד ידנית.');setCamera(false);}}
   }
   void start();
   return()=>{disposed=true;cancelAnimationFrame(frame);stop();};
 },[camera]);
 return <Modal title="סריקת כרטיס כניסה" onClose={onClose}>
 <div className="space-y-3">
 <p>סרקו את ה-QR במייל או הזינו את הקוד שמופיע מתחתיו. הסריקה רק מסמנת הגעה של משתתף שכבר נרשם.</p>
 {notice&&<p role="status" className="text-sm">{notice}</p>}
 {camera&&<video ref={video} autoPlay playsInline muted className="w-full rounded-md"/>}
 <Button variant="outline" onClick={()=>{manualInput.current?.blur();setNotice('');setCamera(v=>!v);}}>{camera?'כבה מצלמה':'פתח מצלמה'}</Button>
 <form onSubmit={e=>{e.preventDefault();submit(code);}} className="space-y-2">
 <label className="block">קוד כרטיס<input ref={manualInput} dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} value={code} onChange={e=>setCode(e.target.value)} className="w-full p-2 border rounded-md bg-background" placeholder="CS:…"/></label>
 <Button type="submit" disabled={!ticketToken(code)}>סמן הגעה</Button>
 </form>
 </div></Modal>;
}
