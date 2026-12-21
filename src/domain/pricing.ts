import { PRICING_CONFIG } from "../config.js";

export interface CartPricing {
  subtotal: number;
  gst: number;
  deliveryFee: number;
  packagingFee: number;
  total: number;
  chargesNote: string;
}

export function computeCartPricing(items: Array<{ price: number; quantity: number }>): CartPricing {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const gst = Math.round(subtotal * PRICING_CONFIG.gstRate);
  const deliveryFee = items.length > 0 ? PRICING_CONFIG.deliveryFee : 0;
  const packagingFee = items.length > 0 ? PRICING_CONFIG.packagingFee : 0;
  const total = subtotal + gst + deliveryFee + packagingFee;
  const hasCharges = gst > 0 || deliveryFee > 0 || packagingFee > 0;

  return {
    subtotal,
    gst,
    deliveryFee,
    packagingFee,
    total,
    chargesNote: hasCharges
      ? `Includes GST ₹${gst}, delivery ₹${deliveryFee}, packaging ₹${packagingFee}`
      : "No additional charges",
  };
}

export interface BudgetEvaluation {
  overHardCap: boolean;
  overDefaultBudget: boolean;
  requiresHighValueConfirmation: boolean;
  hardCapExcess: number;
  defaultBudgetExcess: number;
}

export function evaluateBudgets(
  total: number,
  maxTotal: number | null,
  defaultBudget: number | null
): BudgetEvaluation {
  const overHardCap = maxTotal !== null && total > maxTotal;
  const overDefaultBudget = defaultBudget !== null && total > defaultBudget;
  const requiresHighValueConfirmation = total > PRICING_CONFIG.highValueThreshold;

  return {
    overHardCap,
    overDefaultBudget,
    requiresHighValueConfirmation,
    hardCapExcess: overHardCap && maxTotal !== null ? total - maxTotal : 0,
    defaultBudgetExcess: overDefaultBudget && defaultBudget !== null ? total - defaultBudget : 0,
  };
}
