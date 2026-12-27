export interface HomepageFeedItem {
 id:string;
 kind:'news'|'event'|'content';
 title:string;
 category:string;
 date:string;
 dateKind:'published'|'updated';
 image:string;
 coverEligible:boolean;
}
