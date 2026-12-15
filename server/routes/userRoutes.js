import express from 'express';
import { protect, admin } from '../middleware/authMiddleware.js';
import {
  getUserStats,
  getUserTournaments,
  getUsers,
  updateUser,
  deleteUser,
  issueContentApiToken,
  revokeContentApiToken,
} from '../controllers/userController.js';

const router = express.Router();

router.get('/stats', protect, getUserStats);
router.get('/tournaments', protect, getUserTournaments);

router.route('/')
  .get(protect, admin, getUsers);

router.route('/:id/api-token')
  .post(protect, admin, issueContentApiToken)
  .delete(protect, admin, revokeContentApiToken);

router.route('/:id')
  .put(protect, admin, updateUser)
  .delete(protect, admin, deleteUser);

export default router;