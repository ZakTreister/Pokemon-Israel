import express from 'express';
import asyncHandler from 'express-async-handler';
import { protect, admin, authorize } from '../middleware/authMiddleware.js';
import StaticPageText from '../models/staticPageTextModel.js';
import { staticPageDefaults, staticPageTextFields } from '../services/staticPageTexts.js';

const content = authorize('admin', 'content_editor');
const router = express.Router();
const view = (record) => ({ title: record.title, subtitle: record.subtitle, bodyHtml: record.bodyHtml, ...(record.mobileHtml||record.mobileEnabled?{mobileHtml:record.mobileHtml||'',mobileEnabled:!!record.mobileEnabled}:{}) });

router.get('/:key', asyncHandler(async (req, res) => {
  const defaults = staticPageDefaults(req.params.key);
  const record = await StaticPageText.findById(req.params.key);
  res.json(record ? view(record) : defaults);
}));

router.put('/:key', protect, content, asyncHandler(async (req, res) => {
  staticPageDefaults(req.params.key);
  const fields = staticPageTextFields(req.body);
  const record = await StaticPageText.findOneAndUpdate(
    { _id: req.params.key }, { $set: fields },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );
  res.json(view(record));
}));

export default router;
