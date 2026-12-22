import { fetchOnboarding } from "../queries";
import { GettingStartedCard } from "./GettingStartedCard";

/** Home's first-run checklist; renders nothing once set up or skipped. */
export async function GettingStarted() {
  const steps = await fetchOnboarding();
  return steps ? <GettingStartedCard steps={steps} /> : null;
}
