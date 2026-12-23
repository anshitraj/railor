"""Cross-check Railor's dated World Bank survey against its official workbook.

Run from the repository with python scripts/verify-remittance-prices.py.
An optional first argument supplies a previously downloaded official XLSX.
Reads in memory and prints aggregate counts only. No writes or database access.
"""
from collections import Counter, defaultdict
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import runpy
import sys
from urllib.request import urlopen
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "packages/core/src/public-pricing/data/world-bank-remittances.json"
IMPORTER = runpy.run_path(str(ROOT / "scripts/import-remittance-prices.py"))
FIELDS = ("provider", "observedAt", "sourceCountry", "destinationCountry",
          "sourceCurrency", "amount", "fee", "fxMarginPct", "totalCostPct",
          "paymentMethod", "pickupMethod", "delivery", "transparent")


def read_workbook(data, local_path):
    if local_path:
        buf = Path(local_path).read_bytes()
    else:
        url = data["downloadUrl"]
        if not re.fullmatch(r"https://datacatalogfiles\.worldbank\.org/ddh-published/0037898/DR\d+/[\w.-]+\.xlsx", url):
            raise ValueError("Expected a World Bank RPW workbook URL")
        with urlopen(url, timeout=90) as response:
            buf = response.read(130_000_000)
    if sha256(buf).hexdigest() != data["workbookSha256"]:
        raise ValueError("Workbook differs from the recorded source version")
    return BytesIO(buf)


def verified_rows(data, book):
    year, quarter = data["period"].split(" Q")
    period = f"{year}_{quarter}Q"
    ids = {p["name"]: p["slug"] for p in data["providers"]}
    if len(ids) != len(data["providers"]) or len(set(ids.values())) != len(ids):
        raise ValueError("Ambiguous provider identifiers")
    strings = ["".join(si.itertext()) for si in ET.fromstring(book.read("xl/sharedStrings.xml"))]
    for row in IMPORTER["read_rows"](book, "xl/worksheets/sheet6.xml", strings):
        if row.get("B") != period or row.get("AI", "").lower() != "yes":
            continue
        provider = ids.get(row.get("O", "").strip())
        for a, c, f, m, t in (("T", "V", "W", "Y", "Z"), ("AA", "AC", "AD", "AF", "AG")):
            principal, fee, margin, total = (IMPORTER["number"](row.get(k)) for k in (a, f, m, t))
            if None in (principal, fee, margin, total) or principal <= 0 or fee < 0:
                continue
            if abs(100 * fee / principal + margin - total) > 0.01:
                continue
            stamp = IMPORTER["date"](row.get("AO"))
            if provider and stamp and row.get("C") and row.get("I") and re.fullmatch("[A-Z]{3}", row.get(c, "")):
                yield (provider, stamp, row["C"], row["I"], row[c], principal, fee, margin, total,
                       row.get("Q", ""), row.get("AN", ""), row.get("S", ""), True)


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    expected = Counter(tuple(sample[k] for k in FIELDS) for sample in data["samples"])
    with ZipFile(read_workbook(data, sys.argv[1] if len(sys.argv) > 1 else None)) as book:
        # A single survey entry can support at most one matching local record.
        found = Counter(verified_rows(data, book))
    matches = expected & found
    dates = defaultdict(set)
    for provider, day, *_ in matches:
        dates[provider].add(day)
    missing = sum((expected - matches).values())
    print(json.dumps({
        "evidence": "historical_survey_only", "period": data["period"],
        "verified_entries": len(dates), "matched_samples": sum(matches.values()),
        "unmatched_samples": missing, "entries_with_seven_or_more_dates": sum(len(s) >= 7 for s in dates.values()),
        "distinct_country_pairs": len({(row[2], row[3]) for row in matches}),
    }))
    if missing or not matches or len(dates) != data["providerEntryCount"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
