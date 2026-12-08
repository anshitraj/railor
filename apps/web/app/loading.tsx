import { PageSkeleton } from "../components/loaders";

/** Route-level loading: the shape of the next page, so a click answers at once. */
export default function GlobalLoading() {
  return <PageSkeleton standalone label="Loading Railor" />;
}
