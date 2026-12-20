import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AGENT_NAME, isUltronMode, normalizeAgentMode } from "../../../lib/agent/brand";
import {
  AnswerView,
  AskAgent,
  ModelSelector,
  TurnView,
  estimateDeliveryWait,
  formatReceivesDisplay,
  resolveOptionSpeed,
  splitReadableParagraphs,
  stageStatusCopy,
  type Turn,
} from "./ask-agent";
import { MetabolicLogo, MetabolicOrbPlayer, MetabolicParallelWavePlayer, ModelTierMark } from "./metabolic-visuals";
import { SiriOrb } from "./siri-orb";
import { ResearchProgress } from "./research-progress";
import {
  SourceLogoStack,
  collectSourceVisuals,
  extractToolSourceVisuals,
  resolveProviderSlug,
  resolveSourceVisual,
  splitOptionFees,
} from "./source-visuals";

const plainText = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

describe("Metabolic agent UI", () => {
  it("groups research by topic without exposing raw labels or queries", () => {
    const evidence = { id: "E1", kind: "web" as const, title: "Internal example", url: null, observedAt: null, snippet: "" };
    const agents: Turn["agents"] = (["railor", "web", "web", "community"] as const).map((agent, i) => ({
      task: { id: String(i), agent, goal: "Internal example" },
      state: agent === "community" ? "running" : "done",
      tools: ["Reddit search"],
      evidenceItems: agent === "web" ? [evidence] : [],
      sources: agent === "web" ? 1 : 0,
    }));
    const html = renderToStaticMarkup(
      <ResearchProgress stage="research" sources={1} agents={agents} model="Metabolic Fast" eta="Est. ~15s left" />,
    );
    expect(html).toContain("Railor Pricing Intelligence");
    expect(html).toContain("Customer experiences");
    expect(html.match(/Web research/g)).toHaveLength(1);
    expect(html).toContain("1 source read");
    expect(html).toContain("About 15s left");
    expect(html).toContain('data-loading="true"');
    expect(html).toContain("metabolic-infinity.webp");
    expect(html).not.toMatch(/Reddit|Internal example|Railor data|2 sources/);
  });

  it("does not invent checks while planning or show a failed check as complete", () => {
    const props = { sources: 0, model: "Metabolic Fast", eta: "Wrapping up…" };
    const planning = renderToStaticMarkup(<ResearchProgress {...props} stage="plan" agents={[]} />);
    expect(planning).not.toMatch(/Customer experiences|sources read/);
    const failed = renderToStaticMarkup(<ResearchProgress {...props} stage="write" agents={[{
      task: { id: "1", agent: "web", goal: "" }, state: "failed", tools: [], evidenceItems: [], sources: 0,
    }]} />);
    expect(failed).toContain("Finalizing your answer");
    expect(failed).toContain("Incomplete");
    expect(failed).not.toContain("Customer experiences");
  });

  it("rebrands Switchman to Metabolic across the studio shell and shows model selector trigger", () => {
    expect(AGENT_NAME).toBe("Metabolic");
    const html = renderToStaticMarkup(<AskAgent storageKey="test-metabolic" userEmail="founder@example.com" />);
    const text = plainText(html);

    expect(text).toContain("Ask Metabolic");
    expect(text).toContain("Get paid from abroad");
    expect(text).toContain("Compare providers");
    expect(text).toContain("Convert currency");
    expect(text).toContain("Metabolic");
    expect(text).not.toMatch(/switchman/i);
    expect(text).toContain("Metabolic Basic");
    expect(text).toContain("Free");
    expect(text).toContain("New chat");
    expect(html).toContain('aria-label="Chat history"');
    expect(html).toContain('aria-label="Close chat history"');
    expect(html).toContain('aria-label="Toggle chat history" aria-controls=');
    expect(html).toContain('data-sidebar="closed"');
    expect(html).toContain('data-mode="basic"');
    expect(html).toContain('data-loading="false"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('data-tier-logo="standard"');
  });

  it("renders distinct tier logos, all 4 model options with effort labels, and email delivery notices", () => {
    for (const tier of ["standard", "deep", "ultron_plus", "ultron_pro"] as const) {
      const svg = renderToStaticMarkup(<ModelTierMark mode={tier} size={18} />);
      expect(svg).toContain(`data-tier-logo="${tier}"`);
    }

    expect(normalizeAgentMode("ultron")).toBe("ultron_plus");
    expect(normalizeAgentMode("ultron_pro")).toBe("ultron_pro");
    expect(isUltronMode("ultron_plus")).toBe(true);
    expect(isUltronMode("ultron_pro")).toBe(true);
    expect(isUltronMode("deep")).toBe(false);

    const popoverHtml = renderToStaticMarkup(
      <ModelSelector
        mode="ultron_pro"
        open={true}
        placement="up"
        userEmail="founder@example.com"
        onToggle={() => {}}
        onSelect={() => {}}
      />,
    );
    const popoverText = plainText(popoverHtml);
    expect(popoverText).toContain("Metabolic Fast");
    expect(popoverText).toContain("Metabolic Deep");
    expect(popoverText).toContain("Research Plus");
    expect(popoverText).toContain("Research Pro");
    expect(popoverText).toContain("Low");
    expect(popoverText).toContain("Medium-High");
    expect(popoverText).toContain("High Reasoning");
    expect(popoverText).toContain("founder@example.com");
    expect(popoverHtml).toContain('data-placement="up"');
  });

  it("shows explicit timing and email delivery notices on running Research Plus & Pro turns and emailed badge on completion", () => {
    const runningProTurn: Turn = {
      id: "turn-pro-run",
      question: "Full tax & compliance breakdown for $50k INR payout?",
      mode: "ultron_pro",
      deep: true,
      ultron: true,
      ultronEffort: "pro",
      status: "running",
      statusText: "Research Pro (High Reasoning) — deep parallel audit in progress",
      assumptions: [],
      agents: [],
    };
    const proHtml = renderToStaticMarkup(
      <TurnView
        turn={runningProTurn}
        userEmail="founder@example.com"
        onFollowUp={() => {}}
        onRerunUltron={() => {}}
      />,
    );
    const proText = plainText(proHtml);
    expect(proHtml).toContain('data-loading="true"');
    expect(proHtml).not.toMatch(/data-metabolic-(orb|wave|backdrop)=/);
    expect(proText).toContain("Research Pro · High Reasoning");
    expect(proText).toContain("~2–4 min");
    expect(proText).toContain("founder@example.com");

    const runningPlusTurn: Turn = {
      ...runningProTurn,
      id: "turn-plus-run",
      mode: "ultron_plus",
      ultronEffort: "plus",
      statusText: "Research Plus — deep 3-agent cross-verification in progress",
    };
    const plusText = plainText(
      renderToStaticMarkup(
        <TurnView
          turn={runningPlusTurn}
          userEmail="founder@example.com"
          onFollowUp={() => {}}
          onRerunUltron={() => {}}
        />,
      ),
    );
    expect(plusText).toContain("Research Plus");
    expect(plusText).toContain("~1–2 min");
    expect(plusText).toContain("founder@example.com");

    const emailedAnswerHtml = renderToStaticMarkup(
      <AnswerView
        turn={{
          ...runningProTurn,
          status: "done",
          emailed: { to: "founder@example.com", sent: true },
          usage: { costUsd: 0.05, seconds: 145, models: ["gemini-4-neon"] },
        }}
        onFollowUp={() => {}}
        answer={{
          headline: "DashX lands the most",
          summary: "At 93.04 INR/USD, DashX lands 4,650,000 INR.",
          summaryStatus: "verified",
          recommendation: null,
          options: [],
          claims: [],
          warnings: [],
          unknowns: [],
          followUps: [],
          evidence: [],
          dropped: 0,
        }}
      />,
    );
    const emailedText = plainText(emailedAnswerHtml);
    expect(emailedText).toContain("Research Pro");
    expect(emailedText).toContain("Sent to founder@example.com");
    expect(emailedText).toContain("Research Pro (High Reasoning)");
  });

  it("renders Grok-style MetabolicLogo and Remotion orb SSR fallbacks in normal and Ultron modes", () => {
    const standardLogo = renderToStaticMarkup(<MetabolicLogo size={36} />);
    const ultronLogo = renderToStaticMarkup(<MetabolicLogo size={36} ultron />);
    expect(standardLogo).toContain('data-ultron="false"');
    expect(ultronLogo).toContain('data-ultron="true"');
    expect(ultronLogo).toContain("#ff001e");

    const thinkingOrb = renderToStaticMarkup(<MetabolicOrbPlayer size={44} phase="thinking" />);
    const ultronOrb = renderToStaticMarkup(<MetabolicOrbPlayer size={44} ultron phase="parallel" />);
    expect(thinkingOrb).toContain('data-metabolic-orb="fallback"');
    expect(thinkingOrb).toContain('data-phase="thinking"');
    expect(ultronOrb).toContain('data-ultron="true"');
    expect(ultronOrb).toContain('data-phase="parallel"');

    const wave = renderToStaticMarkup(<MetabolicParallelWavePlayer ultron activeCount={3} />);
    expect(wave).toContain('data-metabolic-wave="fallback"');
  });

  it("renders the Siri-style thinking orb in blue and Ultron red, one status line per stage", () => {
    const blue = renderToStaticMarkup(<SiriOrb size={56} phase="parallel" />);
    const red = renderToStaticMarkup(<SiriOrb size={56} ultron phase="writing" />);
    expect(blue).toContain("data-siri-orb");
    expect(blue).toContain('data-ultron="false"');
    expect(blue).toContain('data-phase="parallel"');
    expect(blue).toContain("--orb:56px");
    expect(red).toContain('data-ultron="true"');
    expect(red).toContain('data-phase="writing"');

    expect(stageStatusCopy("plan", 0, false)).toBe("Planning your corridor…");
    expect(stageStatusCopy("research", 3, false)).toBe("Researching with 3 agents…");
    expect(stageStatusCopy("research", 1, false)).toBe("Researching live sources…");
    expect(stageStatusCopy("verify", 3, false)).toBe("Verifying every figure…");
    expect(stageStatusCopy("write", 3, true)).toBe("Research · Writing your answer…");
  });
});

describe("Metabolic live source & provider logo resolution", () => {
  it("resolves Railor, Reddit, bundled providers, regulators, and web domains accurately", () => {
    expect(
      resolveSourceVisual({ kind: "railor", title: "Railor price check USD -> INR", url: "/app/prices?from=USD&to=INR" }),
    ).toMatchObject({ kind: "railor", label: "Railor" });

    expect(
      resolveSourceVisual({ kind: "community", title: "r/developersIndia Skydo vs Wise", url: "https://www.reddit.com/r/developersIndia/comments/123" }),
    ).toMatchObject({ kind: "reddit", label: "Reddit" });

    expect(
      resolveSourceVisual({ kind: "official", title: "Skydo Pricing & e-FIRA", url: "https://www.skydo.com/pricing" }),
    ).toMatchObject({ kind: "provider", slug: "skydo", label: "Skydo" });

    expect(
      resolveSourceVisual({ kind: "official", title: "Wise India fees", url: "https://wise.com/in/pricing" }),
    ).toMatchObject({ kind: "provider", slug: "wise", label: "Wise" });

    expect(
      resolveSourceVisual({ kind: "web", title: "RBI FEMA circular", url: "https://www.rbi.org.in/scripts/NotificationUser.aspx" }),
    ).toMatchObject({ kind: "regulator", label: "rbi.org.in" });

    expect(
      resolveSourceVisual({ kind: "web", title: "Cross-border payments guide", url: "https://www.forbes.com/advisor/money-transfer" }),
    ).toMatchObject({ kind: "domain", domain: "forbes.com" });
  });

  it("extracts live provider and Reddit logos directly from running tool labels", () => {
    const visuals = extractToolSourceVisuals([
      "Railor KYC/KYB requirements: skydo",
      "Railor KYC/KYB requirements: wise",
      "Railor KYC/KYB requirements: dashx",
      'Searching Reddit: "Payoneer" India hidden fees',
      "Searching the web: Infinity pricing fees",
    ]);

    expect(visuals.map((v) => v.key)).toEqual([
      "provider:skydo",
      "provider:wise",
      "provider:dashx",
      "brand:reddit",
      "provider:payoneer",
      "provider:infinity",
    ]);

    expect(resolveProviderSlug("Xflow")).toEqual({ slug: "xflow", label: "Xflow", site: "https://www.xflowpay.com" });
    expect(resolveProviderSlug("Zendt")).toEqual({ slug: "zendt", label: "Zendt", site: "https://www.zendtpayments.com" });
    expect(resolveProviderSlug("DashX")).toEqual({ slug: "dashx", label: "DashX", site: "https://dashx.xyz" });
  });

  it("splits legacy and structured option fees cleanly without changing figures", () => {
    expect(
      splitOptionFees({
        cost: "$8.50 USD (0.5% total cost, GST included, 0% FX margin)",
      }),
    ).toEqual({
      feeLabel: "$8.50 USD (0.5% total cost)",
      fxLabel: "0% FX margin",
      taxLabel: "GST included",
    });

    expect(
      splitOptionFees({
        fee: "$5.95 USD (0.35%)",
        fxRate: "0% FX margin",
        taxNote: "No GST · Free e-FIRA",
        cost: "$5.95 USD",
      }),
    ).toEqual({
      feeLabel: "$5.95 USD (0.35%)",
      fxLabel: "0% FX margin",
      taxLabel: "No GST · Free e-FIRA",
    });
  });

  it("renders ChatGPT-style AnswerView with real logos, separated fees, Visit links, and action pills", () => {
    expect(splitReadableParagraphs("One. Two. Three. Four.")).toEqual(["One. Two.", "Three. Four."]);

    const turn: Turn = {
      id: "turn-1",
      question: "Cheapest way to receive $1,700 USD in India?",
      mode: "standard",
      deep: false,
      ultron: false,
      status: "done",
      statusText: "",
      assumptions: [],
      agents: [],
      usage: { costUsd: 0.01, seconds: 12.4, models: ["gemini-4-neon"] },
    };

    const html = renderToStaticMarkup(
      <AnswerView
        turn={turn}
        onFollowUp={() => {}}
        onRetry={() => {}}
        onRerunUltron={() => {}}
        answer={{
          headline: "DashX lands the most: 157,618.65 INR for $1,700",
          summary: "At 93.0425 INR/USD, DashX lands 157,618.65 INR with a $5.95 fee. Infinity is #2 at 157,381.39 INR. Zendt follows at 157,239.03 INR.",
          summaryStatus: "verified",
          recommendation: {
            name: "DashX",
            slug: "dashx",
            text: "Highest net payout with 0% FX margin and free e-FIRA.",
            evidence: ["E1"],
            status: "verified",
          },
          options: [
            {
              name: "DashX",
              slug: "dashx",
              receives: "157,618.65 INR",
              fee: "$5.95 USD (0.35%)",
              fxRate: "0% FX margin",
              taxNote: "No GST · Free e-FIRA",
              cost: "$5.95 USD (0.35%)",
              speed: "Within 24h",
              note: "Published fee schedule with free e-FIRA.",
              evidence: ["E1"],
              status: "verified",
            },
            {
              name: "Zendt",
              slug: "zendt",
              receives: "157,239.03 INR",
              cost: "$10.03 USD (0.59% total cost, includes 18% GST, 0% FX margin)",
              speed: "Next working day",
              note: "Free FIRA on every payout.",
              evidence: ["E1"],
              status: "verified",
            },
          ],
          claims: [{ text: "Free e-FIRA available on DashX and Zendt.", evidence: ["E1"], status: "verified" }],
          warnings: [{ text: "Users on Reddit report occasional first-payout KYC checks.", evidence: ["E2"], status: "verified" }],
          unknowns: [],
          followUps: ["How long does DashX KYC take?"],
          evidence: [
            { id: "E1", kind: "railor", title: "Railor live pricing", url: "/app/prices?from=USD&to=INR&amount=1700", observedAt: "2026-12-04", snippet: "DashX 157,618.65" },
            { id: "E2", kind: "community", title: "r/developersIndia payout thread", url: "https://www.reddit.com/r/developersIndia/comments/abc", observedAt: null, snippet: "KYC check" },
          ],
          dropped: 0,
        }}
      />,
    );

    const text = plainText(html);
    expect(text).toContain("Fee & payout breakdown");
    expect(text).toContain("Recipient gets");
    expect(text).toContain("Transfer fee");
    expect(text).toContain("Exchange rate");
    expect(text).toContain("$5.95 USD (0.35%)");
    expect(text).toContain("0% FX margin");
    expect(text).toContain("includes 18% GST");
    expect(text).toContain("Visit DashX");
    expect(text).toContain("Visit Zendt");
    expect(text).toContain("Run Research Pro · 899 credits");
    expect(text).toContain("Try again");
    expect(text).toContain("2 sources");
    expect(html).toContain("/brand/providers/dashx.webp");
    expect(html).toContain("/api/logos/zendt");
  });

  it("shows a Sunday partner list as companies, not as a price ranking", () => {
    const turn: Turn = {
      id: "turn-partners",
      question: "Who can collect and pay out CDF by API?",
      mode: "standard",
      deep: false,
      ultron: false,
      status: "done",
      statusText: "",
      assumptions: [],
      agents: [],
    };
    const text = plainText(
      renderToStaticMarkup(
        <AnswerView
          turn={turn}
          onFollowUp={() => {}}
          onRetry={() => {}}
          onRerunUltron={() => {}}
          answer={{
            headline: "Two companies found",
            summary: "Ask both for their licence.",
            summaryStatus: "verified",
            recommendation: null,
            partnerList: true,
            options: [
              { name: "Nomba", speed: "T+1", note: "On the register. Collect and payout by API.", evidence: ["E1"], status: "verified" },
              { name: "Monerails", fee: "Collections 5%, payouts 4%", note: "Not on the register.", evidence: ["E1"], status: "verified" },
            ] as never,
            claims: [],
            warnings: [],
            unknowns: [],
            followUps: [],
            evidence: [{ id: "E1", kind: "official", title: "Company page", url: "https://nomba.com/drc/en", observedAt: "2026-12-08", snippet: "Collect and payout" }],
            dropped: 0,
          }}
        />,
      ),
    );
    expect(text).toContain("Companies that can do this");
    expect(text).toContain("2 companies");
    expect(text).toContain("Published fees");
    expect(text).toContain("Collections 5%, payouts 4%");
    expect(text).toContain("Settlement");
    expect(text).toContain("T+1");
    expect(text).not.toContain("Recipient gets");
    expect(text).not.toContain("Leader");

    const clients = plainText(
      renderToStaticMarkup(
        <AnswerView
          turn={turn}
          onFollowUp={() => {}}
          onRetry={() => {}}
          onRerunUltron={() => {}}
          answer={{
            headline: "One company could use this",
            summary: "Approach it first.",
            summaryStatus: "verified",
            recommendation: null,
            partnerList: true,
            listTitle: "Companies to approach",
            options: [{ name: "Example Pay", note: "A wallet that could use this.", evidence: [], status: "verified" }] as never,
            claims: [],
            warnings: [],
            unknowns: [],
            followUps: [],
            evidence: [],
            dropped: 0,
          }}
        />,
      ),
    );
    expect(clients).toContain("Companies to approach");
    expect(clients).not.toContain("Companies that can do this");

    const asking = plainText(
      renderToStaticMarkup(
        <AnswerView
          turn={turn}
          onFollowUp={() => {}}
          onRetry={() => {}}
          onRerunUltron={() => {}}
          answer={{
            headline: "What does your business sell?",
            summary: "Gateways refuse some businesses.",
            summaryStatus: "uncited",
            recommendation: null,
            options: [],
            claims: [],
            warnings: [],
            unknowns: [],
            followUps: [],
            evidence: [],
            known: ["Collects in: India"],
            askBack: [{ question: "What does your business sell?", reason: "Gateways refuse some businesses.", choices: ["Prop trading evaluations", "Software"] }],
            dropped: 0,
          }}
        />,
      ),
    );
    expect(asking).toContain("Your answer");
    expect(asking).toContain("Prop trading evaluations");
    expect(asking).not.toContain("Unverified");
  });

  it("deduplicates overlapping source badges in SourceLogoStack", () => {
    const visuals = collectSourceVisuals(
      [
        { kind: "official", title: "Wise pricing", url: "https://wise.com/pricing" },
        { kind: "official", title: "Wise help", url: "https://wise.com/help" },
        { kind: "community", title: "Reddit Wise thread", url: "https://reddit.com/r/freelance/1" },
      ],
      ["Railor KYC/KYB requirements: skydo"],
    );

    expect(visuals.map((v) => v.key)).toEqual(["provider:wise", "brand:reddit", "provider:skydo"]);
    const html = renderToStaticMarkup(<SourceLogoStack visuals={visuals} max={5} size={18} />);
    expect(html).toContain('title="Wise"');
    expect(html).toContain('title="Reddit"');
    expect(html).toContain('title="Skydo"');
  });

  it("renders Try again and Try in Deep controls on failed turns", () => {
    const failedTurn: Turn = {
      id: "turn-err",
      question: "Best way to pay 4 payroll people in India, Nigeria, USA, and Africa?",
      mode: "standard",
      deep: false,
      ultron: false,
      status: "error",
      statusText: "",
      assumptions: [],
      agents: [],
      error: "The research agent could not finish this one. Try again, or ask it more simply.",
    };
    const html = renderToStaticMarkup(
      <TurnView turn={failedTurn} onFollowUp={() => {}} onRetry={() => {}} onRerunUltron={() => {}} />,
    );
    const text = plainText(html);
    expect(text).toContain("The research agent could not finish this one");
    expect(text).toContain("Try again");
    expect(text).toContain("Try in Deep");
  });

  it("shows only evidence-backed previews without a final recommendation or raw research logs", () => {
    const sharedEvidence = {
      id: "E1",
      kind: "railor" as const,
      title: "Railor price check",
      url: "/app/prices",
      observedAt: "2026-12-05",
      snippet: "DashX",
    };
    const runningTurn: Turn = {
      id: "turn-run",
      question: "Cheapest way to receive $10,000 USD in India?",
      mode: "standard",
      deep: false,
      ultron: false,
      status: "running",
      statusText: "Writing the answer from 1 source and checking every figure",
      understanding: "Compare $10,000 USD to INR",
      assumptions: [],
      agents: [
        { task: { id: "T1", agent: "railor", goal: "Price check" }, state: "done", tools: ["Railor price check"], sources: 1, evidenceItems: [sharedEvidence] },
        { task: { id: "T2", agent: "community", goal: "Forum check" }, state: "done", tools: ["Community search"], sources: 1, evidenceItems: [sharedEvidence] },
      ],
      preview: {
        headline: "DashX lands the most",
        options: [{ name: "DashX", slug: "dashx", receives: "927,000 INR", cost: null, speed: null, note: null, evidence: ["E1"], status: "verified" }],
        evidence: [sharedEvidence],
      },
    };
    const html = renderToStaticMarkup(
      <TurnView turn={runningTurn} onFollowUp={() => {}} onRetry={() => {}} onRerunUltron={() => {}} />,
    );
    const text = plainText(html);
    expect(text).toContain("Finalizing your answer");
    expect(text).toContain("1 source read");
    expect(text).not.toContain("Live verified rates");
    expect(text).toContain("Payout preview");
    expect(text).toContain("927,000 INR");
    expect(text).not.toMatch(/lands the most|Forum check|Community search|Railor price check|parallel agent/);
    expect(html).not.toContain("<details open");
    const quote = runningTurn.preview!.options[0]!;
    const renderPreview = (options: typeof quote[]) => plainText(renderToStaticMarkup(
      <ResearchProgress stage="write" model="Metabolic Fast" eta="Almost ready…" sources={1}
        agents={runningTurn.agents} preview={{ ...runningTurn.preview!, options }} />,
    ));
    expect(renderPreview([{ ...quote, status: "unverified" }, { ...quote, evidence: ["missing"] }])).not.toContain("Payout preview");
    const preview = renderPreview(["One", "Two", "Three", "Four"].map(name => ({
      ...quote, name, fee: "5 USD (0.10%)", note: "First-transfer promo offer",
    })));
    expect(preview).toContain("Three");
    expect(preview).not.toContain("Four");
    expect(preview).toContain("First transfer only");
    expect(preview).toContain("5 USD");
  });

  it("never drops text around decimal prices in splitReadableParagraphs, formats bare payouts, and resolves verified speed fallbacks", () => {
    const summary =
      "Regulated USD-to-INR providers require KYC verification, so an anonymous $1,000 transfer is not supported on compliant rails. Skydo charges a flat fee ($22.42 USD fee) while Ria leads on first-transfer promos (93,565.61 INR). Standard returning users typically pay 0.35% to 0.85% total cost. Always check delivery speed and limits before funding.";
    const paragraphs = splitReadableParagraphs(summary);
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toContain("($22.42 USD fee)");
    expect(paragraphs[0]).toContain("(93,565.61 INR)");
    expect(paragraphs.join(" ")).toBe(summary);

    expect(formatReceivesDisplay("93565.61 INR")).toBe("93,565.61 INR");
    expect(formatReceivesDisplay("93390 INR")).toBe("93,390.00 INR");
    expect(formatReceivesDisplay("92988.2 INR")).toBe("92,988.20 INR");
    expect(formatReceivesDisplay("157,618.65 INR")).toBe("157,618.65 INR");

    expect(resolveOptionSpeed({ name: "Ria Money Transfer", slug: "ria", speed: null })).toMatch(/business days|minutes/i);
    expect(resolveOptionSpeed({ name: "Remitly", slug: "remitly", speed: "—" })).toMatch(/business days|minutes/i);
    expect(resolveOptionSpeed({ name: "Xe", slug: "xe", speed: null })).toMatch(/business days|minutes/i);
    expect(resolveOptionSpeed({ name: "Currencies Direct", slug: "currencies-direct", speed: null })).toMatch(/working days|seconds/i);
    expect(resolveOptionSpeed({ name: "Wise", slug: "wise", speed: "4 hours" })).toBe("4 hours");
  });

  it("shows a single stage and delivery estimate in the compact loader for all models", () => {
    expect(estimateDeliveryWait({ mode: "standard", phase: "thinking", elapsedSec: 0 }).label).toBe("Est. ~20s left");
    expect(estimateDeliveryWait({ mode: "standard", phase: "thinking", elapsedSec: 0, isFastRouter: true }).label).toBe("Est. ~15s left");
    expect(estimateDeliveryWait({ mode: "standard", phase: "writing", finalizingElapsedSec: 0 }).label).toBe("Est. ~10s left");
    expect(estimateDeliveryWait({ mode: "standard", phase: "writing", finalizingElapsedSec: 4 }).label).toBe("Almost ready…");
    expect(estimateDeliveryWait({ mode: "deep", phase: "thinking", elapsedSec: 0 }).label).toBe("Est. ~45s left");
    expect(estimateDeliveryWait({ mode: "deep", phase: "writing", finalizingElapsedSec: 0 }).label).toBe("Est. ~15s left");
    expect(estimateDeliveryWait({ mode: "ultron_plus", phase: "thinking", elapsedSec: 0 }).label).toBe("Est. ~1–2 min left");
    expect(estimateDeliveryWait({ mode: "ultron_plus", phase: "writing", finalizingElapsedSec: 0 }).label).toBe("Est. ~20s left");
    expect(estimateDeliveryWait({ mode: "ultron_pro", phase: "thinking", elapsedSec: 0 }).label).toBe("Est. ~3 min left");
    expect(estimateDeliveryWait({ mode: "ultron_pro", phase: "writing", finalizingElapsedSec: 0 }).label).toBe("Est. ~30s left");

    const finalizingTurn: Turn = {
      id: "turn-eta",
      question: "Best way to send $1,000 USD to INR?",
      mode: "deep",
      deep: true,
      ultron: false,
      status: "running",
      startedAt: Date.now(),
      statusText: "Writing verified answer from 6 sources",
      assumptions: [],
      agents: [
        { task: { id: "T1", agent: "railor", goal: "Prices" }, state: "done", tools: ["Railor price check"], sources: 1, evidenceItems: [] },
      ],
    };
    const html = renderToStaticMarkup(
      <TurnView turn={finalizingTurn} onFollowUp={() => {}} onRerunUltron={() => {}} />,
    );
    const text = plainText(html);
    expect(text).toContain("Finalizing your answer");
    expect(text).toContain("About 15s left");
    expect(text).toContain("Railor Pricing Intelligence");
    expect(text).not.toMatch(/agent|Parallel research|verified answer|Payout preview/);
    expect(html).toContain('data-ultron="false"');
    expect(html).toContain('data-loading="true"');
    expect(html).toContain('role="status"');

    const ultronRunningHtml = renderToStaticMarkup(
      <TurnView
        turn={{ ...finalizingTurn, mode: "ultron_pro", ultron: true, ultronEffort: "pro" }}
        onFollowUp={() => {}}
        onRerunUltron={() => {}}
      />,
    );
    expect(ultronRunningHtml).toContain('data-ultron="true"');
    expect(ultronRunningHtml).toContain('data-loading="true"');
    expect(plainText(ultronRunningHtml)).toContain("Research Pro");

    const ultronAnswerHtml = renderToStaticMarkup(
      <AnswerView
        turn={{
          ...finalizingTurn,
          mode: "ultron_pro",
          ultron: true,
          ultronEffort: "pro",
          status: "done",
          usage: { costUsd: 0.04, seconds: 84, models: ["gemini-4-neon"] },
        }}
        onFollowUp={() => {}}
        answer={{
          headline: "Wise leads returning-user USD to INR transfers",
          summary: "Wise delivers the strongest returning-user rate with transparent fees.",
          summaryStatus: "verified",
          recommendation: null,
          options: [
            {
              name: "Wise",
              slug: "wise",
              receives: "92,180.50 INR",
              fee: "6.42 USD",
              fxRate: "92.9882 INR",
              taxNote: "No extra tax",
              cost: "0.64%",
              speed: "Seconds to 2 working days",
              funding: "US bank ACH",
              limits: "Up to $1,000,000 USD per wire",
              kycNote: "10 min to 2 working days",
              note: "Returning-user standard quote",
              evidence: ["E1"],
              status: "verified",
            },
          ],
          claims: [
            { text: "KYC requires government photo ID and takes 10 minutes to 2 working days.", evidence: ["E1"], status: "verified" },
          ],
          warnings: [
            { text: "ED FEMA enforcement alert applies to unlicensed P2P intermediaries.", evidence: ["E1"], status: "verified" },
          ],
          unknowns: [],
          followUps: [],
          evidence: [{ id: "E1", kind: "railor", title: "Railor prices", url: "/app/prices", observedAt: "2026-12-06", snippet: "Wise" }],
          dropped: 0,
        }}
      />,
    );
    const ultronAnswerText = plainText(ultronAnswerHtml);
    expect(ultronAnswerText).toContain("Research Pro · High-Reasoning Executive Audit");
    expect(ultronAnswerText).toContain("Funding");
    expect(ultronAnswerText).toContain("US bank ACH");
    expect(ultronAnswerText).toContain("KYC & Limits");
    expect(ultronAnswerHtml).toContain('data-severity="alert"');
  });
});
