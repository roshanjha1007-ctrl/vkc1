const { createModel } = require('./store');
const { pool } = require('../config/db');

const Product = createModel('Product', 'app_products', (data) => ({
  ...data,
  sku: String(data.sku || '').trim().toUpperCase(),
  slug: String(data.slug || '').trim().toLowerCase(),
}));

Product.updateCatalogItem = async (productId, fields) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('SELECT data FROM app_products WHERE id = $1 FOR UPDATE', [String(productId)]);
    if (!result.rowCount) {
      const err = new Error('Product not found.');
      err.statusCode = 404;
      throw err;
    }
    const current = result.rows[0].data;
    if (fields.stockQty !== undefined && Number(fields.stockQty) < Number(current.reservedQty || 0)) {
      const err = new Error('Stock quantity cannot be lower than inventory currently reserved for checkout.');
      err.statusCode = 409;
      throw err;
    }
    const updated = {
      ...current,
      ...fields,
      sku: fields.sku === undefined ? current.sku : String(fields.sku).trim().toUpperCase(),
      slug: fields.slug === undefined ? current.slug : String(fields.slug).trim().toLowerCase(),
      reservedQty: Number(current.reservedQty || 0),
      updatedAt: new Date().toISOString(),
    };
    await client.query('UPDATE app_products SET data = $1, updated_at = $2 WHERE id = $3', [updated, updated.updatedAt, String(productId)]);
    await client.query('COMMIT');
    return updated;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

Product.updateRating = async (productId, ratingAvg, ratingCount) => {
  await pool.query(
    `UPDATE app_products
       SET data = jsonb_set(
         jsonb_set(data, '{ratingAvg}', to_jsonb($1::numeric), true),
         '{ratingCount}', to_jsonb($2::integer), true
       ), updated_at = NOW()
     WHERE id = $3`,
    [ratingAvg, ratingCount, String(productId)]
  );
};

module.exports = Product;
