import { CategoryListView } from "@/features/categories/components/CategoryListView";
import { loadCategoryOverview } from "@/features/categories/queries";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const user = await requireUser();
  const initial = await loadCategoryOverview(user.id);
  return <CategoryListView initial={initial} />;
}
