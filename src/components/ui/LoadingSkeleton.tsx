type SkeletonProps = { label: string; className?: string; variant?: 'lines' | 'ranking' | 'story' | 'team' | 'hero'; count?: number };
export default function LoadingSkeleton({label,className='',variant='lines',count=3}:SkeletonProps){
 const block='cs-loading-shape rounded-md motion-safe:animate-pulse';
 return <div role="status" aria-busy={true} className={("cs-loading-skeleton "+className).trim()}>
  <span className="sr-only">{label}</span>
  <div aria-hidden="true" className={variant==='hero'?'cs-mag-hero cs-loading-hero':variant==='story'?'cs-mag-stories':variant==='team'?'grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4':'space-y-3'}>
   {variant==='hero'?<><div className={'cs-mag-hero-art '+block}/><div className="cs-mag-hero-copy space-y-4"><div className={block+' h-5 w-24'}/><div className={block+' h-10 w-4/5'}/><div className={block+' h-5 w-full'}/><div className={block+' h-12 w-40'}/></div></>:
    Array.from({length:count},(_,i)=>variant==='story'?<div key={i} className="cs-mag-story-wrap rounded-lg overflow-hidden border border-neutral-100 dark:border-neutral-800 bg-white dark:bg-neutral-950"><div className={block+' aspect-[4/3]'}/><div className="p-3"><div className={block+' h-6 w-4/5'}/></div></div>:variant==='team'?<div key={i} className="min-h-[235px] rounded-lg border border-neutral-100 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-6 flex flex-col items-center gap-4"><div className={block+' size-24'}/><div className={block+' h-6 w-3/4'}/><div className={block+' h-10 w-full'}/><div className={block+' h-8 w-2/3'}/></div>:variant==='ranking'?<div key={i} className="grid grid-cols-[1fr_3fr_1fr] gap-3 py-1"><div className={block+' h-5 w-8'}/><div className={block+' h-5 w-4/5'}/><div className={block+' h-5 w-10'}/></div>:<div key={i} className={block+' h-5 '+(i%2?'w-3/4':'w-full')}/>)}
  </div>
 </div>;
}
