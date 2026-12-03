import mongoose from 'mongoose';
const schema=new mongoose.Schema({
 tournamentId:{type:mongoose.Schema.Types.ObjectId,ref:'Tournament',required:true,index:true},
 source:{type:String,enum:['player','user'],required:true},
 registrationId:{type:mongoose.Schema.Types.ObjectId,required:true},
 playerId:{type:mongoose.Schema.Types.ObjectId,ref:'Player',default:null},
 name:{type:String,required:true},city:{type:String,default:''},registeredAt:Date,
 removedAt:{type:Date,required:true},removedBy:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},
 restoredAt:{type:Date,default:null},restoredBy:{type:mongoose.Schema.Types.ObjectId,ref:'User',default:null},
},{timestamps:true});
schema.index({tournamentId:1,source:1,registrationId:1},{unique:true,partialFilterExpression:{restoredAt:null}});
schema.index({tournamentId:1,playerId:1,restoredAt:1});
export default mongoose.model('ClubParticipantRemoval',schema);
