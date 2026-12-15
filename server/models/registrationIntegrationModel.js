import mongoose from 'mongoose';
import {validRegistrationEndDate} from '../../shared/registrationEndDate.js';
import {DEFAULT_SYNC_TIME,validSyncTime} from '../services/registrationSchedule.js';
const ruleSchema=new mongoose.Schema({column:{type:String,required:true},values:{type:[String],required:true}},{_id:false});
const mappingSchema=new mongoose.Schema({tournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament',default:null},rules:{type:[ruleSchema],default:[]}},{_id:false});
const integrationSchema=new mongoose.Schema({
 name:{type:String,required:true,trim:true},spreadsheetId:{type:String,default:''},tab:{type:String,default:''},
 fields:{fullName:{type:String,default:''},city:String,email:String,phone:String},
 smsEnabled:{type:Boolean,default:false},smsMode:{type:String,enum:['manual','fallback','both'],default:'manual'},smsTemplate:{type:String,default:''},smsSenderId:{type:String,default:''},
 filterColumns:[String],mappings:[mappingSchema],enabled:{type:Boolean,default:false},draft:{type:Boolean,default:false},
 deletedAt:Date,emailEnabled:{type:Boolean,default:false},emailSenderName:{type:String,default:''},emailSubject:{type:String,default:''},emailHtml:{type:String,default:''},
 // Existing records without an end date remain readable; all configuration writes require one.
 endDate:{type:String,validate:{validator:validRegistrationEndDate,message:'תאריך סיום אינו תקין'}},
 syncTime:{type:String,default:DEFAULT_SYNC_TIME,validate:{validator:validSyncTime,message:'שעת סנכרון אינה תקינה'}},
 scheduleConfiguredAt:Date,lastScheduledDay:String,lastScheduledAttemptAt:Date,lastScheduledRunAt:Date,
 lastRunAt:Date,lastSummary:{type:mongoose.Schema.Types.Mixed,default:null},
},{timestamps:true});
const registrationSchema=new mongoose.Schema({
 integrationId:{type:mongoose.Schema.Types.ObjectId,required:true,index:true},
 sourceKey:{type:String,required:true},tournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament',required:true},
 // The source mapping is immutable after a staff transfer; tournamentId is the current roster.
 sourceTournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament'},
 transfers:[{_id:false,from:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament'},to:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament'},at:Date,by:{type:mongoose.Schema.Types.ObjectId,ref:'User'}}],
 fullName:{type:String,required:true},city:String,playerId:{type:mongoose.Schema.Types.ObjectId,ref:'Player'},
 state:{type:String,enum:['pending','review','registered','removed','superseded'],default:'pending'},
 removedAt:Date,removedBy:{type:mongoose.Schema.Types.ObjectId,ref:'User'},restoredAt:Date,restoredBy:{type:mongoose.Schema.Types.ObjectId,ref:'User'},
 supersededBy:{type:mongoose.Schema.Types.ObjectId,ref:'ExternalRegistration'},sourceNeedsReview:{type:Boolean,default:false},manualReview:{type:Boolean,default:false},sourceMissing:{type:Boolean,default:false},proposedName:String,proposedCity:String,proposedTournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament'},rosterOwned:Boolean,
 assignmentHistory:[{_id:false,from:{type:mongoose.Schema.Types.ObjectId,ref:'Player'},to:{type:mongoose.Schema.Types.ObjectId,ref:'Player'},at:Date,by:{type:mongoose.Schema.Types.ObjectId,ref:'User'},reason:String}],
 smsStatus:{type:String,enum:['pending','sent','failed','sending','uncertain'],default:'pending'},smsSentAt:Date,smsAttemptAt:Date,smsMessageId:String,smsError:String,
 reason:String,candidates:[{type:mongoose.Schema.Types.Mixed}],
 emailStatus:{type:String,enum:['pending','sent','failed','sending','uncertain'],default:'pending'},emailSentAt:Date,emailAttemptAt:Date,emailMessageId:String,emailError:String,ticketViewToken:{type:String,select:false},ticketViewHash:{type:String,select:false,index:true,sparse:true},ticketToken:{type:String,select:false},ticketHash:{type:String,select:false,index:true,sparse:true},
},{timestamps:true});
registrationSchema.index({integrationId:1,sourceKey:1},{unique:true});
registrationSchema.index({playerId:1,sourceTournamentId:1});
registrationSchema.index({playerId:1,'transfers.from':1});
const emailTemplateSchema=new mongoose.Schema({key:{type:String,unique:true},subject:String,html:String,senderName:{type:String,default:''}});
export const RegistrationEmailTemplate=mongoose.model('RegistrationEmailTemplate',emailTemplateSchema);
export const RegistrationIntegration=mongoose.model('RegistrationIntegration',integrationSchema);
export const ExternalRegistration=mongoose.model('ExternalRegistration',registrationSchema);
