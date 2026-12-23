import { redirect } from "next/navigation";

/** Goals are shown on Savings itself now; old links land there. */
export default function SavingsGoalsPage() {
  redirect("/savings");
}
