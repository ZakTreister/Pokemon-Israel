import express from 'express';
import { protect, admin, authorize } from '../middleware/authMiddleware.js';
import {
  getUpdates,
  getManagedUpdates,
  addUpdateAsset,
  deleteUpdateAsset,
  changeUpdateAsset,
  getUpdate,
  createUpdate,
  updateUpdate,
  deleteUpdate,
} from '../controllers/updateController.js';

const content = authorize('admin', 'content_editor');
const router = express.Router();
router.post('/:id/media',protect, content,addUpdateAsset);
router.put('/:id/media/:assetId',protect, content,changeUpdateAsset);
router.delete('/:id/media/:assetId',protect,admin,deleteUpdateAsset);
router.get('/management', protect, content, getManagedUpdates);

router.route('/')
  .get(getUpdates)
  .post(protect, content, createUpdate);

router.route('/:id')
  .get(getUpdate)
  .put(protect, content, updateUpdate)
  .delete(protect, admin, deleteUpdate);

export default router;