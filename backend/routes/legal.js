const express = require('express');
const LegalPage = require('../models/LegalPage');

const router = express.Router();

router.get('/', async (_req, res, next) => {
  try {
    const pages = await LegalPage.getAllPages();
    res.json({
      pages: pages.map(({ slug, title, content, lastUpdated }) => ({
        slug,
        title,
        content,
        lastUpdated,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const page = await LegalPage.getBySlug(req.params.slug);
    if (!page) {
      return res.status(404).json({ error: 'Legal document not found.' });
    }
    return res.json({
      page: {
        slug: page.slug,
        title: page.title,
        content: page.content,
        lastUpdated: page.lastUpdated,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
