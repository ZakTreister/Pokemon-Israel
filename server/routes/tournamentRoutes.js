import express from 'express';
import { getPrizeRaffle, changePrizeRaffle } from '../controllers/prizeRaffleController.js';
import { startClubTournament } from '../controllers/clubTournamentRoundsController.js';
import { getRoundTimer, updateRoundTimer, getPresentationTournament, updatePresentationTimers } from '../controllers/roundTimerController.js';
import { getClubParticipants, addClubParticipant, removeClubParticipant, restoreClubParticipant, setClubCheckIn, checkInTicket, transferTicket } from '../controllers/clubParticipantsController.js';
import {
  getInternalTournament, changeInternalParticipants, pairRound,
  cancelLatestRound, editRoundPairings, enterMatchResult, closeInternalTournament,
} from '../controllers/internalTournamentController.js';
import { protect, admin, authorize } from '../middleware/authMiddleware.js';
import {
  getTournaments,
  getTournamentSummary,
  getLiveClubTournaments,
  getOwnRegistration,
  getLegacyManagedTournaments,
  getLegacyManagedTournament,
  getTournamentById,
  createTournament,
  updateTournament,
  updateTournamentDetails,
  getTournamentDetailsForEdit,
  registerForTournament,
  unregisterFromTournament,
  addParticipant,
  removeParticipant,
  submitTournamentResults,
  getTournamentResults,
} from '../controllers/tournamentController.js';

import {
  getManagedTournaments,
  getCombinedReportTournaments,
  getDashboardClubTournaments,
  deleteTournament,
} from '../controllers/tournamentManagementController.js';
const router = express.Router();
router.get('/management/club-dashboard', protect, authorize('admin','judge'), getDashboardClubTournaments);
router.get('/management/legacy', protect, admin, getLegacyManagedTournaments);
router.get(
  '/management/legacy/:id',
  protect,
  admin,
  getLegacyManagedTournament,
);
router.get(
  '/management',
  protect,
  authorize('admin', 'judge'),
  getManagedTournaments,
);

router.get('/management/:id/details', protect, admin, getTournamentDetailsForEdit);
router.put('/management/:id/details', protect, admin, updateTournamentDetails);
router.get('/summary', getTournamentSummary);
router.get('/live', getLiveClubTournaments);
const clubRoundScope = (req, res, next) => { req.clubSwiss = true; next(); };
const staff = [protect, authorize('admin', 'judge')];
router.get('/combined-report/tournaments', ...staff, getCombinedReportTournaments);
router.get('/presentation/:id', ...staff, getPresentationTournament);
router.put('/presentation/timers', ...staff, updatePresentationTimers);
router.get('/:id/prize-raffle', ...staff, getPrizeRaffle);
router.post('/:id/prize-raffle', ...staff, changePrizeRaffle);
router.post('/check-in/scan', ...staff, checkInTicket);
router.post('/check-in/transfer', ...staff, transferTicket);
router.get('/:id/club-participants', ...staff, getClubParticipants);
router.post('/:id/club-participants', ...staff, addClubParticipant);
router.delete('/:id/club-participants/:source/:registrationId', ...staff, removeClubParticipant);
router.put('/:id/club-participants/:source/:registrationId/check-in', ...staff, setClubCheckIn);
router.post('/:id/club-participants/removed/:removalId/restore', ...staff, restoreClubParticipant);
router.post('/:id/club-participants/ticket-check-in', ...staff, checkInTicket);
router.post('/:id/start', ...staff, startClubTournament);
const clubTimerScope = (req, res, next) => { req.timerType = 'quarterly'; next(); };
router.get('/:id/round-management/rounds/:roundNumber/timer', ...staff, clubTimerScope, getRoundTimer);
router.put('/:id/round-management/rounds/:roundNumber/timer', ...staff, clubTimerScope, updateRoundTimer);
router.get('/:id/round-management', ...staff, clubRoundScope, getInternalTournament);
router.put('/:id/round-management/participants', ...staff, clubRoundScope, changeInternalParticipants);
router.post('/:id/round-management/rounds', ...staff, clubRoundScope, pairRound);
router.delete('/:id/round-management/rounds/:roundNumber', ...staff, clubRoundScope, cancelLatestRound);
router.put('/:id/round-management/rounds/:roundNumber/pairings', ...staff, clubRoundScope, editRoundPairings);
router.put('/:id/round-management/rounds/:roundNumber/matches/:matchId', ...staff, clubRoundScope, enterMatchResult);
router.post('/:id/round-management/close', ...staff, clubRoundScope, closeInternalTournament);

router.route('/').get(getTournaments).post(protect, admin, createTournament);

router
  .route('/:id')
  .get(getTournamentById)
  .put(protect, admin, updateTournament)
  .delete(protect, admin, deleteTournament);

router
  .route('/:id/register')
  .get(protect, getOwnRegistration)
  .post(protect, registerForTournament)
  .delete(protect, unregisterFromTournament);

router.route('/:id/participants').post(protect, admin, addParticipant);

router.delete(
  '/:id/participants/:participantId',
  protect,
  admin,
  removeParticipant,
);

router
  .route('/:id/results')
  .get(getTournamentResults)
  .post(protect, admin, submitTournamentResults);

export default router;
