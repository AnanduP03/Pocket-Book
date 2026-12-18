import "server-only";
import { revalidatePath } from "next/cache";

/**
 * Call after any mutation that feeds the dashboard's headline numbers
 * (variable, fixed, income, savings). Inside a server action this also
 * re-renders the route the user is currently on, so Free Cash / Remaining
 * update immediately instead of waiting for the next navigation.
 */
export function refreshDashboard(): void {
  revalidatePath("/dashboard");
}
