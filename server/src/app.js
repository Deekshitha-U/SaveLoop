
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import userRoutes from './routes/userRoutes.js';
import bookmarkRoutes from './routes/bookmarkRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import reminderRoutes from './routes/reminderRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

import { authenticate } from './middleware/authenticate.js';
import { errorHandler } from './middleware/errorHandler.js';
import { httpError } from './utils/httpError.js';

export const app = express();

// Hide Express information
app.disable('x-powered-by');

// Render runs Express behind a reverse proxy.
// Trust one proxy hop on Render only.
if (process.env.RENDER === 'true') {
  app.set('trust proxy', 1);
}

// Security middleware
app.use(helmet());

// Allowed frontend origins
const allowed = (
  process.env.CLIENT_ORIGIN || 'http://localhost:5173'
)
  .split(',')
  .map((s) => s.trim());

// CORS configuration
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowed.includes(origin)) {
        return callback(null, true);
      }

      return callback(
        httpError(403, 'CORS origin not allowed')
      );
    },
  })
);

// Parse JSON requests
app.use(express.json({ limit: '100kb' }));

// HTTP request logging
app.use(morgan('tiny'));

// API rate limiting
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 800,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  })
);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'SaveLoop API',
  });
});

// API routes
app.use('/api/users', userRoutes);
app.use('/api/bookmarks', authenticate, bookmarkRoutes);
app.use('/api/categories', authenticate, categoryRoutes);
app.use('/api/reminders', authenticate, reminderRoutes);
app.use('/api/search', authenticate, searchRoutes);
app.use('/api/ai', authenticate, aiRoutes);
app.use('/api/admin', authenticate, adminRoutes);

// Handle unknown routes
app.use((_req, _res, next) => {
  next(httpError(404, 'Route not found'));
});

// Centralised error handler
app.use(errorHandler);
