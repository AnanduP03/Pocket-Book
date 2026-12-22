import { fetchNotifications } from "../queries";
import { NotificationsMenu } from "./NotificationsMenu";

/** Server half: computes the list; the client half handles dismissals. */
export async function NotificationsBell() {
  const items = await fetchNotifications();
  return <NotificationsMenu items={items} />;
}
