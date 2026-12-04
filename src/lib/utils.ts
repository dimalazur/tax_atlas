import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function signedDeduction(amount: number, fmt: (n: number) => string) {
  return amount < 0 ? `+ ${fmt(-amount)}` : `− ${fmt(amount)}`;
}
