import { notFound } from "next/navigation";
import { GroupDetailView } from "@/features/groups/components/GroupDetailView";
import { fetchGroup } from "@/features/groups/queries";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const data = await fetchGroup(user.id, id);
  if (!data) notFound();
  return <GroupDetailView data={data} />;
}
