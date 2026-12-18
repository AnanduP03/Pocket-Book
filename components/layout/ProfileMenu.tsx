import { getCurrentUser } from "@/lib/auth/server";
import { ProfileMenuTrigger } from "./ProfileMenuTrigger";

/** Server wrapper so pages can drop the profile button into a header
 *  without threading the user through props. */
export async function ProfileMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <ProfileMenuTrigger user={{ name: user.name, email: user.email }} />;
}
