import type { ReactNode } from "react";
import { ArrowLeftRight, Check, Clock3, FileCheck, Landmark, Layers, ShieldCheck, Tag, WalletCards } from "lucide-react";
import { RailorLogo } from "../brand";
import s from "./provider-workspace.module.css";

export function ComparisonSummary({ context, headline, detail, cards }: {
  context: ReactNode;
  headline: ReactNode;
  detail?: ReactNode;
  cards: { name: ReactNode; label: string; value: string; note?: string; winner: boolean }[];
}) {
  // A long grouped payout can exceed half the width of a phone. Keep every digit.
  const wideAmount = cards.some(({ value }) => value.length >= 17 && /\d,\d{3}/.test(value));
  return <>
    <div className={s.brandLine}><RailorLogo height={25}/><span>{context}</span></div>
    <div className={s.headline}>
      <h2>{headline}</h2>
      {detail && <p>{detail}</p>}
      <svg viewBox="0 0 110 62" aria-hidden="true">
        <path d="M0 50C56 60 55 24 37 35S49 70 74 33" stroke="#b9845c" strokeDasharray="3 4" strokeWidth="1.4" fill="none"/>
        <path d="M53 21 108 2 81 44 73 29Z" fill="#fd7531"/>
        <path d="M108 2 69 26 66 41 75 31Z" fill="#bd370d"/>
        <path d="M108 2 69 26 66 41 64 24Z" fill="#ffb575"/>
      </svg>
    </div>
    <div className={s.cards} data-wide-amount={wideAmount || undefined}>
      {cards.map(({name,label,value,winner,note},i) => <div key={i} data-winner={winner}>
        <div className={s.name}>{name}{winner && <Check size={18} aria-label="Better estimate"/>}</div>
        <small>{label}</small><strong data-long={value.length > 12}>{value}</strong>
        {note && <small>{note}</small>}
      </div>)}
      {cards.length === 2 && <span className={s.vs}>VS</span>}
    </div>
  </>;
}

const icons = { "Transfer fee":Tag, "Exchange rate":ArrowLeftRight, "Total cost":Layers, Delivery:Clock3, "Payment method":Landmark, "Remittance proof":FileCheck, "Price source":WalletCards, "Money arrives":Clock3, "Approval time":Clock3, "Sign-up documents":ShieldCheck, Documents:FileCheck };
export function ComparisonRow({label, values, best}: {label:string; values: ReactNode[]; best?: number}) {
  const Icon = icons[label as keyof typeof icons] ?? Tag;
  return <div className={s.fact}>
    <span><Icon size={16} aria-hidden/>{label}</span>
    {values.map((value,i) => <div key={i} data-better={best === i}>{value}</div>)}
  </div>;
}
