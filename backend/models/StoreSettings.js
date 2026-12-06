const { createModel } = require('./store');
const { getPaymentSplitUpgrade } = require('../utils/paymentSplit');

const StoreSettings = createModel('StoreSettings', 'app_store_settings');

function getCompanyProfileUpgrade(settings) {
  if (Number(settings?.companyProfileVersion || 0) >= 1) return null;
  const update = { companyProfileVersion: 1 };
  if (!settings.businessName || settings.businessName === 'BulkSetu Technologies Pvt. Ltd.') {
    update.businessName = 'BulkSetu Private Limited';
  }
  if (!settings.founderName) {
    update.founderName = 'Vivek Bhardwaj';
  }
  if (!settings.gstin || settings.gstin === '27AAACB1234F1Z5') {
    update.gstin = '';
  }
  if (!settings.address || settings.address.includes('APMC Wholesale Market')) {
    update.address = 'Kasna, Greater Noida, Uttar Pradesh - 201310, India';
  }
  if (!settings.state || settings.state === 'Maharashtra') {
    update.state = 'Uttar Pradesh';
  }
  if (!settings.supportEmail) {
    update.supportEmail = 'support@bulksetu.in';
  }
  if (!settings.infoEmail) {
    update.infoEmail = 'info@bulksetu.in';
  }
  if (!settings.supportPhone || settings.supportPhone === '+91 98000 00000') {
    update.supportPhone = '+91 8527552956';
  }
  if (!settings.storefrontCopy) {
    update.storefrontCopy = {
      announcementText: 'Direct 1P B2B Wholesale by BulkSetu Private Limited · Free freight on orders above ₹50,000',
      heroBadge: 'DIRECT B2B WHOLESALE',
      heroTitle: "India's Most Trusted B2B Wholesale Platform",
      heroSubtitle: 'Order wholesale staples directly from BulkSetu Private Limited with tiered slab pricing, MOQ assurance, and automated GST invoices.',
      footerAbout: 'BulkSetu Private Limited supplies direct wholesale staples across India with tiered bulk slab pricing and automated GST billing.',
    };
  }
  return update;
}

StoreSettings.getSettings = async function getSettings() {
  let settings = await StoreSettings.findOne({ singletonKey: 'GLOBAL_SETTINGS' });
  if (!settings) settings = await StoreSettings.create({ singletonKey: 'GLOBAL_SETTINGS' });

  const splitMigration = getPaymentSplitUpgrade(settings);
  if (splitMigration) {
    settings = await StoreSettings.findOneAndUpdate(
      { _id: settings._id, paymentSplitVersion: { $ne: 3 } },
      { $set: splitMigration },
      { new: true }
    ) || await StoreSettings.findById(settings._id);
  }

  const profileMigration = getCompanyProfileUpgrade(settings);
  if (profileMigration) {
    settings = await StoreSettings.findOneAndUpdate(
      { _id: settings._id, companyProfileVersion: { $ne: 1 } },
      { $set: profileMigration },
      { new: true }
    ) || await StoreSettings.findById(settings._id);
  }

  return settings;
};

module.exports = StoreSettings;
