import {validRegistrationEndDate} from '../../shared/registrationEndDate.js';
export const DEFAULT_SYNC_TIME='03:00';
export const validSyncTime=value=>typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function israelScheduleClock(now){
 const parts=Object.fromEntries(clock.formatToParts(now).map(({type,value})=>[type,value]));
 return {day:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute};
}
// Only a configured end date can expire a schedule. Legacy records are not silently disabled.
export function scheduledSyncExpired(integration,now=new Date()){
 return validRegistrationEndDate(integration.endDate)&&israelScheduleClock(now).day>integration.endDate;
}
export function scheduledSyncDue(integration,now=new Date()){
 if(!integration.enabled||integration.draft||integration.deletedAt)return false;
 const {day,time}=israelScheduleClock(now);
 const scheduled=integration.syncTime??DEFAULT_SYNC_TIME;
 if(!validSyncTime(scheduled)||time<scheduled||integration.lastScheduledDay===day)return false;
 const configured=integration.scheduleConfiguredAt||integration.createdAt;
 if(configured){
   const activation=israelScheduleClock(new Date(configured));
   if(activation.day===day&&activation.time>=scheduled)return false;
 }
 // Persist a short cooldown so failing integrations do not continuously retry,
 // even when the process restarts or several server instances are running.
 const attempt=integration.lastScheduledAttemptAt;
 if(attempt&&israelScheduleClock(new Date(attempt)).day===day&&+now-+new Date(attempt)<300000)return false;
 return true;
}

// Changing the clock re-arms only the next future occurrence.
// Keep the last successful run timestamp for display and audit.
export function applySyncTimeChange(integration,nextTime,now=new Date()){
 if(!validSyncTime(nextTime)||nextTime===(integration.syncTime??DEFAULT_SYNC_TIME))return false;
 integration.syncTime=nextTime;
 integration.scheduleConfiguredAt=now;
 integration.lastScheduledDay=undefined;
 integration.lastScheduledAttemptAt=undefined;
 return true;
}
