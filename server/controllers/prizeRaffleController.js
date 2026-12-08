import asyncHandler from 'express-async-handler';
import { randomInt } from 'node:crypto';
import Tournament from '../models/tournamentModel.js';
import { completedClubRaffle, raffleRows, raffleEligible } from '../../shared/prizeRaffle.js';

const duration = 6500;
const completedFilter = id => ({
  _id: id, type: { $in: ['quarterly', null] }, source: 'live',
  engineVersion: 'swiss-v1', status: 'completed', phase: 'completed'
});
const emptyState = {version: 0, visible: false, config: {excludeTop: 8, excludedIds: [], prizeCount: 3}, winners: [], spin: null};
async function load(req, res) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) { res.status(404).json({message:'הטורניר אינו זמין להגרלה'}); return null; }
  const t = await Tournament.findOne(completedFilter(req.params.id)).select('type source engineVersion status phase rounds finalStandings prizeRaffle').lean();
  if (!completedClubRaffle(t)) { res.status(404).json({message:'הגרלה זמינה רק בטורניר חוגים שהסתיים'}); return null; }
  return {rows: raffleRows(t), state: t.prizeRaffle || emptyState};
}

export const getPrizeRaffle = asyncHandler(async (req,res) => {
  const snapshot = await load(req,res);
  if (snapshot) res.json(snapshot);
});

export const changePrizeRaffle = asyncHandler(async (req,res) => {
  const snapshot = await load(req,res);
  if (!snapshot) return;
  const {rows,state} = snapshot;
  const {action,expectedVersion,config} = req.body || {};
  if (expectedVersion !== state.version) return res.status(409).json({message:'ההגרלה השתנתה במכשיר אחר. רעננו את הנתונים.'});
  if (!['show','hide','draw'].includes(action)) return res.status(400).json({message:'פעולה לא תקינה'});
  const now = Date.now();
  if (state.spin && now < state.spin.startedAt + duration) return res.status(409).json({message:'המתינו לסיום הסיבוב'});
  let next = {...state, version: state.version + 1};
  if (action === 'hide') {
    next = {...next, visible: false, spin: null};
  } else {
    const ids = new Set(rows.map(row => row.player));
    if (!config || !Number.isInteger(config.excludeTop) || config.excludeTop < 0 || config.excludeTop > Math.max(8, rows.length) ||
        !Number.isInteger(config.prizeCount) || config.prizeCount < Math.max(1,state.winners.length) || config.prizeCount > Math.max(3,rows.length) ||
        !Array.isArray(config.excludedIds) || config.excludedIds.some(id => typeof id !== 'string' || !ids.has(id))) {
      return res.status(400).json({message:'הגדרות ההגרלה אינן תקינות'});
    }
    const clean = {excludeTop:config.excludeTop, prizeCount:config.prizeCount, excludedIds:[...new Set(config.excludedIds)]};
    next = {...next, visible:true, config:clean, spin:null};
    if (action === 'draw') {
      const pool = raffleEligible(rows,clean,state.winners);
      if (!pool.length || state.winners.length >= clean.prizeCount) return res.status(400).json({message:'אין עוד פרסים או משתתפים זכאים'});
      const winner = pool[randomInt(pool.length)];
      // The authoritative result is committed atomically before any animation.
      next.winners = [...state.winners,{...winner,drawnAt:now}];
      next.spin = {pool, winnerId:winner.player, startedAt:now, duration};
    }
  }
  const versionFilter = state.version === 0 ? {'prizeRaffle.version':{$exists:false}} : {'prizeRaffle.version':state.version};
  const result = await Tournament.updateOne({...completedFilter(req.params.id),...versionFilter},{$set:{prizeRaffle:next}});
  if (!result.modifiedCount) return res.status(409).json({message:'ההגרלה השתנתה במכשיר אחר. רעננו את הנתונים.'});
  res.json({rows,state:next});
});
