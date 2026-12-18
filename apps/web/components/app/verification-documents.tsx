"use client";

import { useRef, useState } from "react";
import { Building2, ChevronRight, LayoutGrid, X } from "lucide-react";
import { DOC_LABEL, kycSpecimenSummary, type KycDocumentRow, type DocType } from "../../lib/kyc-documents";
import { DOC_SPECIMENS, DocumentArt } from "./kyc-document-art";
import s from "../price/provider-summary.module.css";

const entityNames = new Map([
  ["Private limited companies and LLPs", "Private limited company or LLP"],
  ["Sole proprietors", "Sole proprietor"],
  ["Partnership firms", "Partnership firm"],
  ["Individuals", "Individual"],
  ["Businesses", "Business"],
]);

// Only offer a selector for explicit, mutually exclusive headings in a provider's list.
export function documentGroups(rows: KycDocumentRow[]) {
  const category = (row: KycDocumentRow) => entityNames.get(row.text.split(":")[0]!);
  const names = [...entityNames.values()].filter(name => rows.some(row => category(row) === name));
  if (names.length < 2) return [];
  return names.map(name => ({
    name,
    rows: rows.filter(row => !category(row) || category(row) === name).flatMap((row): KycDocumentRow[] => {
      if (row.text.startsWith("Sole proprietors:") && row.text.includes("IEC certificate if exporting goods")) {
        return [
          { text: "Personal PAN card and brand name.", types: ["pan"], need: "required" },
          { text: "IEC certificate if exporting goods.", types: ["iec"], need: "sometimes" },
        ];
      }
      return [row];
    }),
  }));
}

export function VerificationDocuments({ rows, groups, selected, onChange, useProviderWording }: {
  rows: KycDocumentRow[];
  groups: ReturnType<typeof documentGroups>;
  selected?: string;
  useProviderWording?: boolean;
  onChange: (name: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<DocType | null>(null);
  const items = kycSpecimenSummary(rows);
  const preview = (type: DocType | null) => {
    setActive(type);
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  };
  const alternatives = rows.some(row => /GSTIN certificate or Certificate of Incorporation/i.test(row.text));
  const sections = [
    { label: "Required", list: items.filter(item => item.need === "required" && !(alternatives && ["business","gst"].includes(item.type))) },
    { label: "Provide one", list: alternatives ? items.filter(item => ["business","gst"].includes(item.type)) : [] },
    { label: "If requested", list: items.filter(item => item.need === "sometimes") },
  ];
  return (
    <>
      {items.length > 0 && <div className={s.bar}>
        <h2>Documents</h2>
        <button type="button" className={s.preview} onClick={() => preview(null)}><LayoutGrid size={16} />Preview all</button>
      </div>}
      {groups.length > 0 && <label className={s.selector}>
        <Building2 size={19} />
        <select value={selected} onChange={e => onChange(e.target.value)} aria-label="Applicant type">
          {groups.map(g => <option key={g.name}>{g.name}</option>)}
        </select>
      </label>}
      {useProviderWording ? (
        <section className={s.documents}>
          <ul>{rows.map(row => {
            const sample = items.find(item => row.types.includes(item.type));
            return <li key={row.text}>{sample ? (
              <button type="button" onClick={() => preview(sample.type)}>
                <DocumentArt type={sample.type} height={34} />
                {row.text}
                <ChevronRight size={18} />
              </button>
            ) : <p className={s.requirement}>{row.text}</p>}</li>;
          })}</ul>
        </section>
      ) : sections.map(({ label, list }) => list.length > 0 && (
        <section key={label} className={s.documents}>
          <h3>{label} <span>{list.length}</span></h3>
          <ul>{list.map(({ type }) => (
            <li key={type}><button type="button" onClick={() => preview(type)}>
              <DocumentArt type={type} height={34} />
              {DOC_LABEL[type]}
              <ChevronRight size={18} />
            </button></li>
          ))}</ul>
        </section>
      ))}
      {!useProviderWording && rows.filter(row => row.types.every(type => type === "other")).map(row => (
        <p className={s.note} key={row.text}>{row.text}</p>
      ))}
      <dialog className={s.dialog} ref={dialog} aria-label="Sample documents to have ready"
        onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
        <header>
          <strong>{active ? DOC_LABEL[active] : "Sample documents"}</strong>
          <button type="button" aria-label="Close preview" onClick={() => dialog.current?.close()}><X /></button>
        </header>
        {items.filter(item => !active || item.type === active).map(({ type, label }) => {
          const meta = DOC_SPECIMENS[type];
          return <section key={type}>
            {!active && <h3>{label}</h3>}
            {meta && <><img src={meta.src} alt={meta.alt} loading="lazy" /><p>{meta.hint}</p></>}
            {rows.filter(row => row.types.includes(type)).map(row => <p key={row.text}>{row.text}</p>)}
          </section>;
        })}
      </dialog>
    </>
  );
}
