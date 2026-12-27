import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultHomepage,selectHomeFeature,activeHomeConfig,eventIsCurrent,validHomeLink} from '../../shared/homepage.js';
import {homepageFields} from '../services/homepageSettings.js';
const today='2026-12-17',id='a'.repeat(24),other='b'.repeat(24);
const past={id,status:'published',featured:true,startDate:'2026-12-08',endDate:'2026-12-12'};
const next={id:other,status:'published',featured:false,startDate:'2026-12-20'};
const news={id:other,title:'סיכום חנוכה',date:'2026-12-16',published:true,showInNews:true};
test('automatic cover retires past featured event and uses actual news',()=>{
 assert.equal(selectHomeFeature(defaultHomepage(),[past,next],[news],today).kind,'news');
 assert.equal(selectHomeFeature(defaultHomepage(),[past],[],today).kind,'default');
 assert.equal(selectHomeFeature(defaultHomepage(),[past,next],[],today).kind,'event');
 assert.equal(selectHomeFeature(defaultHomepage(),[{...next,featured:true}],[news],today).kind,'event');
 assert.equal(eventIsCurrent({...past,endDate:'2026-12-17'},today),true);
});
test('manual selection, expiration and publication fallback',()=>{
 const config={...defaultHomepage(),mode:'event',id,expiresOn:today,kidsBannerUrl:'/kids.png',allStarsBannerUrl:'/stars.png'};
 assert.equal(selectHomeFeature(config,[past],[news],today).kind,'event');
 const expired=activeHomeConfig(config,'2026-12-18');
 assert.equal(expired.mode,'auto');
 assert.equal(expired.kidsBannerUrl,config.kidsBannerUrl);
 assert.equal(expired.allStarsBannerUrl,config.allStarsBannerUrl);
 assert.equal(selectHomeFeature(config,[{...past,status:'draft'}],[news],today).kind,'news');
 assert.equal(selectHomeFeature({...config,mode:'news',id:other},[],[{...news,published:false}],today).kind,'default');
});
test('homepage configuration validates modes, references, focus and links',()=>{
 assert.equal(homepageFields({...defaultHomepage(),mode:'news',id}).id,id);
 assert.throws(()=>homepageFields({...defaultHomepage(),mode:'news',id:'bad'}));
 assert.throws(()=>homepageFields({...defaultHomepage(),mode:'custom',title:'x',ctaText:'x',ctaUrl:'javascript:alert(1)'}));
 assert.throws(()=>homepageFields({...defaultHomepage(),focusX:101}));
 assert.throws(()=>homepageFields({...defaultHomepage(),expiresOn:'2026-02-30'}));
 assert.throws(()=>homepageFields({...defaultHomepage(),items:[{kind:'news',id},{kind:'news',id}]}));
 assert.equal(validHomeLink('//evil.example'),false);
 assert.equal(validHomeLink('/news#update-x'),true);
 assert.equal(validHomeLink('https://cardschool.co.il'),true);
});

test('automatic cover selects newest substantive public feed item, ignores index and retains manual choices',()=>{
 const feed=[{id:'index',kind:'content',date:'2026-12-17T10:00:00Z',coverEligible:false,image:'/index.png'},
 {id:'guide',kind:'content',date:'2026-12-16T10:00:00Z',coverEligible:true,image:'/guide.png'},
 {id:other,kind:'news',date:'2026-12-15T10:00:00Z',coverEligible:true,image:'/news.png'}];
 const feature=selectHomeFeature(defaultHomepage(),[{...next,featured:true}],[news],today,feed);
 assert.equal(feature.kind,'feed');assert.equal(feature.item.id,'guide');assert.equal(feature.item.image,'/guide.png');
 assert.equal(selectHomeFeature({...defaultHomepage(),mode:'news',id:other},[],[news],today,feed).kind,'news');
 assert.equal(selectHomeFeature({...defaultHomepage(),mode:'event',id},[past],[news],today,feed).kind,'event');
 assert.equal(selectHomeFeature({...defaultHomepage(),mode:'custom',title:'Manual',ctaUrl:'/news'},[],[],today,feed).kind,'custom');
 assert.equal(selectHomeFeature({...defaultHomepage(),mode:'event',id,expiresOn:'2026-12-16'},[past],[],today,feed).item.id,'guide');
 assert.equal(selectHomeFeature(defaultHomepage(),[],[news],today,[...feed].reverse()).item.id,'guide');
 assert.equal(selectHomeFeature(defaultHomepage(),[],[news],today,[feed[2]]).kind,'news');
});
