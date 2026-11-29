function inspectPriceSlabs(slabs, moq) {
  const issues = [];
  if (!Array.isArray(slabs) || slabs.length === 0) return ['At least one price slab is required.'];
  if (!Number.isSafeInteger(moq) || moq < 1) issues.push('MOQ must be a positive whole number.');

  const ordered = [...slabs].sort((a, b) => Number(a.minQty) - Number(b.minQty));
  if (Number(ordered[0]?.minQty) !== Number(moq)) {
    issues.push('The first price slab must start at the product MOQ.');
  }
  ordered.forEach((slab, index) => {
    const min = Number(slab.minQty);
    const max = slab.maxQty == null ? null : Number(slab.maxQty);
    if (!Number.isSafeInteger(min) || min < 1) issues.push(`Slab ${index + 1} minimum quantity must be a positive whole number.`);
    if (max !== null && (!Number.isSafeInteger(max) || max < min)) {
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

module.exports = { inspectPriceSlabs };
