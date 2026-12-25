import { describe, expect, it } from "vitest";
import { countryCode } from "./country-code";
import { detectPayrollColumns, readPayroll } from "./payroll";

describe("countries as payroll sheets write them", () => {
  it.each([
    ["IN", "IN"], ["in", "IN"], ["India", "IN"], [" philippines ", "PH"], ["The Netherlands", "NL"], ["Netherlands", "NL"],
    ["UK", "GB"], ["U.K.", "GB"], ["United Kingdom", "GB"], ["U.S.A.", "US"], ["United States", "US"], ["US", "US"], ["UAE", "AE"],
    ["Türkiye", "TR"], ["Turkey", "TR"], ["Czech Republic", "CZ"], ["Côte d'Ivoire", "CI"], ["Hong Kong", "HK"], ["South Korea", "KR"],
    ["Germany", "DE"], ["Russia", "RU"], ["Trinidad and Tobago", "TT"], ["Bosnia & Herzegovina", "BA"],
  ])("reads %s as %s", (text, code) => expect(countryCode(text)).toBe(code));

  it.each(["", "Remote", "EU", "ZZ", "SU", "Bangalore", "12"])("does not guess at %j", (text) => expect(countryCode(text)).toBeNull());

  it("keeps the country of a sheet that spells it out, and says which ones it can't read", () => {
    const table = [["Name", "Country", "Currency", "Net pay"], ["A", "India", "INR", "1000"], ["B", "Remote", "EUR", "1000"], ["C", "", "PHP", "1000"]];
    const { rows } = readPayroll(table, detectPayrollColumns(table[0]!), "receive");
    expect(rows.map(({ country, unreadCountry }) => [country, unreadCountry])).toEqual([["IN", undefined], [null, "Remote"], [null, undefined]]);
  });
});
