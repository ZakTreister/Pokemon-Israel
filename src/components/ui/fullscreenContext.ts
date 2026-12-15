import { createContext, useContext, useEffect, useId, useRef } from 'react';
type Coordinator = { active:string|null; open:(id:string,native?:boolean)=>void; close:(id:string)=>void };
export const Context=createContext<Coordinator|null>(null);


export function useFullscreen(initial=false){
  const id=useId();
  const coordinator=useContext(Context);
  if(!coordinator)throw new Error('FullscreenScope is required');
  const {active,open,close}=coordinator;
  const full=active===id;
  const initialRef=useRef(initial);
  useEffect(()=>{
    if(initialRef.current)open(id,false);
    return()=>close(id);
  },[id,open,close]);
  return {full,toggle:()=>full?close(id):open(id)};
}
