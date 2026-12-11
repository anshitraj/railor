/** What a message from /contact can be about. Links pick one with ?topic=. */
export const CONTACT_TOPICS = [
  { id: "help", label: "Help using Railor" },
  { id: "payments", label: "Payment or refund" },
  { id: "business", label: "Business approval" },
  { id: "enterprise", label: "Enterprise" },
  { id: "other", label: "Something else" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["id"];

export const asContactTopic = (value: unknown): ContactTopic => CONTACT_TOPICS.find((topic) => topic.id === value)?.id ?? "help";

export const contactTopicLabel = (id: ContactTopic): string => CONTACT_TOPICS.find((topic) => topic.id === id)!.label;
