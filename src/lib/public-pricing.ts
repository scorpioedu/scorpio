import { FREE_MONTHLY_CENTS, MIN_DEPOSIT_CENTS } from "../../functions/src/budget-policy";
import { usd } from "@/lib/ai/provider-info";

/** Format policy amounts without rounding away cents if the credit changes. */
export const creditAmount = (cents: number) => usd(cents / 100).replace(/\.00$/, "");
export const freeMonthly = creditAmount(FREE_MONTHLY_CENTS);
export const minimumTopUp = creditAmount(MIN_DEPOSIT_CENTS);
