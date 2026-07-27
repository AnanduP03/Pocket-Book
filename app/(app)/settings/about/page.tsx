import pkg from "@/package.json";
import { AboutScreen } from "@/features/settings/components/AboutScreen";

export default function AboutSettingsPage() {
  return <AboutScreen version={pkg.version} />;
}
