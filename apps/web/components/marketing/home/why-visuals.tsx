import type { CSSProperties } from "react";
import { ChartColumn, ChartNoAxesCombined, Check, Code2, FileText, Users, type LucideIcon } from "lucide-react";
import { RailorMark } from "../../brand";
import { MetabolicLogo } from "../../app/ask/metabolic-logo";
import s from "./why-rows.module.css";

/** The same icons as the Tools menu, each in the colour of its film. */
const ICONS: Record<string, readonly [LucideIcon, string]> = {
  invoice: [FileText, "#19775b"],
  intelligence: [ChartColumn, "#8a1540"],
  monitor: [ChartNoAxesCombined, "#c84420"],
  payroll: [Users, "#0d6870"],
  api: [Code2, "#3e3a34"],
};

export function ProductMark({ id }: { id: string }) {
  const [Icon, color] = ICONS[id] ?? [];
  return <span className={s.mark} aria-hidden>
    {Icon ? <Icon size={25} color={color} /> : id === "metabolic" ? <MetabolicLogo size={32} /> :
      id === "pay" ? <RailorMark size={25} /> :
        <span className={s.logo}><img src="/brand/railor-r.png" alt="" width={16} height={21} /></span>}
  </span>;
}

const NETWORK = [
  ["wise", "Wise"],
  ["remitly", "Remitly"],
  ["revolut", "Revolut"],
  ["paypal", "PayPal"],
  ["xoom", "Xoom"],
  ["skydo", "Skydo"],
] as const;

/** Where each provider flies in from before it settles into the grid. */
const FROM = [["-46px", "-30px", "-9deg"], ["0px", "-44px", "6deg"], ["46px", "-30px", "9deg"], ["-52px", "26px", "7deg"], ["0px", "40px", "-6deg"], ["52px", "26px", "-8deg"]];

/** 1. Every provider in one list: the services you would otherwise check one by one gather into one Railor comparison. */
export function CompareVisual() {
  return (
    <div className={s.network}>
      <ul className={s.converge}>
        {NETWORK.map(([slug, name], index) => (
          <li
            key={slug}
            className={s.pchip}
            style={{ "--i": index, "--fx": FROM[index]![0], "--fy": FROM[index]![1], "--fr": FROM[index]![2] } as CSSProperties}
          >
            <img src={`/brand/providers/${slug}.${slug === "revolut" ? "svg" : slug === "paypal" ? "webp" : "png"}`} alt="" width={24} height={24} />
            <span>{name}</span>
          </li>
        ))}
      </ul>
      <div className={s.wire}><i /><i /><i /></div>
      <div className={s.result}>
        <span className={s.resultMark}><RailorMark size={28} /></span>
        <span className={s.resultText}><strong>One comparison</strong><small>Price · speed · eligibility</small></span>
        <span className={s.resultCheck}><Check size={15} strokeWidth={3} /></span>
      </div>
    </div>
  );
}
