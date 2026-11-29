function getOrderQuantityError(product, quantity, availableStock) {
  const name = product?.name || 'This product';
  const unit = product?.unit || 'units';
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    return { statusCode: 400, message: 'Quantity must be a positive whole number.' };
  }

  const moq = product?.moq;
  if (!Number.isSafeInteger(moq) || moq < 1) {
    return { statusCode: 409, message: `Minimum order quantity for ${name} is not configured correctly. Please contact support.` };
  }
  if (quantity < moq) {
    return {
      statusCode: 400,
      message: `The quantity is below the minimum order quantity (MOQ) of ${moq} ${unit}. Please order at least ${moq} ${unit} to continue.`,
    };
  }

  if (availableStock !== undefined) {
    const stock = availableStock;
    const reserved = product?.reservedQty ?? 0;
    if (!Number.isSafeInteger(product?.stockQty) || product.stockQty < 0 ||
        !Number.isSafeInteger(reserved) || reserved < 0 || !Number.isSafeInteger(stock) || stock < 0) {
      return { statusCode: 409, message: `Stock for ${name} is not configured correctly. Please contact support.` };
    }
    if (quantity > stock) {
      return { statusCode: 400, message: `Insufficient stock for ${name}. Available: ${stock} ${unit}.` };
    }
  }
  return null;
}

function validateOrderLineItems(itemsInput, productsInput, checkStock = true) {
  const quantities = new Map();
  for (const item of itemsInput || []) {
    if (!Number.isSafeInteger(item?.quantity) || item.quantity < 1) {
      const err = new Error('Quantity must be a positive whole number.');
      err.statusCode = 400;
      throw err;
    }
    const productId = String(item.productId);
    const total = (quantities.get(productId) || 0) + item.quantity;
    if (!Number.isSafeInteger(total)) {
      const err = new Error('Combined product quantity exceeds the supported limit.');
      err.statusCode = 400;
      throw err;
    }
    quantities.set(productId, total);
  }

  const products = new Map((productsInput || []).map((product) => [String(product._id), product]));
  const lineInputs = [];
  for (const [productId, quantity] of quantities) {
    const product = products.get(productId);
    if (!product || product.isActive === false) {
      const err = new Error('One or more products are unavailable.');
      err.statusCode = 400;
      throw err;
    }
    const availableStock = Number(product.stockQty) - Number(product.reservedQty || 0);
    const quantityError = getOrderQuantityError(product, quantity, checkStock ? availableStock : undefined);
    if (quantityError) {
      const err = new Error(quantityError.message);
      err.statusCode = quantityError.statusCode;
      throw err;
    }
    lineInputs.push({ product, quantity });
  }
  return lineInputs;
}

module.exports = { getOrderQuantityError, validateOrderLineItems };
