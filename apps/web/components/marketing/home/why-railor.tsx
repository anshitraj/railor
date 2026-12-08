import { AlertVisual, CompareVisual, CostVisual, EligibilityVisual, MatchVisual } from "./why-visuals";
import { WhyStory, type StoryChapter } from "./why-story";
import home from "./home.module.css";

/**
 * Why Railor, told as five short chapters. Each one is a word, the problem
 * without Railor, the fix with it, and a moving picture of both; WhyStory pins them on wide screens and
 * stacks them as cards on phones.
 */
export function WhyRailor({ signedIn = false }: { signedIn?: boolean }) {
  const chapters: StoryChapter[] = [
    {
      id: "compare",
      label: "Compare",
      title: "Every provider, one list.",
      without: "Ten websites, and the same amount typed ten times.",
      withRailor: "Type it once. Everything side by side, ranked by what arrives.",
      cta: { label: "Compare prices", href: "/app/prices" },
      visual: <CompareVisual />,
    },
    {
      id: "cost",
      label: "See the cost",
      title: "See the real cost, not just the fee.",
      without: "A “zero fee” offer takes its cut inside the exchange rate.",
      withRailor: "Fee and rate counted together, against the mid-market rate.",
      drawn: true,
      cta: { label: "How the cost is worked out", href: "/guides/real-cost-of-sending-money" },
      visual: <CostVisual />,
    },
    {
      id: "profile",
      label: "Fit your profile",
      title: "Only the prices you can use.",
      without: "Sign up first, find out later you don’t qualify.",
      withRailor: "Services that can’t serve you are hidden, with the reason.",
      drawn: true,
      cta: { label: "Where prices come from", href: "/company/trust" },
      visual: <EligibilityVisual />,
    },
    {
      id: "alerts",
      label: "Watch the rate",
      title: "Know when it’s worth sending.",
      without: "Checking the rate every day, and still missing the good one.",
      withRailor: "Set a target once. Railor emails you when the rate gets there.",
      drawn: true,
      cta: { label: "Set a rate alert", href: signedIn ? "/app/saved" : "/login?intent=start" },
      visual: <AlertVisual />,
    },
    {
      id: "paid",
      label: "Get paid",
      title: "Get paid, then check the money arrived.",
      without: "Digging through bank statements, guessing why it’s short.",
      withRailor: "The credit is matched to the invoice and any gap is shown.",
      drawn: true,
      cta: { label: "Try invoice matching", href: signedIn ? "/app/freelancer" : "/login?intent=start&next=%2Fapp%2Ffreelancer" },
      visual: <MatchVisual />,
    },
  ];

  return (
    <section className={home.section} aria-labelledby="why-title">
      <div className={home.container}>
        <div className={home.head}>
          <div>
            <p className={home.eyebrow}>Why Railor</p>
            <h2 id="why-title" className={home.title}>Stop checking ten websites.</h2>
          </div>
        </div>

        <WhyStory chapters={chapters} />
      </div>
    </section>
  );
}
