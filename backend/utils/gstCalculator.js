/**
 * Pure server-side pricing, bulk slab resolution, Indian GST (CGST/SGST vs IGST),
 * and configurable advance/balance payment split calculator.
 * Never trusts client-submitted prices or tax totals.
 */

const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;
const { inspectPriceSlabs } = require('./priceSlabs');

/**
 * Resolves unit price from a product's quantity priceSlabs.
 * Slabs are sorted descending by minQty so the highest qualifying slab wins.
 */
function resolveSlabPrice(product, quantity) {
  const issues = inspectPriceSlabs(product.priceSlabs || [], Number(product.moq));
  if (issues.length) {
    const err = new Error(`Product ${product.name || product.sku || ''} has invalid pricing configuration: ${issues[0]}`);
    err.statusCode = 409;
    throw err;
  }
  const slabs = [...(product.priceSlabs || [])].sort((a, b) => b.minQty - a.minQty);
  for (const slab of slabs) {
    const meetsMin = quantity >= slab.minQty;
    const meetsMax = slab.maxQty === null || slab.maxQty === undefined || quantity <= slab.maxQty;
    if (meetsMin && meetsMax) {
      return round2(slab.price);
    }
  }
  return round2(product.basePrice);
}

/**
 * Calculates full GST breakdown and payment split for an order.
 * @param {Array<{product: Object, quantity: number}>} lineInputs
 * @param {string} buyerState
 * @param {string} deliverySpeed - 'standard' | 'express'
 * @param {Object} settings - StoreSettings document
 */
function calculateOrderTotals(lineInputs, buyerState, deliverySpeed, settings) {
  const sellerState = (settings.state || 'Uttar Pradesh').trim().toLowerCase();
  const normalizedBuyerState = (buyerState || '').trim().toLowerCase();
  const isIntraState = normalizedBuyerState === sellerState;
  const gstType = isIntraState ? 'INTRA_STATE' : 'INTER_STATE';

  let subtotal = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;
  let totalGst = 0;

  const items = lineInputs.map(({ product, quantity }) => {
    const unitPrice = resolveSlabPrice(product, quantity);
    const taxableAmount = round2(unitPrice * quantity);
    const gstRate = Number(product.gstRate || 0);
    const itemGst = round2((taxableAmount * gstRate) / 100);

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (isIntraState) {
      cgstAmount = round2(itemGst / 2);
      sgstAmount = round2(itemGst - cgstAmount);
    } else {
      igstAmount = itemGst;
    }

    const lineTotal = round2(taxableAmount + itemGst);

    subtotal = round2(subtotal + taxableAmount);
    totalCgst = round2(totalCgst + cgstAmount);
    totalSgst = round2(totalSgst + sgstAmount);
    totalIgst = round2(totalIgst + igstAmount);
    totalGst = round2(totalGst + itemGst);

    return {
      product: product._id,
      slug: product.slug || '',
      sku: product.sku,
      name: product.name,
      images: Array.isArray(product.images) ? product.images : [],
      packSize: product.packSize,
      unit: product.unit,
      hsnCode: product.hsnCode,
      quantity,
      unitPrice,
      taxableAmount,
      gstRate,
      cgstAmount,
      sgstAmount,
      igstAmount,
      totalGst: itemGst,
      lineTotal,
    };
  });

  const freeThreshold = Number(settings.freeDeliveryThreshold ?? 50000);
  let deliveryFee = 0;
  if (deliverySpeed === 'express') {
    deliveryFee = Number(settings.expressDeliveryFee ?? 2400);
  } else if (subtotal < freeThreshold) {
    deliveryFee = Number(settings.standardDeliveryFee ?? 1200);
  }

  const grandTotal = round2(subtotal + totalGst + deliveryFee);

  const advancePercent = Number(settings.advancePercent ?? 30);
  const balancePercent = round2(100 - advancePercent);
  const advanceAmount = round2((grandTotal * advancePercent) / 100);
  const balanceAmount = round2(grandTotal - advanceAmount);

  return {
    items,
    gstType,
    subtotal,
    totalCgst,
    totalSgst,
    totalIgst,
    totalGst,
    deliveryFee,
    grandTotal,
    advancePercent,
    advanceAmount,
    balancePercent,
    balanceAmount,
  };
}

module.exports = { round2, resolveSlabPrice, calculateOrderTotals };
