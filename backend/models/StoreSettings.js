const { createModel } = require('./store');

const StoreSettings = createModel('StoreSettings', 'app_store_settings');
StoreSettings.getSettings = async function getSettings() {
  let settings = await StoreSettings.findOne({ singletonKey: 'GLOBAL_SETTINGS' });
  if (!settings) settings = await StoreSettings.create({ singletonKey: 'GLOBAL_SETTINGS' });
  if (Number(settings.paymentSplitVersion || 1) < 2) {
    const migration = { paymentSplitVersion: 2 };
    // Upgrade the previous default while preserving any explicitly customized split.
    if (Number(settings.advancePercent) === 10) migration.advancePercent = 40;
    settings = await StoreSettings.findOneAndUpdate(
      { _id: settings._id, paymentSplitVersion: { $ne: 2 } },
      { $set: migration },
      { new: true }
    ) || await StoreSettings.findById(settings._id);
  }
  return settings;
};

module.exports = StoreSettings;
