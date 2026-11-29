const { createModel } = require('./store');
const { getPaymentSplitUpgrade } = require('../utils/paymentSplit');

const StoreSettings = createModel('StoreSettings', 'app_store_settings');
StoreSettings.getSettings = async function getSettings() {
  let settings = await StoreSettings.findOne({ singletonKey: 'GLOBAL_SETTINGS' });
  if (!settings) settings = await StoreSettings.create({ singletonKey: 'GLOBAL_SETTINGS' });
  const migration = getPaymentSplitUpgrade(settings);
  if (migration) {
    settings = await StoreSettings.findOneAndUpdate(
      { _id: settings._id, paymentSplitVersion: { $ne: 3 } },
      { $set: migration },
      { new: true }
    ) || await StoreSettings.findById(settings._id);
  }
  return settings;
};

module.exports = StoreSettings;
