"use client";

import { useState } from "react";
import { ArrowRight, FileSpreadsheet, FileText, Loader2, Upload } from "lucide-react";
import { Flag } from "@railor/ui";
import { EXAMPLE_PAYROLL_CSV, PAYROLL_MAX_ROWS } from "../../lib/payroll";
import { parseCsv } from "../../lib/spreadsheet";
import { PayrollConnections, type ConnectionProps } from "./payroll-connections";
import p from "./payroll-pricing.module.css";

const sample = parseCsv(EXAMPLE_PAYROLL_CSV).slice(1);
const number = new Intl.NumberFormat("en-US");

type UploadProps = ConnectionProps & {
  reading: boolean;
  onChoose: () => void;
  onDrop: (file: File) => void;
  onExample: () => void;
  onPayslips: () => void;
};

export function PayrollUpload({ reading, onChoose, onDrop, onExample, onPayslips, ...connections }: UploadProps) {
  const [dragging, setDragging] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const blocked = reading || connecting;
  return (
    <section className={p.importGrid} aria-label="Import payroll">
      <div className={p.importFiles}>
        <button
          className={p.dropSheet}
          type="button"
          aria-busy={reading}
          disabled={blocked}
          data-dragging={dragging}
          onClick={onChoose}
          onDragOver={event => {
            event.preventDefault();
            if (blocked) return;
            event.dataTransfer.dropEffect = "copy";
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (file && !blocked) onDrop(file);
          }}
        >
          <span className={p.sheetArt} aria-hidden="true">
            <span><FileSpreadsheet size={32} strokeWidth={1.6}/></span>
          </span>
          <strong>{reading ? "Reading your sheet…" : dragging ? "Release to import" : "Drop your payroll sheet here"}</strong>
          <span className={p.formats}>CSV or Excel (.xlsx) · Up to {PAYROLL_MAX_ROWS} payouts</span>
          <span className={p.browse}>
            {reading ? <Loader2 size={17} aria-hidden /> : <Upload size={17} aria-hidden />}
            {reading ? "Reading file" : "Choose file"}
          </span>
        </button>
        <button className={p.payslipLink} type="button" onClick={onPayslips} disabled={blocked}>
          <FileText size={17} aria-hidden />Import payslips instead<ArrowRight size={15} aria-hidden />
        </button>
      </div>
      <div className={p.importOptions}>
        <PayrollConnections {...connections} disabled={reading} busy={connecting} setBusy={setConnecting} />
        <div className={p.sample}>
          <button type="button" onClick={onExample} disabled={blocked}>Use example sheet <ArrowRight size={15} aria-hidden /></button>
          <details>
            <summary>Example payroll</summary>
            <p>Use one row per person. Include the payout currency and either net pay or the amount to send.</p>
            <table aria-label="Example payroll with fictional employees">
              <thead><tr><th>Employee</th><th>Currency</th><th>Net pay</th></tr></thead>
              <tbody>{sample.map(([name, country, currency, , net]) => (
                <tr key={name}>
                  <td>{name?.replace(" (example)", "")}</td>
                  <td><span>{country && <Flag code={country} size={17} round />}{currency}</span></td>
                  <td>{number.format(Number(net))}</td>
                </tr>
              ))}</tbody>
            </table>
          </details>
        </div>
      </div>
    </section>
  );
}
