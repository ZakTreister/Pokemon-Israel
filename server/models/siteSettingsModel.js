import mongoose from 'mongoose';
import {mediaSchema} from '../services/storage/mediaMetadata.js';
const page=new mongoose.Schema({path:String,active:Boolean,menu:Boolean,footer:Boolean,order:Number},{_id:false});
const social=new mongoose.Schema({key:String,enabled:Boolean,url:String},{_id:false});
const homeReference=new mongoose.Schema({kind:{type:String,enum:['news','event']},id:String},{_id:false});
const homepage=new mongoose.Schema({mode:{type:String,enum:['auto','news','event','custom'],default:'auto'},id:String,title:String,description:String,ctaText:String,ctaUrl:String,expiresOn:String,focusX:Number,focusY:Number,mobileFocusX:Number,mobileFocusY:Number,items:{type:[homeReference],default:[]}},{_id:false});
const schema=new mongoose.Schema({_id:String,pages:{type:[page],default:[]},contentNavigation:{type:[page],default:[]},socials:{type:[social],default:[]},homepage:{type:homepage,default:undefined},homepageImageMedia:{type:mediaSchema,default:null},kidsBannerMedia:{type:mediaSchema,default:null},allStarsBannerMedia:{type:mediaSchema,default:null},kidsLogoMedia:{type:mediaSchema,default:null},allStarsLogoMedia:{type:mediaSchema,default:null}},{timestamps:true});
export default mongoose.model('SiteSettings',schema);
