import { paginate, tournamentQuery } from '../services/pagination.js';
import { tournamentLifecycle, clubDateKey, isTournamentDay } from '../../shared/tournamentDomain.js';
import asyncHandler from 'express-async-handler';
import Tournament from '../models/tournamentModel.js';
import { notifyTournament } from '../services/tournamentLive.js';
export const getManagedTournaments = asyncHandler(async (req, res) => {
  const result = await paginate(
    Tournament,
    tournamentQuery(req.query),
    req.query,
    (q) =>
      q
        .select(
          'title date location type status phase engineVersion team teamNameSnapshot currentParticipants source revision eventId'+(req.user.role==='admin'?' description image doorsOpenTime gamesStartTime estimatedEndTime':''),
        )
        .sort({ date: -1, _id: -1 }),
  );
  res.json({
    ...result,
    items: result.items.map((t) => ({
      ...t.toJSON(),
      type: t.type || 'quarterly',
      lifecycle: tournamentLifecycle(t),
      canManage:
        req.user.role === 'admin' ||
        (['quarterly', null].includes(t.type) && t.status !== 'completed') ||
        (t.engineVersion === 'swiss-v1' &&
          t.source === 'live' &&
          ['setup', 'running'].includes(t.phase) &&
          t.status !== 'completed'),
    })),
  });
});
export const deleteTournament = asyncHandler(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
    res.status(404);
    throw new Error('Tournament not found');
  }
  const permanent = req.query.permanent === 'true';
  const tournament = permanent
    ? await Tournament.findByIdAndDelete(req.params.id).setOptions({
        includeDeleted: true,
      })
    : await Tournament.findOneAndUpdate(
        { _id: req.params.id },
        {
          $set: { deletedAt: new Date(), deletedBy: req.user._id },
          $inc: { revision: 1, __v: 1 },
        },
        { new: true },
      );
  if (!tournament) {
    res.status(404);
    throw new Error('Tournament not found');
  }
  notifyTournament(req, tournament, true);
  res.json({
    message: permanent
      ? 'Tournament permanently deleted'
      : 'Tournament deleted',
  });
});

/** Staff dashboard: today's clubs from midnight Israel time, plus ongoing clubs from earlier days. */
export const getDashboardClubTournaments=asyncHandler(async(req,res)=>{
 const now=new Date(),today=clubDateKey(now);
 const nominal=new Date(today+'T00:00:00Z').getTime();
 // Broad UTC window covers all Israel offsets; filter by exact local date afterwards.
 const rows=await Tournament.find({type:{$in:['quarterly',null]},$or:[
   {date:{$gte:new Date(nominal-86400000),$lt:new Date(nominal+86400000)}},
   {phase:'running',status:{$ne:'completed'}}
 ]}).select('title date location type status phase engineVersion').sort({date:1,_id:1});
 res.set('Cache-Control','no-store').json(rows.filter(t=>clubDateKey(t.date)===today||
   (t.phase==='running'&&t.status!=='completed')).map(t=>({
   id:t.id,title:t.title,date:t.date,location:t.location,phase:t.phase,status:t.status,lifecycle:tournamentLifecycle(t,now)
 })));
});

// Read-only staff discovery for combined score reporting.
export const getCombinedReportTournaments=asyncHandler(async(req,res)=>{
  const docs=await Tournament.find({type:{$in:['quarterly','team_internal','inter_team']},
    source:'live',engineVersion:'swiss-v1',phase:'running',status:{$ne:'completed'}})
    .select('title type phase status').sort({date:-1,_id:1}).lean();
  res.set('Cache-Control','no-store').json(docs.map(t=>({
    id:String(t._id),title:t.title,type:t.type,phase:t.phase,status:t.status
  })));
});

// Actual close time, not the scheduled date or when the first round started.
// A read-only list for both staff roles; the wheel never writes to the server.
export const getDashboardCompletedTournaments=asyncHandler(async(req,res)=>{
  const now=new Date(), day=new Date(clubDateKey(now)+'T00:00:00Z').getTime();
  const docs=await Tournament.find({type:{$in:['quarterly','team_internal','inter_team']},source:'live',
    engineVersion:'swiss-v1',phase:'completed',status:'completed',
    closedAt:{$gte:new Date(day-86400000),$lt:new Date(day+86400000)}})
    .select('title type closedAt').sort({closedAt:-1,_id:1}).lean();
  res.set('Cache-Control','no-store').json(docs.filter(t=>isTournamentDay(t.closedAt,now)).map(t=>({
    id:String(t._id),title:t.title,type:t.type
  })));
});
