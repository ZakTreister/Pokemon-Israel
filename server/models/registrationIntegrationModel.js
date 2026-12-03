import mongoose from 'mongoose';
import {DEFAULT_SYNC_TIME,validSyncTime} from '../services/registrationSchedule.js';
const ruleSchema=new mongoose.Schema({column:{type:String,required:true},values:{type:[String],required:true}},{_id:false});
const mappingSchema=new mongoose.Schema({tournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament',default:null},rules:{type:[ruleSchema],default:[]}},{_id:false});
const integrationSchema=new mongoose.Schema({
 name:{type:String,required:true,trim:true},spreadsheetId:{type:String,default:''},tab:{type:String,default:''},
 fields:{fullName:{type:String,default:''},city:String,externalId:String,email:String},
 filterColumns:[String],mappings:[mappingSchema],enabled:{type:Boolean,default:false},draft:{type:Boolean,default:false},
 deletedAt:Date,emailEnabled:{type:Boolean,default:false},emailSubject:{type:String,default:''},emailHtml:{type:String,default:''},
 syncTime:{type:String,default:DEFAULT_SYNC_TIME,validate:{validator:validSyncTime,message:'שעת סנכרון אינה תקינה'}},
 lastScheduledDay:String,lastScheduledAttemptAt:Date,lastScheduledRunAt:Date,
 lastRunAt:Date,lastSummary:{type:mongoose.Schema.Types.Mixed,default:null},
},{timestamps:true});
const registrationSchema=new mongoose.Schema({
 integrationId:{type:mongoose.Schema.Types.ObjectId,required:true,index:true},
 sourceKey:{type:String,required:true},tournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament',required:true},
 // The source mapping is immutable after a staff transfer; tournamentId is the current roster.
 sourceTournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament'},
 transfers:[{_id:false,from:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament'},to:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament'},at:Date,by:{type:mongoose.Schema.Types.ObjectId,ref:'User'}}],
 fullName:{type:String,required:true},city:String,playerId:{type:mongoose.Schema.Types.ObjectId,ref:'Player'},
 state:{type:String,enum:['pending','review','registered','removed'],default:'pending'},
 removedAt:Date,removedBy:{type:mongoose.Schema.Types.ObjectId,ref:'User'},restoredAt:Date,restoredBy:{type:mongoose.Schema.Types.ObjectId,ref:'User'},
 reason:String,approvedAlias:{type:Boolean,default:false},candidates:[{type:mongoose.Schema.Types.Mixed}],
 emailStatus:{type:String,enum:['pending','sent','failed','sending','uncertain'],default:'pending'},emailSentAt:Date,emailAttemptAt:Date,emailMessageId:String,emailError:String,ticketToken:{type:String,select:false},ticketHash:{type:String,select:false,index:true,sparse:true},
},{timestamps:true});
registrationSchema.index({integrationId:1,sourceKey:1},{unique:true});
registrationSchema.index({playerId:1,sourceTournamentId:1});
registrationSchema.index({playerId:1,'transfers.from':1});
const sharingSettingsSchema=new mongoose.Schema({
 _id:String,
 email:{type:String,default:'',trim:true},
},{timestamps:true});
export const RegistrationSharingSettings=mongoose.model('RegistrationSharingSettings',sharingSettingsSchema);
const emailTemplateSchema=new mongoose.Schema({key:{type:String,unique:true},subject:String,html:String});
export const RegistrationEmailTemplate=mongoose.model('RegistrationEmailTemplate',emailTemplateSchema);
export const RegistrationIntegration=mongoose.model('RegistrationIntegration',integrationSchema);
export const ExternalRegistration=mongoose.model('ExternalRegistration',registrationSchema);
