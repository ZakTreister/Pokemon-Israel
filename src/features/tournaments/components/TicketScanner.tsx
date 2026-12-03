import {useEffect,useRef,useState} from 'react';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';

type Detector={detect:(source:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
type DetectorConstructor=new(options:{formats:string[]})=>Detector;
const detector=()=> (window as unknown as {BarcodeDetector?:DetectorConstructor}).BarcodeDetector;
export default function TicketScanner({onClose,onScan}:{onClose:()=>void;onScan:(token:string)=>void}){
 const video=useRef<HTMLVideoElement|null>(null);
 const [code,setCode]=useState(''),[camera,setCamera]=useState(()=>!!detector()&&!!navigator.mediaDevices?.getUserMedia),[notice,setNotice]=useState('');
 const callback=useRef(onScan);
 useEffect(()=>{callback.current=onScan;},[onScan]);
 useEffect(()=>{
   if(!camera)return;
   let disposed=false,stream:MediaStream|null=null,frame=0;
   async function start(){
     const BarcodeDetector=detector();
     if(!BarcodeDetector||!navigator.mediaDevices?.getUserMedia){setNotice('סריקת מצלמה אינה נתמכת בדפדפן זה. אפשר להזין את הקוד ידנית או להשתמש בסורק חיצוני.');setCamera(false);return;}
     try{
       const scanner=new BarcodeDetector({formats:['qr_code']});
       stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
       if(disposed){stream.getTracks().forEach(t=>t.stop());return;}
       const element=video.current;
       if(!element)throw new Error('camera unavailable');
       element.srcObject=stream;await element.play();
       const scan=async()=>{
         if(disposed)return;
         try{
           if(element.readyState>=2){
             const values=await scanner.detect(element);
             if(disposed)return;
             const token=values.find(v=>/^CS:[A-F0-9]{32}$/i.test(v.rawValue))?.rawValue;
             if(token){setCamera(false);callback.current(token);return;}
           }
         }catch{if(!disposed){setNotice('הסריקה נכשלה. אפשר להזין קוד ידנית.');setCamera(false);}return;}
         if(!disposed)frame=requestAnimationFrame(()=>void scan());
       };
       frame=requestAnimationFrame(()=>void scan());
     }catch{if(!disposed){setNotice('לא ניתן להפעיל את המצלמה. בדקו הרשאות או הזינו קוד ידנית.');setCamera(false);}}
   }
   void start();
   return()=>{disposed=true;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());if(video.current)video.current.srcObject=null;};
 },[camera]);
 return <Modal title="סריקת כרטיס כניסה" onClose={onClose}>
 <div className="space-y-3">
 <p>סרקו את ה-QR במייל או הזינו את הקוד שמופיע מתחתיו. הסריקה רק מסמנת הגעה של משתתף שכבר נרשם.</p>
 {notice&&<p role="status" className="text-sm">{notice}</p>}
 {camera&&<video ref={video} playsInline muted className="w-full rounded-md"/>}
 <Button variant="outline" onClick={()=>{setNotice('');setCamera(v=>!v);}}>{camera?'כבה מצלמה':'פתח מצלמה'}</Button>
 <form onSubmit={e=>{e.preventDefault();if(/^CS:[A-F0-9]{32}$/i.test(code.trim())){setCamera(false);onScan(code.trim());}}} className="space-y-2">
 <label className="block">קוד כרטיס<input autoFocus dir="ltr" autoComplete="off" value={code} onChange={e=>setCode(e.target.value)} className="w-full p-2 border rounded-md bg-background" placeholder="CS:…"/></label>
 <Button type="submit" disabled={!/^CS:[A-F0-9]{32}$/i.test(code.trim())}>סמן הגעה</Button>
 </form>
 </div></Modal>;
}
