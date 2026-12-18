"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ChartNoAxesCombined, History, KeyRound, Bookmark } from "lucide-react";
import { Screen } from "./screens";

const tours = [
  { id: "activity", icon: History, label: "Activity", href: "/docs/history", title: "Read your weekly activity", detail: "Find previous results and see how many checks led to provider visits and payments." },
  { id: "prices", icon: ChartNoAxesCombined, label: "Prices", href: "/docs/compare", title: "Compare a transfer", detail: "Enter one amount, compare what arrives and check the fees behind each estimate." },
  { id: "saved", icon: Bookmark, label: "Saved routes", href: "/docs/saved", title: "Follow a currency pair", detail: "Save a route you use often and choose when Railor should email you about a rate change." },
  { id: "keys", icon: KeyRound, label: "API keys", href: "/docs/keys", title: "Connect your application", detail: "Find the key controls, learn who can manage access and check whether your first request arrived." },
] as const;

export function ProductTour() {
  const [index, setIndex] = useState(0);
  const tour = tours[index]!;
  return <section className="manual-tour">
    <div role="group" aria-label="Choose a workspace preview">
      {tours.map(({id, icon: Icon, label}, i) => <button type="button" key={id} aria-pressed={i === index} onClick={() => setIndex(i)}><Icon size={17} />{label}</button>)}
    </div>
    <div className="manual-showcase">
      <Screen name={tour.id} eager />
      <div aria-live="polite">
        <h2>{tour.title}</h2>
        <p>{tour.detail}</p>
        <Link href={tour.href}>Read the guide <ArrowRight size={16} /></Link>
      </div>
    </div>
  </section>;
}
