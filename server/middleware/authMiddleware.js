import jwt from 'jsonwebtoken';
import asyncHandler from 'express-async-handler';
import User from '../models/userModel.js';

import { isApiToken, validApiToken, hashApiToken } from '../services/apiToken.js';
import { editorRequestAllowed } from '../services/contentEditorApi.js';

export const protect = asyncHandler(async (req, res, next) => {
  const token = /^Bearer (\S+)$/i.exec(req.headers.authorization || '')?.[1];
  if (!token) { res.status(401); throw new Error('Not authorized, no token'); }
  const apiToken = isApiToken(token);
  let user;
  try {
    if (apiToken) {
      if (!validApiToken(token)) throw new Error('Invalid API token');
      user = await User.findOne({ apiTokenHash: hashApiToken(token), role: 'content_editor' }).select('-password');
    } else {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      user = await User.findById(decoded.id).select('-password');
    }
  } catch {
    res.status(401); throw new Error('Not authorized, token failed');
  }
  if (!user) { res.status(401); throw new Error('Not authorized, no user'); }
  req.user = user;
  const path = req.originalUrl.split('?')[0];
  if (user.role === 'content_editor' &&
      !editorRequestAllowed(req.method,path) &&
      !(!apiToken && req.method === 'GET' && /^\/api\/(?:auth\/profile|site-analytics\/report)\/?$/i.test(path))) {
    res.status(403); throw new Error('Not authorized: content operations only');
  }
  next();
});

// Generic role-based authorization middleware.
// Usage: authorize('admin') or authorize('judge', 'admin')
export const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    res.status(401);
    throw new Error('Not authorized, no user');
  }

  if (!allowedRoles.includes(req.user.role)) {
    res.status(403);
    throw new Error(`Not authorized: requires ${allowedRoles.join(' or ')}`);
  }

  next();
};

// Backward-compatible admin-only middleware
export const admin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403);
    throw new Error('Not authorized as admin');
  }
};