// Protected content operations define both the editor allowlist and the API contract.
// Public reads are documented separately; they do not change protected authorization.
import {HOME_BANNER_IMAGES} from '../../shared/homepage.js';
const str = { type: 'string' };
const bool = { type: 'boolean' };
const id = { type: 'string', pattern: '^[a-fA-F0-9]{24}$' };
const ids = { type: 'array', items: id };
const html = { type: 'string', maxLength:50000, description: 'Sanitized HTML' };
const mobile = { mobileHtml: html, mobileEnabled: bool };
const schema = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const news = { title: str, description: str, content: str, descriptionHtml: html, ...mobile, published: {...bool,default:true}, showInNews: bool, showInFieldNews: bool, imageInGallery: bool, imageUploadId: id, ctaText: str, ctaUrl: str, eventId: { ...id, nullable: true }, teamIds: ids };
const page = { title: str, subtitle: str, bodyHtml: html, ...mobile, status: { type: 'string', enum: ['draft','published'] }, showInNavigation: bool, navigationLabel: str, showInFieldNews: bool, isAllStars: bool, showAsButton: bool, buttonLabel: str, buttonTargets: { type:'array', items: str } };
const event = { title: str, description: str, bodyHtml: html, ...mobile, showInFieldNews: bool, featured: bool };
export const eventContentKeys = Object.keys(event);
export const contentUploadPurposes = ['rich-content-image','update-image','update-media','event-media','gallery-media','content-page-media','homepage-image',...HOME_BANNER_IMAGES.map(({purpose})=>purpose)];
const media = { uploadId: id, youtubeUrl: str, caption: str, cover: bool, showInGallery: bool };
const array = items => ({type:'array',items});
const integer = {type:'integer'};
const number = {type:'number'};
const date = {type:'string',format:'date-time'};
const nullableDate = {...date,nullable:true};
const nullableId = {...id,nullable:true};
const asset = schema({id,kind:{type:'string',enum:['image','video','youtube']},url:str,caption:str,showInGallery:bool,youtubeId:str});
const assets = array(asset);
const updateRecord = schema({id,title:str,content:str,description:str,descriptionHtml:html,...mobile,eventId:nullableId,teamIds:ids,published:bool,showInNews:bool,showInFieldNews:bool,imageInGallery:bool,image:str,mediaItems:assets,ctaText:str,ctaUrl:str,date,createdAt:date,updatedAt:date},['id','title']);
const pageRecord = schema({id,...page,mediaItems:assets,createdAt:date,updatedAt:date},['id','title','status']);
const eventRecord = schema({id,...event,category:{type:'string',enum:['club','all_stars']},status:{type:'string',enum:['draft','published']},openingRound:bool,startDate:nullableDate,endDate:nullableDate,coverUrl:str,mediaItems:assets,contentPageIds:ids},['id','title','status']);
const tournament = schema({id,eventId:nullableId,title:str,description:str,date,location:str,doorsOpenTime:str,gamesStartTime:str,estimatedEndTime:str,image:str,type:{type:'string',enum:['quarterly','inter_team','team_internal']},lifecycle:{type:'string',enum:['upcoming','active','completed']},status:str,phase:{type:'string',nullable:true},isLive:bool,currentParticipants:integer,registeredParticipants:{...integer,nullable:true},maxParticipants:{...integer,nullable:true},teamNameSnapshot:str,team:nullableId,registrationDeadline:date,canRegister:bool});
const standing = schema({playerName:str,position:integer,points:number,matchesPlayed:integer,roundsCounted:integer,omp:{...number,nullable:true},gwp:{...number,nullable:true},ogp:{...number,nullable:true},deck:{...schema({id,archetype:str,image:str}),nullable:true}});
const tournamentDetail = schema({...tournament.properties,standings:array(standing),results:array(standing),rounds:array(schema({number:integer,matches:array(schema({table:integer,player1Name:str,player2Name:{...str,nullable:true},result:{...schema({winner:{type:'string',enum:['player1','player2','draw','bye']},score1:integer,score2:integer,drawnGames:integer}),nullable:true}}))})),teamScore:array(schema({name:str,matchWins:integer,matchDraws:integer,gameWins:integer}))});
const eventDetail = schema({...eventRecord.properties,tournaments:array(tournament),updates:array(updateRecord),fixtures:array(schema({id,firstTeam:id,secondTeam:id,date,location:str,tournamentId:nullableId})),contentPages:array(schema({id,title:str,subtitle:str,status:str}))});
const gallery = schema({id,title:str,subtitle:str,mediaItems:assets});
const staticText = schema({title:str,subtitle:str,bodyHtml:html,...mobile});
const team = schema({id,name:str,description:str,region:str,logo:str,coverUrl:str,playerCount:integer,fanCount:integer,isActive:bool,publicTeacher:{...schema({name:str,description:str,photoUrl:str}),nullable:true}});
const ranking = schema({playerName:str,position:integer,points:number,tournaments:integer,bestRank:{...integer,nullable:true},isAllStars:bool,rankChange:integer});
const pagination = {total:integer,page:integer,pageSize:integer,totalPages:integer};
const paged = items=>schema({...pagination,items:array(items)});
const publicOperations = [
 ['GET','/api/events','listPublicEvents',null,paged(eventRecord)],
 ['GET','/api/events/{id}','getPublicEvent',null,eventDetail],
 ['GET','/api/tournaments','listPublicTournaments',null,paged(tournament)],
 ['GET','/api/tournaments/{id}','getPublicTournament',null,tournamentDetail],
 ['GET','/api/rankings','getNationalRankings',null,schema({...pagination,rankings:array(ranking),tournamentCount:integer,lastUpdatedAt:nullableDate,resultsThrough:{...schema({date:str,precision:str,title:str}),nullable:true},topMovers:array(ranking)})],
 ['GET','/api/teams/public','listPublicTeams',null,array(team)],
 ['GET','/api/updates','listPublishedUpdates',null,array(updateRecord)],
 ['GET','/api/updates/{id}','getPublishedUpdate',null,updateRecord],
 ['GET','/api/content-pages/{id}','getPublishedContentPage',null,pageRecord],
 ['GET','/api/gallery','getPublicGallery',null,gallery]
];
const publicNames = new Set(publicOperations.map(operation=>operation[2]));
const queryParameter=(name,definition)=>({name,in:'query',required:false,schema:definition});
const pages=[queryParameter('page',{...integer,minimum:1}),queryParameter('pageSize',{...integer,minimum:1,maximum:100})];
const queryParameters={
 listPublicEvents:[...pages,queryParameter('category',{type:'string',enum:['club','all_stars']})],
 listPublicTournaments:[...pages,queryParameter('type',{type:'string',enum:['quarterly','inter_team','team_internal']}),queryParameter('status',str),queryParameter('teamId',id),queryParameter('order',{type:'string',enum:['asc','desc']})],
 getNationalRankings:[...pages,queryParameter('search',str),queryParameter('includeAllStars',bool),queryParameter('offset',{...integer,minimum:0}),queryParameter('sort',{type:'string',enum:['position','playerName','points','tournaments']}),queryParameter('descending',bool)]
};
const homeReference=schema({kind:{type:'string',enum:['news','event']},id},['kind','id']);
const homeFields={mode:{type:'string',enum:['auto','news','event','custom']},id:str,title:str,description:str,ctaText:str,ctaUrl:str,expiresOn:str,focusX:integer,focusY:integer,mobileFocusX:integer,mobileFocusY:integer,items:{type:'array',items:homeReference,maxItems:4}};
const homeRecord=schema({...homeFields,imageUrl:str,...Object.fromEntries(HOME_BANNER_IMAGES.map(({urlField})=>[urlField,str]))});
const operations = [
 ['GET','/api/site-settings/homepage','getHomepageContent',null,homeRecord],
 ['PUT','/api/site-settings/homepage','editHomepageContent',schema({...homeFields,homepageImageUploadId:nullableId,...Object.fromEntries(HOME_BANNER_IMAGES.map(({uploadField})=>[uploadField,nullableId]))},['mode']),homeRecord],
 ['GET','/api/updates/management','listManagedUpdates',null,array(updateRecord)],
 ['POST','/api/updates','createUpdate',schema(news,['title']),updateRecord,201],
 ['PUT','/api/updates/{id}','editUpdate',schema(news),updateRecord],
 ['GET','/api/content-pages/management','listContentPages',null,array(pageRecord)],
 ['GET','/api/content-pages/management/{id}','getContentPage',null,pageRecord],
 ['POST','/api/content-pages','createContentPage',schema(page,['title']),pageRecord,201],
 ['PUT','/api/content-pages/{id}','editContentPage',schema(page),pageRecord],
 ['GET','/api/events/management','listEvents',null,array(eventRecord)],
 ['GET','/api/events/management/{id}','getEventContent',null,eventDetail],
 ['PUT','/api/events/{id}','editEventContent',schema(event),eventRecord],
 ['GET','/api/static-page-texts/{key}','getStaticText',null,staticText],
 ['PUT','/api/static-page-texts/{key}','editStaticText',schema({title:str,subtitle:str,bodyHtml:html,...mobile},['title','subtitle','bodyHtml']),staticText],
 ['GET','/api/gallery/management','getGallery',null,gallery],
 ['PUT','/api/gallery/management','editGallery',schema({title:str,subtitle:str},['title','subtitle']),gallery],
 ['POST','/api/media/presign','authorizeImageUpload',schema({purpose:{type:'string',enum:contentUploadPurposes},entityId:id,contentType:{type:'string',enum:['image/png','image/jpeg','image/webp']},size:{type:'integer',minimum:1,maximum:5242880}},['purpose','contentType','size']),schema({uploadId:id,entityId:id,expiresIn:{type:'integer'},upload:schema({url:str,fields:{type:'object',additionalProperties:str}},['url','fields'])}),201,'Upload the image via multipart POST to upload.url with all upload.fields and file last; NEVER send the CardSchool bearer token to S3. Then call completeImageUpload.'],
 ['POST','/api/media/{id}/complete','completeImageUpload',null,schema({uploadId:id,entityId:id,url:str,storageKey:str,contentType:str,size:{type:'integer'}}),200,'Pass the uploadId from authorizeImageUpload. Use the returned URL in rich HTML or uploadId in an attachment.'],
 ...[['updates','Update',updateRecord],['content-pages','ContentPage',pageRecord],['events','Event',eventRecord],['gallery','Gallery',gallery]].flatMap(([path,name,response])=>[
 ['POST','/api/'+path+'/{id}/media','attach'+name+'Media',schema(media),response,201,'Supply exactly one of verified uploadId or a YouTube URL. For existing records use their ID when presigning.'],
 ...(path==='gallery'?[]:[['PUT','/api/'+path+'/{id}/media/{assetId}','set'+name+'MediaVisibility',schema({showInGallery:bool},['showInGallery']),response]])
 ])
];
export function editorRequestAllowed(method,path) {
 return operations.some(([verb,template])=>verb===method && new RegExp('^'+template.replace(/\{(?:id|assetId)\}/g,'[a-fA-F0-9]{24}').replace('{key}','(?:all-stars|rankings)')+'/?$','i').test(path));
}
export function editorOpenApi() {
 const paths={};
 for(const [verb,path,operationId,body,response,status=200,description] of [...operations,...publicOperations]){
  const parameters=[...path.matchAll(/\{([^}]+)\}/g)].map(([,name])=>({name,in:'path',required:true,schema:name==='key'?{type:'string',enum:['all-stars','rankings']}:id}));
  (paths[path]??={})[verb.toLowerCase()]={operationId,summary:operationId,...(description?{description}:{}),...((parameters.length||queryParameters[operationId])?{parameters:[...parameters,...(queryParameters[operationId]??[])]}:{}),...(publicNames.has(operationId)?{security:[]}:{}),...(body?{requestBody:{required:true,content:{'application/json':{schema:body}}}}:{}),responses:{[status]:{description:'Success',content:{'application/json':{schema:response}}},400:{description:'Invalid input'},401:{description:'Invalid or revoked token'},403:{description:'Forbidden'},404:{description:'Not found'}}};
 }
 return {openapi:'3.0.3',info:{title:'CardSchool IL Content API',version:'1.1.0'},servers:[{url:'https://cardschool.co.il'}],security:[{bearerAuth:[]}],paths,components:{securitySchemes:{bearerAuth:{type:'http',scheme:'bearer'}}}};
}
