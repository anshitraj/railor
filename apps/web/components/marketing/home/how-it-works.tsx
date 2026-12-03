import { MobileCardSlider } from "./mobile-card-slider";
import { StepLoopVideo } from "./step-loop-video";
import styles from "./home.module.css";

const STEPS = [
  {
    number: 1,
    title: "Choose an amount",
    description: "Tap a preset or type any amount, then pick the two currencies.",
    video: "/video/how-it-works/step-1-amount.mp4",
    poster: "/video/how-it-works/step-1-amount.jpg",
  },
  {
    number: 2,
    title: "Compare providers",
    description: "See live quotes, published fees and recent estimates for your transfer.",
    video: "/video/how-it-works/step-2-compare.mp4",
    poster: "/video/how-it-works/step-2-compare.jpg",
  },
  {
    number: 3,
    title: "Check the details",
    description: "Open a price to see the exchange rate, fee, delivery estimate and source.",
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
            <h2 id="how-title" className={styles.title}>Compare a transfer in three steps.</h2>
          </div>
          <p className={styles.lead}>See how much arrives, what it costs and where each price comes from.</p>
        </div>

        <MobileCardSlider mode="steps" label="How Railor works" labels={STEPS.map((s) => s.title)}>
          {STEPS.map((step) => (
            <li key={step.number} className={styles.step}>
              <StepLoopVideo videoSrc={step.video} posterSrc={step.poster} />
              <div className={styles.stepBody}>
                <span className={styles.stepNumber}>{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
            </li>
          ))}
        </MobileCardSlider>
      </div>
    </section>
  );
}
