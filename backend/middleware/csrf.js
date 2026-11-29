const crypto = require('crypto');

const COOKIE_NAME = 'bs_csrf';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const WEBHOOK_PATH = '/api/orders/webhook/razorpay';

function secret() {
  return process.env.CSRF_SECRET || process.env.JWT_SECRET || 'dev_only_csrf_secret_change_in_production';
}

function signNonce(nonce) {
  return crypto.createHmac('sha256', secret()).update(nonce).digest('hex');
}

function createCsrfToken(nonce = crypto.randomBytes(24).toString('hex')) {
  return `${nonce}.${signNonce(nonce)}`;
}

function isValidCsrfToken(token) {
  if (typeof token !== 'string') return false;
  const separator = token.lastIndexOf('.');
  if (separator < 1) return false;
  const nonce = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  if (!/^[a-f0-9]{48}$/i.test(nonce) || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const supplied = Buffer.from(signature, 'hex');
  const expected = Buffer.from(signNonce(nonce), 'hex');
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

function csrfProtection(req, res, next) {
  const current = req.cookies?.[COOKIE_NAME];
  const token = isValidCsrfToken(current) ? current : createCsrfToken();
  if (token !== current) {
    const secure = process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production';
    res.cookie(COOKIE_NAME, token, {
      httpOnly: false,
      secure,
      sameSite: 'strict',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  if (SAFE_METHODS.has(req.method) || req.originalUrl.split('?')[0] === WEBHOOK_PATH) return next();
  if (!req.cookies?.bs_token) return next();
  if (!isValidCsrfToken(current) || req.get('X-CSRF-Token') !== current) {
    return res.status(403).json({ error: 'CSRF validation failed. Refresh the page and try again.' });
  }
  return next();
}

module.exports = csrfProtection;
module.exports.createCsrfToken = createCsrfToken;
module.exports.isValidCsrfToken = isValidCsrfToken;
