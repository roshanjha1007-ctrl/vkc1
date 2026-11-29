function calculateDashboardMetrics(orders, productCount, buyers) {
  const settledStatuses = new Set([
    'PENDING_ADMIN_APPROVAL', 'CONFIRMED', 'DELIVERED', 'COMPLETED', 'CANCEL_REQUESTED', 'RETURN_REQUESTED',
  ]);
  const eligible = orders.filter((order) =>
    settledStatuses.has(order.status) && order.advancePayment?.status === 'PAID'
  );
  let totalGmv = 0;
  let totalCollected = 0;
  let pendingBalanceReceivable = 0;
  let pendingApprovals = 0;
  let openRequests = 0;

  for (const order of eligible) {
    totalGmv += Number(order.grandTotal || 0);
    if (order.balancePayment?.status !== 'PAID') {
      pendingBalanceReceivable += Number(order.balancePayment?.amount || 0);
    }
    if (order.status === 'PENDING_ADMIN_APPROVAL') pendingApprovals += 1;
    if (['CANCEL_REQUESTED', 'RETURN_REQUESTED'].includes(order.status)) openRequests += 1;
  }

  // Collected cash is independent of fulfillment status: canceled/returned orders
  // remain collected until their provider refund is confirmed as processed.
  for (const order of orders) {
    const collected =
      (order.advancePayment?.status === 'PAID' ? Number(order.advancePayment.amount || 0) : 0) +
      (order.balancePayment?.status === 'PAID' ? Number(order.balancePayment.amount || 0) : 0);
    const refunds = Array.isArray(order.refunds) ? order.refunds : [];
    const processedRefunds = refunds
      .filter((refund) => ['processed', 'success'].includes(String(refund.status).toLowerCase()))
      .reduce((sum, refund) => sum + Number(refund.amount || 0), 0);
    const legacyProcessedRefund = refunds.length === 0 && String(order.refund?.status || '').toUpperCase() === 'PROCESSED'
      ? Number(order.refund.amount || 0)
      : 0;
    totalCollected += Math.max(0, collected - processedRefunds - legacyProcessedRefund);
  }

  return {
    totalOrders: orders.length,
    paidGmvOrders: eligible.length,
    unpaidOrders: orders.filter((order) => order.status === 'AWAITING_ADVANCE').length,
    expiredOrders: orders.filter((order) => order.status === 'EXPIRED').length,
    inventoryReviewOrders: orders.filter((order) => order.status === 'INVENTORY_REVIEW').length,
    cancelledOrders: orders.filter((order) => order.status === 'CANCELLED').length,
    returnedOrders: orders.filter((order) => order.status === 'RETURNED').length,
    totalGmv: Math.round(totalGmv * 100) / 100,
    totalCollected: Math.round(totalCollected * 100) / 100,
    pendingBalanceReceivable: Math.round(pendingBalanceReceivable * 100) / 100,
    pendingApprovals,
    openRequests,
    productCount,
    activeBuyers: buyers.filter((buyer) => buyer.role === 'buyer' && buyer.isActive).length,
  };
}

module.exports = { calculateDashboardMetrics };
