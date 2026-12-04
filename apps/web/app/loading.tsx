import { RailorLoadingScreen } from "../components/railor-loading-screen";

/** Route-level loading screen across Railor pages. */
export default function GlobalLoading() {
  return (
    <RailorLoadingScreen
      variant="page"
      title="Loading Railor"
      steps={["Reading live rates", "Checking provider coverage", "Preparing comparison"]}
    />
  );
}
