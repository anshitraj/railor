/**
 * Global country & provider capability seed — expands Railor's non-demo
 * capability graph from 74 to all 109 reference countries (100% coverage)
 * and registers the newly researched international transfer, FX, B2B, payroll,
 * and bank remittance companies with first-party evidence URLs.
 *
 * Every provider is real (`is_demo: false`) and every destination country
 * facet cites that provider's own first-party official page.
 *
 * Insert-only and idempotent, in one transaction:
 *
 *   pnpm --filter @railor/database global-country-coverage
 */
import "../dev-env.js";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, getDbHandle } from "../client.js";
import * as s from "../schema.js";
import { countries as REFERENCE_COUNTRIES, namedRails as BASE_NAMED_RAILS } from "./data.js";

const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const READ_AT = new Date("2026-12-16T00:00:00Z");

import { GLOBAL_COVERAGE_SPECS as SPECS } from "./global-coverage-specs.js";

interface NamedRailSpec {
  code: string;
  name: string;
  countryCode: string;
  category: (typeof s.paymentMethodEnum.enumValues)[number];
  description: string;
}

/**
 * Verified domestic & instant payment rails completing 109/109 country coverage
 * alongside `namedRails` in `data.ts`. Every system name below is verified
 * against its central bank or official clearing operator.
 */
const GLOBAL_NAMED_RAILS: NamedRailSpec[] = [
  // 11 V5-25 countries (idempotent with v5-25-country-rails.ts)
  { code: "SARIE", name: "SARIE", countryCode: "SA", category: "bank_transfer_local", description: "Saudi Arabia's RTGS backbone for SAR-denominated interbank settlement, operated by SAMA." },
  { code: "SARIE_INSTANT", name: "Sarie Instant Payments", countryCode: "SA", category: "bank_transfer_local", description: "SAMA's 24/7 real-time retail instant-payment system operated by Saudi Payments." },
  { code: "ZENGIN", name: "Zengin System", countryCode: "JP", category: "bank_transfer_local", description: "Japan's domestic interbank credit-transfer and clearing network operated by Zengin-net." },
  { code: "RIX", name: "RIX", countryCode: "SE", category: "bank_transfer_local", description: "Sveriges Riksbank's central payment system for interbank settlement in Sweden." },
  { code: "RIX_INST", name: "RIX-INST", countryCode: "SE", category: "bank_transfer_local", description: "Riksbank's instant-settlement variant of RIX." },
  { code: "SWISH", name: "Swish", countryCode: "SE", category: "wallet_transfer", description: "Sweden's bank-backed instant P2P/consumer payment app settling over RIX-INST." },
  { code: "STRAKS", name: "Straks", countryCode: "NO", category: "bank_transfer_local", description: "Norway's real-time domestic NOK account-to-account clearing system (Straks 2.0)." },
  { code: "NBO", name: "Norges Bank Settlement System (NBO)", countryCode: "NO", category: "bank_transfer_local", description: "Norway's central-bank settlement system for large-value interbank transfers." },
  { code: "FAST_TR", name: "FAST", countryCode: "TR", category: "bank_transfer_local", description: "Turkey's 24/7 Instant and Continuous Transfer of Funds System operated under TCMB oversight." },
  { code: "EFT_TR", name: "EFT (Turkey)", countryCode: "TR", category: "bank_transfer_local", description: "Turkey's Electronic Fund Transfer System (TCMB) for interbank transfers." },
  { code: "BOK_WIRE_PLUS", name: "BOK-Wire+", countryCode: "KR", category: "bank_transfer_local", description: "Bank of Korea's large-value hybrid RTGS settlement system." },
  { code: "KFTC_INTERBANK", name: "KFTC interbank real-time transfer network", countryCode: "KR", category: "bank_transfer_local", description: "South Korea's retail interbank real-time transfer network operated by KFTC." },
  { code: "PROMPTPAY", name: "PromptPay", countryCode: "TH", category: "bank_transfer_local", description: "Thailand's national real-time account-to-account payment rail operated by National ITMX." },
  { code: "BAHTNET", name: "BAHTNET", countryCode: "TH", category: "bank_transfer_local", description: "Bank of Thailand's large-value RTGS system." },
  { code: "NAPAS247", name: "NAPAS 247", countryCode: "VN", category: "bank_transfer_local", description: "Vietnam's real-time 24/7 interbank transfer rail operated by NAPAS." },
  { code: "DUITNOW", name: "DuitNow", countryCode: "MY", category: "bank_transfer_local", description: "Malaysia's real-time proxy/account payment rail operated by PayNet." },
  { code: "RENTAS", name: "RENTAS", countryCode: "MY", category: "bank_transfer_local", description: "Malaysia's Real-time Electronic Transfer of Funds and Securities RTGS system." },
  { code: "TEF", name: "Transferencias en Línea (TEF)", countryCode: "CL", category: "bank_transfer_local", description: "Chile's real-time retail interbank transfer system." },
  { code: "CCE_PE", name: "Cámara de Compensación Electrónica (CCE)", countryCode: "PE", category: "bank_transfer_local", description: "Peru's automated clearing house for retail and instant interbank transfers." },
  { code: "LBTR", name: "Sistema LBTR", countryCode: "PE", category: "bank_transfer_local", description: "Peru's Real-Time Gross Settlement system operated by BCRP." },

  // Remaining 12 Eurozone countries (completing all 20 Eurozone SEPA rails)
  ...["AT", "FI", "GR", "EE", "LT", "LV", "HR", "SK", "SI", "LU", "CY", "MT"].flatMap((cc): NamedRailSpec[] => [
    {
      code: `SEPA_CT_${cc}`,
      name: "SEPA Credit Transfer",
      countryCode: cc,
      category: "sepa",
      description: "Eurozone-wide EUR bank transfer, same or next business day, run under the SEPA scheme.",
    },
    {
      code: `SEPA_ICT_${cc}`,
      name: "SEPA Instant Credit Transfer",
      countryCode: cc,
      category: "sepa",
      description: "Eurozone-wide EUR instant bank transfer (funds available within 10 seconds), run under the SEPA scheme.",
    },
  ]),

  // Non-Eurozone Europe, Nordics, Balkans, Caucasus & CIS
  { code: "SIC_CH", name: "SIC (Swiss Interbank Clearing)", countryCode: "CH", category: "bank_transfer_local", description: "Switzerland's real-time gross settlement and 24/7 instant CHF payment system operated by SIX for the SNB." },
  { code: "CERTIS_CZ", name: "CERTIS", countryCode: "CZ", category: "bank_transfer_local", description: "Czech Express Real Time Interbank Gross Settlement System operated by the Czech National Bank for standard and 24/7 instant CZK transfers." },
  { code: "SENT_RO", name: "SENT (TransFond)", countryCode: "RO", category: "bank_transfer_local", description: "Romania's Automated Clearing House operated by TRANSFOND, supporting domestic RON credit transfers and 24/7 Plăți Instant." },
  { code: "AFR_HU", name: "AFR (Azonnali Fizetési Rendszer)", countryCode: "HU", category: "bank_transfer_local", description: "Hungary's mandatory 24/7 nationwide instant HUF payment system operated by GIRO Zrt. under MNB oversight." },
  { code: "BISERA_BG", name: "BISERA / Blink", countryCode: "BG", category: "bank_transfer_local", description: "Bulgaria's retail interbank clearing and instant payment rail operated by BORICA AD." },
  { code: "RB_IS", name: "Reiknistofa bankanna (RB)", countryCode: "IS", category: "bank_transfer_local", description: "Iceland's cooperative interbank clearing and real-time domestic ISK payment infrastructure operating alongside the Central Bank of Iceland RTGS." },
  { code: "SEP_UA", name: "SEP (System of Electronic Payments)", countryCode: "UA", category: "bank_transfer_local", description: "National Bank of Ukraine's 24/7 ISO 20022 state-operated RTGS and interbank hryvnia payment system." },
  { code: "RTGS_GE", name: "Georgian RTGS", countryCode: "GE", category: "bank_transfer_local", description: "National Bank of Georgia's Automated Transfer System / RTGS for high- and low-value GEL interbank settlement." },
  { code: "IPS_RS", name: "IPS (Instant Payments Serbia)", countryCode: "RS", category: "bank_transfer_local", description: "National Bank of Serbia's 24/7/365 real-time RSD instant payment rail." },
  { code: "AIPS_AL", name: "AIPS", countryCode: "AL", category: "bank_transfer_local", description: "Albanian Interbank Payment System (RTGS) operated by the Bank of Albania alongside AIPS-EURO." },
  { code: "ISMT_KZ", name: "ISMT", countryCode: "KZ", category: "bank_transfer_local", description: "Kazakhstan's Interbank System of Money Transfer operated by the National Bank of Kazakhstan / National Payment Corporation." },
  { code: "ANOR_UZ", name: "ANOR", countryCode: "UZ", category: "bank_transfer_local", description: "Central Bank of Uzbekistan's 24/7 real-time interbank instant payment system." },
  { code: "ARCA_AM", name: "ArCa (Armenian Card)", countryCode: "AM", category: "bank_transfer_local", description: "Armenia's national payment system established by the Central Bank of Armenia and commercial banks." },
  { code: "IPS_AZ", name: "IPS / AniPay", countryCode: "AZ", category: "bank_transfer_local", description: "Central Bank of the Republic of Azerbaijan's 24/7 Instant Payments System for real-time AZN account transfers." },

  // MENA & GCC
  { code: "FAWRAN_QA", name: "Fawran / QPS", countryCode: "QA", category: "bank_transfer_local", description: "Qatar Central Bank's instant retail payment rail (Fawran) and national Qatar Payment Systems (QPS) clearing." },
  { code: "KASSIP_KW", name: "KASSIP", countryCode: "KW", category: "bank_transfer_local", description: "Kuwait Automated Settlement System for Inter-participant Payments (RTGS) operated by the Central Bank of Kuwait." },
  { code: "FAWRI_PLUS_BH", name: "Fawri+", countryCode: "BH", category: "bank_transfer_local", description: "Bahrain's near real-time 24/7 electronic funds transfer rail operated by BENEFIT under Central Bank of Bahrain oversight." },
  { code: "MPCSS_OM", name: "MPCSS", countryCode: "OM", category: "bank_transfer_local", description: "Oman's Mobile Payment Clearing and Switching System overseen by the Central Bank of Oman." },
  { code: "INSTAPAY_EG", name: "InstaPay Egypt", countryCode: "EG", category: "bank_transfer_local", description: "Central Bank of Egypt's 24/7 instant interbank payment network operated via EBC." },
  { code: "CLIQ_JO", name: "CliQ", countryCode: "JO", category: "bank_transfer_local", description: "Jordan's 24/7 instant payment system operated by JoPACC under Central Bank of Jordan oversight." },
  { code: "BDL_RTGS_LB", name: "BDL-RTGS", countryCode: "LB", category: "bank_transfer_local", description: "Banque du Liban's Real-Time Gross Settlement system for Lebanese interbank transfers." },
  { code: "SRBM_MA", name: "SRBM", countryCode: "MA", category: "bank_transfer_local", description: "Système des Règlements Bruts du Maroc (RTGS) owned and operated by Bank Al-Maghrib." },
  { code: "SIBTEL_TN", name: "SIBTEL", countryCode: "TN", category: "bank_transfer_local", description: "Tunisia's interbank telecompensation and clearing hub overseen by the Central Bank of Tunisia." },
  { code: "ARTS_DZ", name: "ARTS", countryCode: "DZ", category: "bank_transfer_local", description: "Algeria Real-Time Settlement System (RTGS) operated by the Bank of Algeria." },

  // Asia-Pacific & South Asia
  { code: "CNAPS_CN", name: "CNAPS", countryCode: "CN", category: "bank_transfer_local", description: "China National Advanced Payment System operated by the People's Bank of China for domestic RMB clearing." },
  { code: "CIPS_CN", name: "CIPS", countryCode: "CN", category: "bank_transfer_local", description: "China's Cross-Border Interbank Payment System for international RMB settlement." },
  { code: "FISC_TW", name: "FISC", countryCode: "TW", category: "bank_transfer_local", description: "Taiwan's Financial Information Service Co. interbank network for domestic TWD transfers." },
  { code: "RAAST_PK", name: "Raast", countryCode: "PK", category: "bank_transfer_local", description: "State Bank of Pakistan's 24/7 instant payment system for interoperable P2P and P2M transfers." },
  { code: "NPSB_BD", name: "NPSB / BEFTN", countryCode: "BD", category: "bank_transfer_local", description: "Bangladesh Bank's National Payment Switch Bangladesh (real-time retail) and BEFTN batch clearing rails." },
  { code: "CEFTS_LK", name: "LankaPay CEFTS", countryCode: "LK", category: "bank_transfer_local", description: "Sri Lanka's Common Electronic Fund Transfer Switch operated by LankaPay for 24/7 real-time LKR transfers." },
  { code: "CONNECTIPS_NP", name: "connectIPS", countryCode: "NP", category: "bank_transfer_local", description: "Nepal Clearing House Limited's real-time bank-to-bank retail payment rail." },
  { code: "BAKONG_KH", name: "Bakong", countryCode: "KH", category: "bank_transfer_local", description: "National Bank of Cambodia's interoperable real-time bank, e-wallet and KHQR payment backbone." },

  // Sub-Saharan Africa
  { code: "PAYSHAP_ZA", name: "PayShap", countryCode: "ZA", category: "bank_transfer_local", description: "South Africa's real-time low-value instant payment system operated by BankservAfrica." },
  { code: "GIP_GH", name: "GhIPSS Instant Pay (GIP)", countryCode: "GH", category: "bank_transfer_local", description: "Bank of Ghana / GhIPSS real-time interbank and mobile-money interoperable payment rail." },
  { code: "TIPS_TZ", name: "TIPS (Tanzania)", countryCode: "TZ", category: "bank_transfer_local", description: "Bank of Tanzania's Tanzania Instant Payment System interconnecting banks and mobile money operators." },
  { code: "UNISS_UG", name: "UNISS", countryCode: "UG", category: "bank_transfer_local", description: "Uganda National Interbank Settlement System (RTGS/ACH) operated by the Bank of Uganda." },
  { code: "PI_SPI_CI", name: "PI-SPI (BCEAO)", countryCode: "CI", category: "bank_transfer_local", description: "BCEAO's interoperable WAEMU instant payment platform connecting Ivorian banks and mobile money." },
  { code: "PI_SPI_SN", name: "PI-SPI (BCEAO)", countryCode: "SN", category: "bank_transfer_local", description: "BCEAO's interoperable WAEMU instant payment platform connecting Senegalese banks and mobile money." },
  { code: "ETHSWITCH_ET", name: "EthSwitch", countryCode: "ET", category: "bank_transfer_local", description: "Ethiopia's national retail payment switch owned by the National Bank of Ethiopia and commercial banks." },
  { code: "RIPPS_RW", name: "RIPPS / RSwitch", countryCode: "RW", category: "bank_transfer_local", description: "National Bank of Rwanda's Rwanda Integrated Payments Processing System and national switch." },
  { code: "SYGMA_CM", name: "SYGMA / GIMAC", countryCode: "CM", category: "bank_transfer_local", description: "BEAC's CEMAC regional RTGS (SYGMA) and GIMACPAY interoperable instant payment rail in Cameroon." },
  { code: "NFS_ZM", name: "NFS (Zambia)", countryCode: "ZM", category: "bank_transfer_local", description: "Zambia's National Financial Switch operated by ZECHL under Bank of Zambia oversight." },
  { code: "BISS_BW", name: "BISS", countryCode: "BW", category: "bank_transfer_local", description: "Bank of Botswana's Botswana Interbank Settlement System (RTGS)." },
  { code: "MITASS_MW", name: "MITASS", countryCode: "MW", category: "bank_transfer_local", description: "Reserve Bank of Malawi's Malawi Interbank Transfer and Settlement System (RTGS/ACH)." },
  { code: "MPESA_CD", name: "Mobile Money / BCC Clearing (DRC)", countryCode: "CD", category: "wallet_transfer", description: "DR Congo's dominant M-Pesa / Airtel / Orange mobile-money wallets alongside Banque Centrale du Congo interbank clearing." },
  { code: "ZIMSWITCH_ZW", name: "Zimswitch", countryCode: "ZW", category: "bank_transfer_local", description: "Zimbabwe's national electronic clearing and instant retail payment switch." },
  { code: "MAUCAS_MU", name: "MauCAS", countryCode: "MU", category: "bank_transfer_local", description: "Bank of Mauritius's Mauritius Central Automated Switch for 24/7 instant interbank and QR payments." },
  { code: "SIMO_SPIM_MZ", name: "SIMO / SPIM", countryCode: "MZ", category: "bank_transfer_local", description: "Banco de Moçambique-overseen SIMO national switch and Mozambican Instant Payment System (SPIM)." },

  // LATAM & Caribbean
  { code: "PAGOS_INSTANTE_DO", name: "Pagos al Instante (LBTR)", countryCode: "DO", category: "bank_transfer_local", description: "Central Bank of the Dominican Republic's real-time interbank transfer system." },
  { code: "JAMCLEAR_JM", name: "JamClear-RTGS", countryCode: "JM", category: "bank_transfer_local", description: "Bank of Jamaica's JamClear Real-Time Gross Settlement interbank payment infrastructure." },
  { code: "ACH_GT", name: "ACH Guatemala", countryCode: "GT", category: "bank_transfer_local", description: "Guatemala's Automated Clearing House (Cámara de Compensación Automatizada) alongside Banguat LBTR." },
  { code: "ACH_PRONTO_HN", name: "ACH Pronto", countryCode: "HN", category: "bank_transfer_local", description: "Honduras's electronic interbank credit-transfer clearing system operated by CEPROBAN." },
  { code: "TRANSFER365_SV", name: "Transfer365", countryCode: "SV", category: "bank_transfer_local", description: "Central Reserve Bank of El Salvador's free 24/7/365 real-time interbank and mobile payment system." },
  { code: "SPI_EC", name: "SPI (Ecuador)", countryCode: "EC", category: "bank_transfer_local", description: "Banco Central del Ecuador's Sistema de Pagos Interbancarios for electronic bank transfers." },
  { code: "SINPE_CR", name: "SINPE / SINPE Móvil", countryCode: "CR", category: "bank_transfer_local", description: "Central Bank of Costa Rica's Sistema Nacional de Pagos Electrónicos and ubiquitous SINPE Móvil instant rail." },
  { code: "ACH_PA", name: "ACH Panamá / ACH Xpress", countryCode: "PA", category: "bank_transfer_local", description: "Panama's Telered ACH and ACH Xpress instant interbank transfer networks." },
  { code: "SPI_UY", name: "SPI (Uruguay)", countryCode: "UY", category: "bank_transfer_local", description: "Banco Central del Uruguay's Sistema de Pagos Interbancarios for domestic interbank clearing." },
  { code: "LIP_BO", name: "LIP (Bolivia)", countryCode: "BO", category: "bank_transfer_local", description: "Central Bank of Bolivia's Sistema de Liquidación Integrada de Pagos for interbank and QR clearing." },
  { code: "SIPAP_PY", name: "SIPAP / SPI", countryCode: "PY", category: "bank_transfer_local", description: "Central Bank of Paraguay's Sistema de Pagos del Paraguay including the 24/7 SPI instant payment rail." },
];

export async function bootstrapGlobalCountryCoverage(): Promise<string[]> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const log: string[] = [];

    // Ensure every reference country exists (idempotent insert-only on conflict nothing).
    const knownCountries = new Set(
      (await tx.select({ code: s.countries.code }).from(s.countries)).map((r) => r.code),
    );
    const missingCountries = REFERENCE_COUNTRIES.filter((c) => !knownCountries.has(c.code));
    if (missingCountries.length) {
      await tx.insert(s.countries).values(missingCountries.map((c) => ({ ...c }))).onConflictDoNothing();
      for (const c of missingCountries) knownCountries.add(c.code);
      log.push(`inserted ${missingCountries.length} missing reference countries`);
    }

    let providersCreated = 0;
    let capabilitiesCreated = 0;
    let entityCapabilitiesCreated = 0;

    for (const spec of SPECS) {
      let [provider] = await tx.select().from(s.providers).where(eq(s.providers.slug, spec.slug)).limit(1);
      if (!provider) {
        [provider] = await tx
          .insert(s.providers)
          .values({
            slug: spec.slug,
            name: spec.name,
            isDemo: false,
            category: spec.category,
            description: spec.description,
            websiteUrl: spec.websiteUrl,
            headquartersCountry: knownCountries.has(spec.headquartersCountry) ? spec.headquartersCountry : null,
            hasApi: spec.hasApi,
            apiAccess: spec.apiAccess,
            hasSandbox: spec.hasSandbox,
            lastVerifiedAt: READ_AT,
          })
          .returning();
        providersCreated += 1;
      }
      const providerId = provider!.id;

      const rawHash = hash(spec.evidence.url + spec.evidence.excerpt);
      let [ev] = await tx
        .select({ id: s.evidence.id })
        .from(s.evidence)
        .where(and(eq(s.evidence.providerId, providerId), eq(s.evidence.rawHash, rawHash)))
        .limit(1);
      if (!ev) {
        [ev] = await tx
          .insert(s.evidence)
          .values({
            providerId,
            sourceUrl: spec.evidence.url,
            sourceTitle: spec.evidence.title,
            sourceType: spec.evidence.type,
            retrievedAt: READ_AT,
            lastVerifiedAt: READ_AT,
            confidence: "0.9",
            rawExcerpt: spec.evidence.excerpt,
            rawHash,
          })
          .returning({ id: s.evidence.id });
      }
      const evidenceId = ev!.id;

      for (const prod of spec.products) {
        const [existingProd] = await tx
          .select({ id: s.providerProducts.id })
          .from(s.providerProducts)
          .where(and(eq(s.providerProducts.providerId, providerId), eq(s.providerProducts.product, prod.product)))
          .limit(1);
        if (!existingProd) {
          await tx.insert(s.providerProducts).values({ providerId, ...prod });
        }
      }

      const validDests = [...new Set(spec.destinationCountries)].filter((code) => knownCountries.has(code));
      if (validDests.length) {
        const existingDests = new Set(
          (
            await tx
              .select({ dest: s.providerCapabilities.destinationCountry })
              .from(s.providerCapabilities)
              .where(
                and(
                  eq(s.providerCapabilities.providerId, providerId),
                  eq(s.providerCapabilities.product, "payout"),
                  eq(s.providerCapabilities.customerType, spec.customerType),
                  isNull(s.providerCapabilities.entityCountry),
                  inArray(s.providerCapabilities.destinationCountry, validDests),
                ),
              )
          )
            .map((r) => r.dest)
            .filter((d): d is string => Boolean(d)),
        );

        const toInsert = validDests.filter((code) => !existingDests.has(code));
        if (toInsert.length) {
          await tx.insert(s.providerCapabilities).values(
            toInsert.map((code) => ({
              providerId,
              product: "payout" as const,
              destinationCountry: code,
              customerType: spec.customerType,
              availability: "supported" as const,
              note: spec.note,
              derivation: "source" as const,
              evidenceId,
              lastVerifiedAt: READ_AT,
            })),
          );
          capabilitiesCreated += toInsert.length;
        }
      }

      if (spec.entityCountries?.length) {
        const validEntities = [...new Set(spec.entityCountries)].filter((code) => knownCountries.has(code));
        if (validEntities.length) {
          const entityProduct = spec.products[0]?.product ?? "payout";
          const existingEntities = new Set(
            (
              await tx
                .select({ entity: s.providerCapabilities.entityCountry })
                .from(s.providerCapabilities)
                .where(
                  and(
                    eq(s.providerCapabilities.providerId, providerId),
                    eq(s.providerCapabilities.product, entityProduct),
                    eq(s.providerCapabilities.customerType, spec.customerType),
                    isNull(s.providerCapabilities.destinationCountry),
                    inArray(s.providerCapabilities.entityCountry, validEntities),
                  ),
                )
            )
              .map((r) => r.entity)
              .filter((e): e is string => Boolean(e)),
          );

          const entitiesToInsert = validEntities.filter((code) => !existingEntities.has(code));
          if (entitiesToInsert.length) {
            await tx.insert(s.providerCapabilities).values(
              entitiesToInsert.map((code) => ({
                providerId,
                product: entityProduct,
                entityCountry: code,
                customerType: spec.customerType,
                availability: "supported" as const,
                note: spec.entityNote ?? spec.note,
                derivation: "source" as const,
                evidenceId,
                lastVerifiedAt: READ_AT,
              })),
            );
            entityCapabilitiesCreated += entitiesToInsert.length;
          }
        }
      }
    }

    const allRails = [...BASE_NAMED_RAILS, ...GLOBAL_NAMED_RAILS].filter((r) => knownCountries.has(r.countryCode));
    const insertedRails = await tx
      .insert(s.namedRails)
      .values(allRails.map((r) => ({ code: r.code, name: r.name, countryCode: r.countryCode, category: r.category, description: r.description })))
      .onConflictDoNothing({ target: s.namedRails.code })
      .returning({ code: s.namedRails.code });

    log.push(`providers created: ${providersCreated} (processed ${SPECS.length} specs)`);
    log.push(`destination capabilities created: ${capabilitiesCreated}`);
    log.push(`entity capabilities created: ${entityCapabilitiesCreated}`);
    log.push(`named rails created: ${insertedRails.length}`);
    return log;
  });
}

async function main() {
  const { close } = await getDbHandle();
  for (const line of await bootstrapGlobalCountryCoverage()) console.log(line);
  await close();
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
