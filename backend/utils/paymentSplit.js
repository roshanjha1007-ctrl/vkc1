function getPaymentSplitUpgrade(settings) {
  const version = Number(settings?.paymentSplitVersion || 1);
  if (version >= 3) return null;
  const update = { paymentSplitVersion: 3 };
  if ((version === 1 && Number(settings.advancePercent) === 10) ||
      (version === 2 && Number(settings.advancePercent) === 40)) {
    update.advancePercent = 30;
  }
  return update;
}

module.exports = { getPaymentSplitUpgrade };
