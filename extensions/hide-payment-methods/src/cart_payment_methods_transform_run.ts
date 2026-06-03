import type {
  CartPaymentMethodsTransformRunInput,
  CartPaymentMethodsTransformRunResult,
  HideOperation,
} from "../generated/api";

const NO_CHANGES: CartPaymentMethodsTransformRunResult = {
  operations: [],
};

export function cartPaymentMethodsTransformRun(input: CartPaymentMethodsTransformRunInput): CartPaymentMethodsTransformRunResult {
  let intent = "online_only"; // Default to online only (hides COD) to prevent bypassing the COD fee

  // Check if this is a COD order by looking for the COD Fee line item
  const hasCodFee = input.cart?.lines?.some(line => {
    const title = line.merchandise?.title;
    return title && typeof title === 'string' && title.includes("Cash On Delivery");
  });

  if (hasCodFee) {
    intent = "cod_only";
  }

  if (!intent) {
    return NO_CHANGES;
  }

  const operations: HideOperation[] = [];

  for (const method of input.paymentMethods) {
    const isCOD = method.name.toLowerCase().includes("cash on delivery") || method.name.toLowerCase().includes("cod") || method.name.toLowerCase().includes("cash");

    if (intent === "online_only" && isCOD) {
      operations.push({
        hide: { paymentMethodId: method.id }
      });
    }

    if (intent === "cod_only" && !isCOD) {
      operations.push({
        hide: { paymentMethodId: method.id }
      });
    }
  }

  return {
    operations,
  };
};