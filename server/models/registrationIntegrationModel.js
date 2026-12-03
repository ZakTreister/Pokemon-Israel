import mongoose from 'mongoose';
const ruleSchema=new mongoose.Schema({column:{type:String,required:true},values:{type:[String],required:true}},{_id:false});
const mappingSchema=new mongoose.Schema({tournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament',default:null},rules:{type:[ruleSchema],default:[]}},{_id:false});
const integrationSchema=new mongoose.Schema({
 name:{type:String,required:true,trim:true},spreadsheetId:{type:String,default:''},tab:{type:String,default:''},
 fields:{fullName:{type:String,default:''},city:String,externalId:String,email:String},
 filterColumns:[String],mappings:[mappingSchema],enabled:{type:Boolean,default:false},draft:{type:Boolean,default:false},
 lastRunAt:Date,lastSummary:{type:mongoose.Schema.Types.Mixed,default:null},
},{timestamps:true});
const registrationSchema=new mongoose.Schema({
 integrationId:{type:mongoose.Schema.Types.ObjectId,required:true,index:true},
 sourceKey:{type:String,required:true},tournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament',required:true},
 fullName:{type:String,required:true},city:String,playerId:{type:mongoose.Schema.Types.ObjectId,ref:'Player'},
 state:{type:String,enum:['pending','review','registered'],default:'pending'},
 reason:String,approvedAlias:{type:Boolean,default:false},candidates:[{type:mongoose.Schema.Types.Mixed}],
 emailStatus:{type:String,enum:['pending','sent','failed'],default:'pending'},emailSentAt:Date,emailMessageId:String,
},{timestamps:true});
registrationSchema.index({integrationId:1,sourceKey:1},{unique:true});
export const RegistrationIntegration=mongoose.model('RegistrationIntegration',integrationSchema);
export const ExternalRegistration=mongoose.model('ExternalRegistration',registrationSchema);
