const errorHandler = (err, _req, res, _next) => {
  const statusCode = err.statusCode || (err.name === 'ValidationError' ? 400 : 500);
  const isProd = process.env.NODE_ENV === 'production';

  if (err.code === 11000 || err.code === '23505') {
    return res.status(409).json({ error: 'Duplicate value for a unique field.' });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource identifier.' });
  }

  // Never leak SQL/Postgres internals or stack details in production
  const isDatabaseError = typeof err.code === 'string' && /^(?:08|22|23|42|53|54|57)/.test(err.code);
  const safeCode = /^[A-Z0-9_]+$/i.test(String(err.code || err.name || '')) ? (err.code || err.name) : 'SERVER_ERROR';
  if (!isProd || statusCode >= 500) {
    console.error(`[Error ${statusCode}] ${safeCode}`);
  }

  const publicMessage =
    isProd && (statusCode >= 500 || isDatabaseError)
      ? 'An unexpected error occurred. Please try again.'
      : err.message;

  return res.status(statusCode).json({ error: publicMessage });
};

module.exports = errorHandler;
