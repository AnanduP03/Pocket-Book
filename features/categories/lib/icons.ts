import {
  ShoppingCart,
  ShoppingBag,
  Home,
  Utensils,
  Coffee,
  Pizza,
  Car,
  Bus,
  Plane,
  Train,
  Fuel,
  Zap,
  Wifi,
  Phone,
  Smartphone,
  Tv,
  Film,
  Music,
  Gamepad2,
  Book,
  Dumbbell,
  HeartPulse,
  Pill,
  GraduationCap,
  Briefcase,
  Wrench,
  Gift,
  PawPrint,
  Baby,
  Sprout,
  Sparkles,
  Sparkle,
  ReceiptText,
  CircleDollarSign,
  PiggyBank,
  Wallet,
  HandCoins,
  CreditCard,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export const ICON_MAP = {
  ShoppingCart,
  ShoppingBag,
  Home,
  Utensils,
  Coffee,
  Pizza,
  Car,
  Bus,
  Plane,
  Train,
  Fuel,
  Zap,
  Wifi,
  Phone,
  Smartphone,
  Tv,
  Film,
  Music,
  Gamepad2,
  Book,
  Dumbbell,
  HeartPulse,
  Pill,
  GraduationCap,
  Briefcase,
  Wrench,
  Gift,
  PawPrint,
  Baby,
  Sprout,
  Sparkles,
  Sparkle,
  ReceiptText,
  CircleDollarSign,
  PiggyBank,
  Wallet,
  HandCoins,
  CreditCard,
  ShieldCheck,
} as const satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICON_MAP;
export const ICON_NAMES = Object.keys(ICON_MAP) as IconName[];
export const FALLBACK_ICON: IconName = "Sparkles";

export function resolveIcon(name: string): LucideIcon {
  return ICON_MAP[name as IconName] ?? ICON_MAP[FALLBACK_ICON];
}

/** A readable name for an icon ("ShoppingCart" → "Shopping cart"). */
export function iconLabel(name: string): string {
  const words = name.replace(/\d+$/, "").split(/(?=[A-Z])/);
  return words.map((w, i) => (i === 0 ? w : w.toLowerCase())).join(" ");
}
