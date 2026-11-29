const express = require('express');
const { z } = require('zod');
const Review = require('../models/Review');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().min(3).max(120),
  comment: z.string().min(5).max(1200),
});

async function recalcProductRating(productId) {
  const stats = await Review.aggregate([
    { $match: { product: productId } },
    { $group: { _id: '$product', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const avg = stats[0] ? Math.round(stats[0].avg * 10) / 10 : 0;
  const count = stats[0] ? stats[0].count : 0;
  await Product.updateRating(productId, avg, count);
}

router.post('/:productId', protect, validate(reviewSchema), async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.productId);
    if (!product || !product.isActive) return res.status(404).json({ error: 'Product not found.' });

    const hasPurchased = await Order.exists({
      buyer: req.user._id,
      'items.product': product._id,
      paymentStatus: { $in: ['ADVANCE_PAID', 'PAID_IN_FULL'] },
      status: { $nin: ['CANCELLED', 'RETURNED', 'INVENTORY_REVIEW'] },
    });

    const review = await Review.findOneAndUpdate(
      { product: product._id, user: req.user._id },
      {
        product: product._id,
        user: req.user._id,
        businessName: req.user.businessName,
        rating: req.body.rating,
        title: req.body.title,
        comment: req.body.comment,
        verifiedPurchase: Boolean(hasPurchased),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await recalcProductRating(product._id);
    res.status(201).json({ review });
  } catch (err) {
    next(err);
  }
});

router.delete('/:reviewId', protect, async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.reviewId);
    if (!review) return res.status(404).json({ error: 'Review not found.' });
    if (String(review.user) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to delete this review.' });
    }
    const productId = review.product;
    await review.deleteOne();
    await recalcProductRating(productId);
    res.json({ message: 'Review deleted.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
