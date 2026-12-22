import { BudgetsView } from "@/features/budgets/components/BudgetsView";
import { fetchBudgets } from "@/features/budgets/queries";

export const dynamic = "force-dynamic";

export default async function BudgetsPage() {
  return <BudgetsView data={await fetchBudgets()} />;
}
