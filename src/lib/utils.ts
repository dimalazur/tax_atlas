import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * How a figure that is subtracted from gross should read. Normally that is a
 * minus sign, but a refundable credit makes the amount itself negative — a
 * Czech household whose child credit outruns its tax is owed money rather than
 * charged it — and subtracting a negative is a payment. Rendering that as a
 * further deduction would report the wrong sign to the one household the rule
 * exists to help, so the sign is worked out here rather than assumed.
 */
export function signedDeduction(amount: number, fmt: (n: number) => string) {
  return amount < 0 ? `+ ${fmt(-amount)}` : `− ${fmt(amount)}`;
}
