export function getOrderSplitPercentages(order) {
  const total = Number(order?.grandTotal || 0);
  const advanceAmount = Number(order?.advancePayment?.amount || 0);
  const balanceAmount = Number(order?.balancePayment?.amount || 0);
  const advancePercent = Number(order?.advancePayment?.percent ?? (total > 0 ? Math.round((advanceAmount / total) * 100) : 30));
  const balancePercent = Number(order?.balancePayment?.percent ?? (total > 0 ? Math.round((balanceAmount / total) * 100) : 70));
  return { advancePercent, balancePercent };
}
