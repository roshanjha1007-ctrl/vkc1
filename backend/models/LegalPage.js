const { createModel } = require('./store');
const { VALID_LEGAL_SLUGS, DEFAULT_LEGAL_PAGES } = require('../utils/legalDefaults');

const LegalPage = createModel('LegalPage', 'app_legal_pages', (data) => ({
  ...data,
  slug: String(data.slug || '').trim().toLowerCase(),
}));

LegalPage.VALID_SLUGS = VALID_LEGAL_SLUGS;

LegalPage.ensureDefaults = async function ensureDefaults() {
  for (const page of DEFAULT_LEGAL_PAGES) {
    const existing = await LegalPage.findOne({ slug: page.slug });
    if (!existing) {
      await LegalPage.create(page);
    }
  }
};

LegalPage.getAllPages = async function getAllPages() {
  await LegalPage.ensureDefaults();
  const pages = await LegalPage.find({}).lean();
  const order = new Map(LegalPage.VALID_SLUGS.map((slug, index) => [slug, index]));
  return pages
    .filter((p) => order.has(p.slug))
    .sort((a, b) => order.get(a.slug) - order.get(b.slug));
};

LegalPage.getBySlug = async function getBySlug(slug) {
  const normalized = String(slug || '').trim().toLowerCase();
  if (!LegalPage.VALID_SLUGS.includes(normalized)) return null;
  await LegalPage.ensureDefaults();
  return LegalPage.findOne({ slug: normalized }).lean();
};

module.exports = LegalPage;
module.exports.DEFAULT_LEGAL_PAGES = DEFAULT_LEGAL_PAGES;
