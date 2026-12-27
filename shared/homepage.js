export const HOME_IMAGE_ENTITY_ID='000000000000000000000004';
export const HOME_BANNER_IMAGES=[
 {key:'kids',urlField:'kidsBannerUrl',mediaField:'kidsBannerMedia',uploadField:'kidsBannerUploadId',purpose:'homepage-kids-banner',entityId:'000000000000000000000005',label:'תמונת באנר לליגת הילדים'},
 {key:'allStars',urlField:'allStarsBannerUrl',mediaField:'allStarsBannerMedia',uploadField:'allStarsBannerUploadId',purpose:'homepage-all-stars-banner',entityId:'000000000000000000000006',label:'תמונת באנר לליגת All-Stars'},
];
export const HOME_MODES=['auto','news','event','custom'];
export function defaultHomepage(){
 return {mode:'auto',id:'',title:'',description:'',ctaText:'',ctaUrl:'',expiresOn:'',focusX:50,focusY:50,mobileFocusX:50,mobileFocusY:50,imageUrl:'',kidsBannerUrl:'',allStarsBannerUrl:'',items:[]};
}
export function israelDay(value){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
}
export function validHomeLink(value){
 if(typeof value!=='string'||value.length>2048||/[\\\s\u0000-\u001f]/.test(value))return false;
 if(!value)return true;
 if(/^\/(?!\/)/.test(value))return true;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
}
export function eventIsCurrent(event,today){
 if(event.status!=='published'||!event.startDate)return false;
 try{return israelDay(event.endDate||event.startDate)>=today;}catch{return false;}
}
export function activeHomeConfig(config,today){
 return config.expiresOn&&config.expiresOn<today?{...defaultHomepage(),items:config.items,kidsBannerUrl:config.kidsBannerUrl,allStarsBannerUrl:config.allStarsBannerUrl}:config;
}
export function selectHomeFeature(config,events,updates,today,recentContent){
 const active=activeHomeConfig(config,today);
 const news=updates.filter(u=>u.published!==false&&u.showInNews!==false).slice().sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
 const available=events.filter(e=>e.status==='published');
 if(active.mode==='custom'&&active.title&&active.ctaUrl)return {kind:'custom',config:active};
 if(active.mode==='news'){const update=news.find(u=>u.id===active.id);if(update)return {kind:'news',update,config:active};}
 if(active.mode==='event'){const event=available.find(e=>e.id===active.id);if(event)return {kind:'event',event,config:active};}
 const current=available.filter(e=>eventIsCurrent(e,today)).sort((a,b)=>Date.parse(a.startDate)-Date.parse(b.startDate));
 const auto=defaultHomepage();
 // Manual choices above remain authoritative. For auto, use the same public
 // editorial feed as the community section, never a newer navigation index.
 const candidate=recentContent?.filter(row=>row.coverEligible).slice().sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id))[0];
 if(candidate){
  const config={...auto,imageUrl:candidate.image};
  if(candidate.kind==='news'){
   const update=news.find(row=>row.id===candidate.id);
   if(update)return {kind:'news',update,config};
  }
  if(candidate.kind==='event'){
   const event=current.find(row=>row.id===candidate.id);
   if(event)return {kind:'event',event,config};
  }
  return {kind:'feed',item:candidate,config};
 }
 const featured=current.find(e=>e.featured);
 if(featured)return {kind:'event',event:featured,config:auto};
 if(news.length)return {kind:'news',update:news[0],config:auto};
 if(current.length)return {kind:'event',event:current[0],config:auto};
 return {kind:'default',config:auto};
}
