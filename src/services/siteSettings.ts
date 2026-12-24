import type {HomeBannerUploadField,HomepageSettings} from '../../shared/homepage';
import api from './api';
import type {HomepageFeedItem} from '../types/homepageFeed';
import type {SiteSettings,LogoUploads} from '../../shared/siteSettings';
export const siteSettingsService={
 recentContent:async()=>(await api.get<HomepageFeedItem[]>('/api/site-settings/homepage-feed')).data,
 homepage:async()=>(await api.get<HomepageSettings>('/api/site-settings/homepage')).data,
 saveHomepage:async(value:HomepageSettings,homepageImageUploadId?:string|null,banners:Partial<Record<HomeBannerUploadField,string|null>>={})=>(await api.put<HomepageSettings>('/api/site-settings/homepage',{...value,homepageImageUploadId,...banners})).data,
 get:async()=>(await api.get<SiteSettings>('/api/site-settings')).data,
 manage:async()=>(await api.get<SiteSettings>('/api/site-settings/management')).data,
 save:async(value:SiteSettings,uploads:LogoUploads={})=>(await api.put<SiteSettings>('/api/site-settings/management',{...value,kidsLogoUploadId:uploads.kids,allStarsLogoUploadId:uploads.allStars})).data,
};
