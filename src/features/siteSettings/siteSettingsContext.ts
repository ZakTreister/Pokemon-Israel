import {createContext,useContext} from 'react';
import {defaultSiteSettings,type SiteSettings} from '../../../shared/siteSettings';
export type State={settings:SiteSettings;status:'loading'|'ready'|'error';apply:(value:SiteSettings)=>void;refresh:()=>void};
export const Context=createContext<State>({settings:defaultSiteSettings(),status:'ready',apply:()=>{},refresh:()=>{}});
export function useSiteSettings(){return useContext(Context);}
