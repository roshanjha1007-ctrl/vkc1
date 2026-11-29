import { getQuantityValidationError } from './quantityValidation.js';

export function addProductToItems(items, product, quantity) {
  const error = getQuantityValidationError(product, quantity);
  if (error) return { items, error };

  const index = items.findIndex((item) => item.product._id === product._id);
  const combinedQuantity = index >= 0
    ? Number(items[index].quantity) + Number(quantity)
    : Number(quantity);
  const combinedError = getQuantityValidationError(product, combinedQuantity);
  if (combinedError) return { items, error: combinedError };

  const next = [...items];
  if (index >= 0) next[index] = { product, quantity: combinedQuantity };
  else next.push({ product, quantity: combinedQuantity });
  return { items: next, error: '' };
}

export function getCartCount(items) {
  return items.reduce((count, item) => count + (Number.isSafeInteger(Number(item.quantity)) ? Number(item.quantity) : 0), 0);
}

export function createSingleFlight() {
  let pending = false;
  return {
    run(action) {
      if (pending) return Promise.resolve({ ignored: true });
      pending = true;
      return Promise.resolve().then(action).finally(() => { pending = false; });
    },
  };
}
