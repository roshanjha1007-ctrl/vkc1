function inspectPriceSlabs(slabs, moq) {
  const issues = [];
  if (!Array.isArray(slabs) || slabs.length === 0) return ['At least one price slab is required.'];
  if (!Number.isInteger(moq) || moq < 1) issues.push('MOQ must be a positive whole number.');

  const ordered = [...slabs].sort((a, b) => Number(a.minQty) - Number(b.minQty));
  if (Number(ordered[0]?.minQty) !== Number(moq)) {
    issues.push('The first price slab must start at the product MOQ.');
  }
  ordered.forEach((slab, index) => {
    const min = Number(slab.minQty);
    const max = slab.maxQty == null ? null : Number(slab.maxQty);
    if (!Number.isInteger(min) || min < 1) issues.push(`Slab ${index + 1} minimum quantity must be a positive whole number.`);
    if (max !== null && (!Number.isInteger(max) || max < min)) {
      issues.push(`Slab ${index + 1} maximum quantity must be a whole number greater than or equal to its minimum.`);
    }
    if (!Number.isFinite(Number(slab.price)) || Number(slab.price) <= 0) {
      issues.push(`Slab ${index + 1} price must be greater than zero.`);
    }
    if (index < ordered.length - 1) {
      if (max === null) issues.push('Only the final price slab may have no maximum quantity.');
      else if (Number(ordered[index + 1].minQty) !== max + 1) {
        issues.push(`Slabs ${index + 1} and ${index + 2} must be adjacent and must not overlap.`);
      }
    } else if (max !== null) {
      issues.push('The final price slab must have no maximum quantity.');
    }
  });
  return issues;
}

function getQuantityIncrement(product) {
  const configured = Number(product?.quantityIncrement);
  if (Number.isInteger(configured) && configured > 0) return configured;
  const pack = String(product?.packSize || '').match(/^\s*(\d+(?:\.\d+)?)\s*(kg|kgs|l|litre|litres)?\b/i);
  const packUnit = pack?.[2]?.toLowerCase();
  const productUnit = String(product?.unit || '').toLowerCase();
  if (pack && (!packUnit || (productUnit === 'kg' && ['kg', 'kgs'].includes(packUnit)) || (productUnit === 'litre' && ['l', 'litre', 'litres'].includes(packUnit)))) {
    const size = Number(pack[1]);
    if (Number.isInteger(size) && size > 0) return size;
  }
  return 1;
}

function normalizeQuantity(product, requested, available = Number(product?.stockQty)) {
  const step = getQuantityIncrement(product);
  const min = Number(product?.moq || 1);
  const stock = Number(available || 0);
  if (stock < min) return 0;
  const value = Number(requested);
  const safeValue = Number.isFinite(value) ? value : min;
  const stepped = min + Math.round((safeValue - min) / step) * step;
  const max = min + Math.floor((stock - min) / step) * step;
  return Math.min(max, Math.max(min, stepped));
}

module.exports = { inspectPriceSlabs, getQuantityIncrement, normalizeQuantity };
