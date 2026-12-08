import { StepLoopVideo } from "./step-loop-video";
import styles from "./home.module.css";

const STEPS = [
  {
    number: 1,
    title: "Enter your amount",
    video: "/video/how-it-works/step-1-amount.mp4",
    poster: "/video/how-it-works/step-1-amount.jpg",
  },
  {
    number: 2,
    title: "See who delivers more",
    video: "/video/how-it-works/step-2-compare.mp4",
    poster: "/video/how-it-works/step-2-compare.jpg",
  },
  {
    number: 3,
    title: "Check the hidden fees",
    video: "/video/how-it-works/step-3-details.mp4",
    poster: "/video/how-it-works/step-3-details.jpg",
  },
] as const;

/**
 * Three seamless Remotion product loops: each card replays one step of a real
 * Railor comparison with crisp provider icons and labelled example figures.
 */
export function HowItWorks() {
  return (
    <section id="how-it-works" className={`${styles.section} ${styles.sectionAlt}`} style={{ scrollMarginTop: 72 }} aria-labelledby="how-title">
      <div className={styles.container}>
        <div className={styles.head}>
          <div>
            <p className={styles.eyebrow}>How it works</p>
            <h2 id="how-title" className={`${styles.title} ${styles.oneLine}`}>Compare a transfer in three steps.</h2>
          </div>
        </div>

        <ol className={styles.steps} aria-label="How Railor works">
          {STEPS.map((step) => (
            <li key={step.number} className={styles.step}>
              <StepLoopVideo videoSrc={step.video} posterSrc={step.poster} />
              <div className={styles.stepBody}>
                <span className={styles.stepNumber}>{step.number}</span>
                <h3>{step.title}</h3>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
