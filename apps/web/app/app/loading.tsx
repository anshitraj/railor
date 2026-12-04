import { RailorLoadingScreen } from "../../components/railor-loading-screen";

/** Route-level loading screen for workspace pages. */
export default function WorkspaceLoading() {
  return (
    <RailorLoadingScreen
      variant="page"
      title="Loading workspace"
      steps={["Opening your workspace", "Syncing live corridors", "Preparing latest rates"]}
    />
  );
}
