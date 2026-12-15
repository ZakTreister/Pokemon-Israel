// This is the single allowlist for editor requests and the agent-facing API.
const str = { type: 'string' };
const bool = { type: 'boolean' };
const id = { type: 'string', pattern: '^[a-fA-F0-9]{24}$' };
const ids = { type: 'array', items: id };
const html = { type: 'string', description: 'Sanitized HTML; Hebrew by default' };
const mobile = { mobileHtml: html, mobileEnabled: bool };
const schema = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const news = { title: str, descriptionHtml: html, ...mobile, published: bool, showInNews: bool, showInFieldNews: bool, imageInGallery: bool, imageUploadId: { ...id, nullable: true }, ctaText: str, ctaUrl: str, eventId: { ...id, nullable: true }, teamIds: ids };
const page = { title: str, subtitle: str, bodyHtml: html, ...mobile, status: { type: 'string', enum: ['draft','published'] }, showInNavigation: bool, navigationLabel: str, showInFieldNews: bool, isAllStars: bool, showAsButton: bool, buttonLabel: str, buttonTargets: { type:'array', items: str } };
const event = { title: str, description: str, bodyHtml: html, ...mobile, showInFieldNews: bool, featured: bool };
export const eventContentKeys = Object.keys(event);
export const contentUploadPurposes = ['rich-content-image','update-image','update-media','event-media','gallery-media','content-page-media'];
const media = { uploadId: id, youtubeUrl: str, caption: str, cover: bool, showInGallery: bool };
const record = {type:'object', additionalProperties:true};
const list = {type:'array', items:record};
const operations = [
 ['GET','/api/updates/management','listManagedUpdates',null,list],
 ['POST','/api/updates','createUpdate',schema(news,['title','descriptionHtml']),record,201],
 ['PUT','/api/updates/{id}','editUpdate',schema(news),record],
 ['GET','/api/content-pages/management','listContentPages',null,list],
 ['GET','/api/content-pages/management/{id}','getContentPage',null,record],
 ['POST','/api/content-pages','createContentPage',schema(page,['title']),record,201],
 ['PUT','/api/content-pages/{id}','editContentPage',schema(page),record],
 ['GET','/api/events/management','listEvents',null,list],
 ['GET','/api/events/management/{id}','getEventContent',null,record],
 ['PUT','/api/events/{id}','editEventContent',schema(event),record],
 ['GET','/api/static-page-texts/{key}','getStaticText',null,record],
 ['PUT','/api/static-page-texts/{key}','editStaticText',schema({title:str,subtitle:str,bodyHtml:html,...mobile},['title','subtitle','bodyHtml']),record],
 ['GET','/api/gallery/management','getGallery',null,record],
 ['PUT','/api/gallery/management','editGallery',schema({title:str,subtitle:str},['title','subtitle']),record],
 ['POST','/api/media/presign','authorizeImageUpload',schema({purpose:{type:'string',enum:contentUploadPurposes},entityId:id,contentType:{type:'string',enum:['image/png','image/jpeg','image/webp']},size:{type:'integer',minimum:1,maximum:5242880}},['purpose','contentType','size']),schema({uploadId:id,entityId:id,expiresIn:{type:'integer'},upload:schema({url:str,fields:{type:'object',additionalProperties:str}},['url','fields'])}),201,'Upload the image via multipart POST to upload.url with all upload.fields and file last; NEVER send the CardSchool bearer token to S3. Then call completeImageUpload.'],
 ['POST','/api/media/{id}/complete','completeImageUpload',null,schema({uploadId:id,entityId:id,url:str,storageKey:str,contentType:str,size:{type:'integer'}}),200,'Pass the uploadId from authorizeImageUpload. Use the returned URL in rich HTML or uploadId in an attachment.'],
 ...[['updates','Update'],['content-pages','ContentPage'],['events','Event'],['gallery','Gallery']].flatMap(([path,name])=>[
 ['POST','/api/'+path+'/{id}/media','attach'+name+'Media',schema(media),record,201,'Supply exactly one of verified uploadId or a YouTube URL. For existing records use their ID when presigning.'],
 ...(path==='gallery'?[]:[['PUT','/api/'+path+'/{id}/media/{assetId}','set'+name+'MediaVisibility',schema({showInGallery:bool},['showInGallery']),record]])
 ])
];
export function editorRequestAllowed(method,path) {
 return operations.some(([verb,template])=>verb===method && new RegExp('^'+template.replace(/\{(?:id|assetId)\}/g,'[a-fA-F0-9]{24}').replace('{key}','(?:all-stars|rankings)')+'/?$','i').test(path));
}
export function editorOpenApi() {
 const paths={};
 for(const [verb,path,operationId,body,response,status=200,description] of operations){
  const parameters=[...path.matchAll(/\{([^}]+)\}/g)].map(([,name])=>({name,in:'path',required:true,schema:name==='key'?{type:'string',enum:['all-stars','rankings']}:id}));
  (paths[path]??={})[verb.toLowerCase()]={operationId,summary:operationId,...(description?{description}:{}),...(parameters.length?{parameters}:{}),...(body?{requestBody:{required:true,content:{'application/json':{schema:body}}}}:{}),responses:{[status]:{description:'Success',content:{'application/json':{schema:response}}},400:{description:'Invalid input'},401:{description:'Invalid or revoked token'},403:{description:'Forbidden'},404:{description:'Not found'}}};
 }
 return {openapi:'3.0.3',info:{title:'CardSchool IL Content API',version:'1.0.0',description:'Content editor operations only. Read public content without a token. Never fabricate results or player data. No permanent deletion or tournament operations.'},servers:[{url:'https://cardschool.co.il'}],security:[{bearerAuth:[]}],paths,components:{securitySchemes:{bearerAuth:{type:'http',scheme:'bearer'}}}};
}
