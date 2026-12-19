import type { PriceRow } from "@railor/core";
import { isPlaceholder } from "./fact-placeholder";

type Assessment = PriceRow["profileAssessment"];
const BOILERPLATE_NOTE = /^(?:Rate and fee as |Read from |The calculator used |Public .* funding|The website gives a standard|Includes .*?\. Confirm )/i;

export function cleanLines(lines: Array<string | null | undefined>): string[] {
  return lines
    .map((line) => line?.trim())
    .filter((line): line is string => typeof line === "string" && line.length > 0 && !isPlaceholder(line) && !BOILERPLATE_NOTE.test(line));
}

export function hasKycContent(assessment: Assessment): boolean {
  const kyc = assessment?.kyc;
  const documents = kyc?.documents?.length ? kyc.documents : cleanLines(assessment?.verification ?? []);
  return Boolean(kyc?.approvalTime || documents.length);
}
