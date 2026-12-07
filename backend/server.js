require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const morgan = require('morgan');
const fs = require('fs');
const path = require('path');

const { connectDB } = require('./config/db');
const { pool } = require('./config/db');
const Order = require('./models/Order');
const WebhookEvent = require('./models/WebhookEvent');
const {
  helmetMiddleware,
  corsMiddleware,
  globalLimiter,
  hppMiddleware,
  xssSanitizer,
} = require('./middleware/security');
const errorHandler = require('./middleware/errorHandler');
const { validateRazorpayConfiguration } = require('./utils/razorpay');

const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const reviewRoutes = require('./routes/reviews');
const adminRoutes = require('./routes/admin');
const legalRoutes = require('./routes/legal');

const app = express();

// Trust only the configured number of trusted reverse-proxy hops. Direct access defaults to no trust.
const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isInteger(trustedProxyHops) || trustedProxyHops < 0) {
  throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.');
}
app.set('trust proxy', trustedProxyHops);
app.disable('x-powered-by');

// Security headers & CORS
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(compression());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Allow larger JSON payloads strictly for admin image uploads before global 250kb limit
app.use('/api/admin/media', express.json({ limit: '4mb' }));

// Body parsing with strict size limit + rawBody capture for Razorpay webhooks
app.use(
  express.json({
    limit: '250kb',
    verify: (req, _res, buf) => {
      if (req.originalUrl.includes('/webhook/razorpay')) {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(cookieParser());
app.use('/api', require('./middleware/csrf'));

// Request sanitization layers
app.use(hppMiddleware);
app.use(xssSanitizer);
app.use('/api', globalLimiter);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'BulkSetu B2B API', timestamp: new Date().toISOString() });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/legal', legalRoutes);

// Render runs the API and built SPA in one web service. Docker Compose continues
// serving the same bundle through Nginx, so this is active only when dist exists.
const frontendDist = path.resolve(__dirname, '../frontend/dist');
const frontendIndex = path.join(frontendDist, 'index.html');
if (fs.existsSync(frontendIndex)) {
  app.use(express.static(frontendDist, { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    res.sendFile(frontendIndex, (err) => { if (err) next(err); });
  });
}

// API and (when no frontend bundle is present) application 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

// Global error handler
app.use(errorHandler);

const PORT = Number(process.env.PORT || 5000);

function validateProductionConfiguration() {
  if (process.env.NODE_ENV !== 'production') return;
  const jwtSecret = process.env.JWT_SECRET || '';
  if (jwtSecret.length < 32 || /change|placeholder|example/i.test(jwtSecret)) {
    throw new Error('JWT_SECRET must be a unique secret of at least 32 characters in production.');
  }
  const origins = (process.env.FRONTEND_URL || '').split(',').map((origin) => origin.trim()).filter(Boolean);
  if (!origins.length || origins.some((origin) => {
    try { return new URL(origin).protocol !== 'https:'; } catch { return true; }
  })) {
    throw new Error('FRONTEND_URL must contain one or more valid HTTPS origins in production.');
  }
  if (trustedProxyHops > 0 && process.env.TRUST_PROXY_HOPS === undefined) {
    throw new Error('Set TRUST_PROXY_HOPS explicitly when deploying behind a trusted proxy.');
  }
}

validateProductionConfiguration();
validateRazorpayConfiguration();
connectDB().then(() => {
  const server = app.listen(PORT, () => {
    console.log(`[BulkSetu API] Running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
  });

  const expireReservations = async () => {
    try {
      await Order.expireUnpaidInventoryReservations();
    } catch {
      console.error('[Inventory Reservation Cleanup] Failed.');
    }
  };
  void expireReservations();
  const reservationTimer = setInterval(expireReservations, 60 * 1000);
  reservationTimer.unref();
  const checkoutCleanupTimer = setInterval(() => {
    Order.expireCheckoutRequests().catch(() => console.error('[Checkout idempotency cleanup] Failed.'));
  }, 60 * 60 * 1000);
  checkoutCleanupTimer.unref();
  const webhookRecoveryTimer = setInterval(() => {
    WebhookEvent.processPending(20).catch(() => console.error('[Webhook recovery] Failed.'));
  }, 10 * 1000);
  webhookRecoveryTimer.unref();

  process.on('SIGTERM', () => {
    console.log('[BulkSetu API] SIGTERM received, shutting down cleanly...');
    clearInterval(reservationTimer);
    clearInterval(checkoutCleanupTimer);
    clearInterval(webhookRecoveryTimer);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  });
});
