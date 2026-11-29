export function getQuantityValidationError(product, requestedQuantity) {
  const name = product?.name || 'This product';
  const unit = product?.unit || 'units';
  const moq = product?.moq;
  if (!Number.isSafeInteger(moq) || moq < 1) {
    return `${name} is temporarily unavailable because its minimum order quantity is not configured correctly. Please refresh or contact support.`;
  }

  if (requestedQuantity === '' || requestedQuantity === null || requestedQuantity === undefined) {
    return 'Enter a quantity to continue.';
  }
  const quantity = Number(requestedQuantity);
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    return 'Enter a positive whole-number quantity.';
  }
  if (quantity < moq) {
    return `The quantity is below the minimum order quantity (MOQ) of ${moq} ${unit}. Please order at least ${moq} ${unit} to continue.`;
  }

  const stock = product?.stockQty;
  if (!Number.isSafeInteger(stock) || stock < 0) {
    return `${name} stock information is unavailable. Please refresh the catalog.`;
  }
  if (quantity > stock) {
    return `Only ${stock} ${unit} are currently available for ${name}.`;
  }
  return '';
}

export function getCartQuantityErrors(items) {
  return items
    .map(({ product, quantity }) => ({
      productId: product?._id,
      productName: product?.name || 'Product',
      quantity,
      message: getQuantityValidationError(product, quantity),
    }))
    .filter((item) => item.message);
}
