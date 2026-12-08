import type { ReactNode } from 'react';
import { FullscreenScope, FullscreenButton, useFullscreen } from '../ui/Fullscreen';
interface FullscreenPairingsProps { title:string; children:ReactNode; enabled?:boolean; backAction?:ReactNode }
function Surface({title,children,enabled=true,backAction}:FullscreenPairingsProps){
  const {full,toggle}=useFullscreen();
  if(!enabled)return <>{backAction&&<div className="mb-5">{backAction}</div>}{children}</>;
  return <div dir="rtl" aria-label={title} data-fullscreen={full}
    className={full?'group fixed inset-0 z-[45] h-dvh w-screen overflow-y-auto bg-background p-3 text-foreground sm:p-6':'group space-y-4'}>
    <div className={full?'sticky top-0 z-10 mb-4 flex items-center justify-between gap-3 rounded-lg border bg-background/95 p-2 shadow-sm':'flex items-center justify-between gap-2'}>
      {!full&&(backAction||<span aria-hidden="true"/>)}
      {full&&<h2 className="min-w-0 truncate text-lg font-bold sm:text-xl">{title}</h2>}
      <FullscreenButton full={full} onToggle={toggle} label="הגדל מסך ניהול טורניר" exitLabel="צמצם מסך ניהול טורניר"/>
    </div>
    <div className={full?'mx-auto max-w-[1600px] pb-6':''}>{children}</div>
  </div>;
}
export default function FullscreenPairings(props:FullscreenPairingsProps){
  return <FullscreenScope><Surface {...props}/></FullscreenScope>;
}
