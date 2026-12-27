import { GroupsView } from "@/features/groups/components/GroupsView";
import { fetchGroups } from "@/features/groups/queries";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function GroupsPage() {
  const user = await requireUser();
  return <GroupsView {...await fetchGroups(user.id)} />;
}
