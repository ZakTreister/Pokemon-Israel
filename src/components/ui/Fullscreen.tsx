import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Maximize, Minimize } from 'lucide-react';
import Button from './Button';

type Surface = { id:string; native:boolean };
type Coordinator = { active:string|null; open:(id:string,native?:boolean)=>void; close:(id:string)=>void };
const Context=createContext<Coordinator|null>(null);

export function FullscreenProvider({children}:{children:ReactNode}){
  const [surface,setSurface]=useState<Surface|null>(null);
  const current=useRef<Surface|null>(null);
  const generation=useRef(0);
  const assign=useCallback((next:Surface|null)=>{current.current=next;setSurface(next);},[]);
  const close=useCallback((id:string)=>{
    if(current.current?.id!==id)return;
    ++generation.current;
    assign(null);
    if(document.fullscreenElement===document.documentElement)void document.exitFullscreen?.().catch(()=>{});
  },[assign]);
  const open=useCallback((id:string,native=true)=>{
    ++generation.current;
    const alreadyNative=document.fullscreenElement===document.documentElement;
    assign({id,native:alreadyNative});
    if(!native||alreadyNative||!document.documentElement.requestFullscreen)return;
    void document.documentElement.requestFullscreen().then(()=>{
      if(current.current&&document.fullscreenElement===document.documentElement)assign({id:current.current.id,native:true});
      else if(!current.current&&document.fullscreenElement===document.documentElement)void document.exitFullscreen?.().catch(()=>{});
    }).catch(()=>{/* fixed viewport is the fallback */});
  },[assign]);
  useEffect(()=>{
    if(typeof document==='undefined')return;
    const changed=()=>{
      if(current.current?.native&&document.fullscreenElement!==document.documentElement){
        ++generation.current;assign(null);
      }
    };
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&current.current&&!current.current.native)close(current.current.id);};
    document.addEventListener('fullscreenchange',changed);
    document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('fullscreenchange',changed);document.removeEventListener('keydown',escape);};
  },[assign,close]);
  const active=surface?.id??null;
  const presenting=active!==null;
  useEffect(()=>{
    if(!presenting||typeof document==='undefined')return;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return()=>{document.body.style.overflow=previous;};
  },[presenting]);
  const value=useMemo(()=>({active,open,close}),[active,open,close]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function FullscreenScope({children}:{children:ReactNode}){
  const existing=useContext(Context);
  return existing?<>{children}</>:<FullscreenProvider>{children}</FullscreenProvider>;
}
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
export function FullscreenButton({full,onToggle,label,exitLabel,disabled=false}:{full:boolean;onToggle:()=>void;label:string;exitLabel:string;disabled?:boolean}){
  return <Button type="button" size="icon" contextual variant="outline" className="shrink-0 bg-card"
    disabled={disabled} title={full?exitLabel:label} aria-label={full?exitLabel:label} aria-pressed={full} onClick={onToggle}>
    {full?<Minimize size={20} aria-hidden="true"/>:<Maximize size={20} aria-hidden="true"/>}
  </Button>;
}
