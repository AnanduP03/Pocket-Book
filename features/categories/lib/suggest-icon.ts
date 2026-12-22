import type { IconName } from "./icons";

/**
 * Keyword → icon, first match wins, so the more specific words come first
 * ("medicine" before "health", "grocer" before "food"). Short words are
 * matched whole so "cat" doesn't fire on "education".
 */
const RULES: [RegExp, IconName][] = [
  [/grocer|supermarket|vegetable|kirana/, "ShoppingCart"],
  [/medicine|pharma|\bpills?\b|chemist/, "Pill"],
  [/health|medic|doctor|hospital|clinic|dental/, "HeartPulse"],
  [/coffee|cafe|\btea\b|chai/, "Coffee"],
  [/pizza|snack|fast ?food|takeaway|swiggy|zomato/, "Pizza"],
  [/food|restaurant|lunch|dinner|breakfast|meal|dining|\beat/, "Utensils"],
  [/fuel|petrol|diesel|\bcng\b/, "Fuel"],
  [/\bcar\b|\bcabs?\b|taxi|uber|\bola\b|\bauto\b|parking|toll/, "Car"],
  [/\bbus\b|metro|commute|transport/, "Bus"],
  [/train|rail/, "Train"],
  [/travel|flight|\btrips?\b|holiday|vacation|hotel/, "Plane"],
  [/insur/, "ShieldCheck"],
  [/\bemi\b|loan|credit|\bcards?\b/, "CreditCard"],
  [/invest|\bsip\b|mutual|stock|saving|\bppf\b|\bfd\b/, "PiggyBank"],
  [/rent|house|home|\bflat\b|maintenance|cleaning/, "Home"],
  [/electric|power|utilit|water|\bgas\b/, "Zap"],
  [/internet|wi-?fi|broadband|fiber|fibre/, "Wifi"],
  [/recharge|mobile|prepaid|postpaid/, "Smartphone"],
  [/phone|\bcalls?\b/, "Phone"],
  [/subscription|netflix|\bott\b|stream|prime|hotstar|\btv\b/, "Tv"],
  [/movie|film|cinema|entertain|lifestyle|outing/, "Film"],
  [/music|spotify|concert/, "Music"],
  [/game|gaming|gadget|electronic/, "Gamepad2"],
  [/book|kindle|reading/, "Book"],
  [/\bgym\b|fitness|sport|yoga/, "Dumbbell"],
  [/school|educat|course|tuition|college|\bfees?\b/, "GraduationCap"],
  [/work|office|business/, "Briefcase"],
  [/repair|service|misc|other|tools?\b/, "Wrench"],
  [/gift|donat|charity|festival/, "Gift"],
  [/\bpets?\b|\bdogs?\b|\bcats?\b|\bvet\b/, "PawPrint"],
  [/baby|\bkids?\b|child|diaper/, "Baby"],
  [/garden|plant/, "Sprout"],
  [/beauty|salon|grooming|personal care|spa\b/, "Sparkles"],
  [/\btax|\bbills?\b/, "ReceiptText"],
  [/salary|income|cash ?back/, "CircleDollarSign"],
  [/wallet|\bcash\b|pocket money/, "Wallet"],
  [/shop|cloth|apparel|fashion|amazon|flipkart|myntra/, "ShoppingBag"],
];

/** The icon a category's name suggests, or null when nothing fits. */
export function suggestIcon(name: string): IconName | null {
  const n = name.trim().toLowerCase();
  if (n.length < 2) return null;
  for (const [re, icon] of RULES) if (re.test(n)) return icon;
  return null;
}
