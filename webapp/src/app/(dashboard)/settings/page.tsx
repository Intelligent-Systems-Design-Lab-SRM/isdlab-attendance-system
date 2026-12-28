import packageInfo from "../../../../package.json";
import { SettingsClient } from "./SettingsClient";

export default function SettingsPage() {
  return <SettingsClient version={packageInfo.version} />;
}
