import { AssistantLinks } from "../assistant-links";
import styles from "./home-assistants.module.css";

/** Under the photos on desktop, and under the closing "Check before you send." on phones. */
export function HomeAssistants({ on }: { on: "desktop" | "phone" }) {
  return <AssistantLinks className={`${styles.row} ${styles[on]}`} />;
}
