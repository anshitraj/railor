import { describe, expect, it, vi } from "vitest";
import { askBackAnswer } from "./engine";
import { ASKED_FOR_DETAILS, answersSundayQuestion, historyAnswerText, questionToResearch, readPlanMemory } from "./sunday-memory";

vi.mock("server-only", () => ({}));
vi.mock("./tools", () => ({ declarationsFor: () => [], runTool: vi.fn() }));

const ASK = { question: "What does your business sell?", reason: "Gateways refuse some businesses.", choices: ["Prop trading evaluations", "Software"] };

describe("what Sunday carries to the next turn", () => {
  it("puts the known facts first, so a long answer cannot push them out", () => {
    const text = historyAnswerText({ headline: "Three gateways fit", summary: "x".repeat(3_000), known: ["Collects in: India", "Monthly volume: ₹30 lakh"] });
    expect(text.slice(0, 1_200)).toContain("Collects in: India; Monthly volume: ₹30 lakh");
    expect(answersSundayQuestion([{ answer: text }])).toBe(false);
  });

  it("marks a turn in which Sunday asked, and reads the reply as an answer to it", () => {
    const asked = historyAnswerText({ headline: ASK.question, summary: ASK.reason, askBack: [ASK] });
    expect(asked.startsWith(ASKED_FOR_DETAILS)).toBe(true);
    const history = [{ question: "We need a payment gateway for India", answer: asked }];
    expect(answersSundayQuestion(history)).toBe(true);
    expect(questionToResearch("Prop trading evaluations", history)).toBe(
      "We need a payment gateway for India\nThe user's answer to Sunday's question: Prop trading evaluations",
    );
  });

  it("leaves a new question alone", () => {
    expect(questionToResearch("Who can pay out in Kenya?", [{ question: "Hi", answer: "Hello" }])).toBe("Who can pay out in Kenya?");
  });
});

describe("what the planner may ask", () => {
  const four = [ASK, { ...ASK, question: "Where do customers pay from?" }, { ...ASK, question: "Where must money settle?" }, { ...ASK, question: "How much a month?" }];

  it("asks two questions at most, unless a detailed assessment was asked for", () => {
    expect(readPlanMemory({ questions: four }, "We need a gateway").askBack).toHaveLength(2);
    expect(readPlanMemory({ questions: four }, "Give me a detailed assessment of gateways").askBack).toHaveLength(3);
  });

  it("keeps clean facts and at most four choices", () => {
    const read = readPlanMemory({ known: [" Collects in:  India ", "Collects in: India", 4], questions: [{ question: "Volume?", reason: "", choices: ["a", "b", "c", "d", "e", "a"] }] }, "q");
    expect(read.known).toEqual(["Collects in: India"]);
    expect(read.askBack[0]?.choices).toEqual(["a", "b", "c", "d"]);
  });

  it("ignores anything that is not a list", () => {
    expect(readPlanMemory({ known: "India", questions: null }, "q")).toEqual({ known: [], askBack: [] });
  });
});

describe("Sunday's question back", () => {
  it("asks the first question, says why and what it already knows, and holds no research", () => {
    const answer = askBackAnswer({ understanding: "Gateway for India", assumptions: [], tasks: [], known: ["Collects in: India"], askBack: [ASK] });
    expect(answer.headline).toBe(ASK.question);
    expect(answer.summary).toContain(ASK.reason);
    expect(answer.summary).toContain("So far I have: Collects in: India.");
    expect(answer.askBack?.[0]?.choices).toEqual(ASK.choices);
    expect(answer.options).toEqual([]);
    expect(historyAnswerText(answer).startsWith(ASKED_FOR_DETAILS)).toBe(true);
  });
});
