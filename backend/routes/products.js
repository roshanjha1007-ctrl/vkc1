const express = require('express');
const Product = require('../models/Product');
const Review = require('../models/Review');
const StoreSettings = require('../models/StoreSettings');
const { pool } = require('../config/db');

const router = express.Router();

const withAvailableStock = (product) => {
  const {
    reservedQty = 0,
    supplierName: _sn,
    supplierLocation: _sl,
    supplierState: _ss,
    supplierType: _st,
    verifiedSupplier: _vs,
    ...publicProduct
  } = product;
  return {
    ...publicProduct,
    fulfilledBy: 'BulkSetu Private Limited',
    dispatchOrigin: 'Kasna, Greater Noida, Uttar Pradesh',
    stockQty: Math.max(0, Number(product.stockQty || 0) - Number(reservedQty || 0)),
  };
};

/**
 * GET /api/products/settings/public
 * Public storefront settings (seller state for GST preview, delivery thresholds, advance %, storefront copy)
 */
router.get('/settings/public', async (_req, res, next) => {
  try {
    const s = await StoreSettings.getSettings();
    res.json({
      businessName: s.businessName,
      founderName: s.founderName || 'Vivek Bhardwaj',
      address: s.address,
      state: s.state,
      gstin: s.gstin || '',
      supportEmail: s.supportEmail,
      infoEmail: s.infoEmail || 'info@bulksetu.in',
      supportPhone: s.supportPhone,
      advancePercent: s.advancePercent,
      freeDeliveryThreshold: s.freeDeliveryThreshold,
      standardDeliveryFee: s.standardDeliveryFee,
      expressDeliveryFee: s.expressDeliveryFee,
      storefrontCopy: s.storefrontCopy || {},
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/products/categories
 * Category counts
 */
router.get('/categories', async (_req, res, next) => {
  try {
    const stats = await Product.aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          minPrice: { $min: '$basePrice' },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    res.json({ categories: stats.map((c) => ({ name: c._id, count: c.count, minPrice: c.minPrice })) });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/products
 * Full listing with filters: category, search, minPrice, maxPrice, maxMoq, featured, sort
 */
router.get('/', async (req, res, next) => {
  try {
    const {
      category,
      search,
      minPrice,
      maxPrice,
      maxMoq,
      featured,
      sort = 'price_asc',
      page = 1,
      limit = 24,
    } = req.query;

    const filter = { isActive: true };
    if (category) filter.category = { $in: String(category).split(',') };
    if (featured === 'true') filter.isFeatured = true;
    if (minPrice || maxPrice) {
      filter.basePrice = {};
      if (minPrice) filter.basePrice.$gte = Number(minPrice);
      if (maxPrice) filter.basePrice.$lte = Number(maxPrice);
    }
    if (maxMoq) filter.moq = { $lte: Number(maxMoq) };
    if (search) {
      const escaped = String(search).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { category: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
        { sku: { $regex: escaped, $options: 'i' } },
      ];
    }

    const sortMap = {
      price_asc: { basePrice: 1 },
      price_desc: { basePrice: -1 },
      rating_desc: { ratingAvg: -1 },
      newest: { createdAt: -1 },
    };

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(50, Math.max(1, Number(limit) || 24));

    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort(sortMap[sort] || { basePrice: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Product.countDocuments(filter),
    ]);

    res.json({
      products: products.map(withAvailableStock),
      pagination: {
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/products/media/:id
 * Serve admin-uploaded product images stored in PostgreSQL app_media
 */
router.get('/media/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!/^[a-f\d]{24}$/i.test(id)) {
      return res.status(404).json({ error: 'Media not found.' });
    }
    const { rows } = await pool.query('SELECT mime_type, data FROM app_media WHERE id = $1', [id]);
    if (!rows.length) {
      return res.status(404).json({ error: 'Media not found.' });
    }
    res.set('Content-Type', rows[0].mime_type);
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.set('X-Content-Type-Options', 'nosniff');
    return res.send(rows[0].data);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/products/:slugOrId
 * Product detail + reviews
 */
router.get('/:slugOrId', async (req, res, next) => {
  try {
    const key = req.params.slugOrId;
    const query = /^[a-f\d]{24}$/i.test(key) ? { _id: key } : { slug: key };
    const product = await Product.findOne({ ...query, isActive: true }).lean();
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    const reviews = await Review.find({ product: product._id }).sort({ createdAt: -1 }).limit(50).lean();
    res.json({ product: withAvailableStock(product), reviews });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
