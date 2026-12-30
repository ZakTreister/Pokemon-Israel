import mongoose from 'mongoose';
import {PAGE_KINDS,SOURCE_NAMES,CTA_NAMES} from '../../shared/analyticsTaxonomy.js';

// One record per Israel calendar day/public content key. No event records,
// random identifiers, precise timestamps or visitor attributes.
const counters=names=>Object.fromEntries(names.map(name=>[name,{type:Number,default:0}]));
const schema=new mongoose.Schema({
  _id:{type:String,required:true},
  day:{type:String,required:true,index:true},
  kind:{type:String,enum:PAGE_KINDS,required:true},
  contentId:{type:String,default:''},
  views:{type:Number,default:0},
  readingSamples:{type:Number,default:0},
  readingSeconds:{type:Number,default:0},
  completedSamples:{type:Number,default:0},
  sources:counters(SOURCE_NAMES),
  ctas:counters(CTA_NAMES),
},{versionKey:false,strict:'throw',timestamps:false});
export default mongoose.model('SiteAnalyticsDaily',schema);
