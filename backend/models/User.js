const { createModel } = require('./store');
const { pool } = require('../config/db');

const User = createModel('User', 'app_users', (data) => ({
  ...data,
  email: String(data.email || '').trim().toLowerCase(),
  gstin: String(data.gstin || '').trim().toUpperCase(),
}));

User.setActivation = async (userId, isActive) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('SELECT data FROM app_users WHERE id = $1 FOR UPDATE', [String(userId)]);
    if (!result.rowCount || result.rows[0].data.role !== 'buyer') {
      await client.query('ROLLBACK');
      return null;
    }
    const user = result.rows[0].data;
    if (user.isActive !== isActive && !isActive) user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.isActive = isActive;
    user.updatedAt = new Date().toISOString();
    await client.query('UPDATE app_users SET data = $1, updated_at = $2 WHERE id = $3', [user, user.updatedAt, String(userId)]);
    await client.query('COMMIT');
    return { id: user._id, isActive: user.isActive };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally { client.release(); }
};

module.exports = User;
