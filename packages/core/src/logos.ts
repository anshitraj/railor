import { GuardedFetchError, guardedGet } from "./net-guard.js";

/**
 * Provider logos, taken from each provider's own website (its declared icons:
 * SVG icon, apple-touch-icon, then favicon) rather than a third-party logo
 * service — so a logo is always the brand's own published mark, and viewing
 * a provider page never leaks to an outside logo host.
 */

export interface ResolvedLogo {
  contentType: string;
  body: Buffer;
  sourceUrl: string;
}

const IMAGE_TYPES = new Set(["image/svg+xml", "image/png", "image/jpeg", "image/webp", "image/gif", "image/x-icon", "image/vnd.microsoft.icon"]);

/** Providers Railor prices or connects that may not have a registry row yet. */
export const KNOWN_PROVIDER_SITES: Record<string, string> = {
  wise: "https://wise.com",
  altitude: "https://altitude.xyz",
  poplin: "https://poplinmoney.com",
  "careem-pay": "https://www.careem.com",
  botim: "https://botim.me",
  aspora: "https://www.aspora.com",
  "eand-money": "https://www.eandmoney.com",
  "al-ansari-exchange": "https://alansariexchange.com",
  "lulu-exchange": "https://luluexchange.com",
  wio: "https://wio.io",
  ruya: "https://ruyabank.ae",
  global66: "https://www.global66.com",
  arq: "https://www.arqfinance.com",
  "taptap-send": "https://www.taptapsend.com",
  remitly: "https://www.remitly.com",
  xoom: "https://www.xoom.com",
  airwallex: "https://www.airwallex.com",
  payzoll: "https://payzoll.finance",
  skydo: "https://www.skydo.com",
  infinity: "https://www.infinityapp.in",
  mulya: "https://www.mulya.co",
  zendt: "https://www.zendtpayments.com",
  "dodo-payments": "https://dodopayments.com",
  paystack: "https://paystack.com",
  payu: "https://payu.in",
  phonepe: "https://business.phonepe.com",
  instamojo: "https://www.instamojo.com",
  easebuzz: "https://easebuzz.in",
  yoco: "https://www.yoco.com",
  creem: "https://www.creem.io",
  paddle: "https://www.paddle.com",
  paystrax: "https://paystrax.com",
  zoltmoney: "https://zoltmoney.com",
  razorpay: "https://razorpay.com",
  winvesta: "https://www.winvesta.in",
  payglocal: "https://payglocal.in",
  xflow: "https://www.xflowpay.com",
  dashx: "https://dashx.xyz",
  cashfree: "https://www.cashfree.com",
  pingpong: "https://in.pingpongx.com",
  karbon: "https://www.karboncard.com",
  refrens: "https://www.refrens.com",
  salt: "https://www.salt.pe",
  briskpe: "https://www.briskpe.com",
  revolut: "https://www.revolut.com",
  circle: "https://www.circle.com",
  tether: "https://tether.to",
  uniswap: "https://app.uniswap.org",
  titan: "https://titan.exchange",
  xerof: "https://xerof.com",
  coindcx: "https://coindcx.com",
  coinswitch: "https://coinswitch.co",
  disburz: "https://disburz.money",
  payoneer: "https://www.payoneer.com",
  paypal: "https://www.paypal.com",
  stripe: "https://stripe.com",
  mercury: "https://mercury.com",
  wazirx: "https://wazirx.com",
  mudrex: "https://mudrex.com",
  zebpay: "https://zebpay.com",
  koinbx: "https://koinbx.com",
  ledgerpe: "https://settle.ledgerpe.com",
  "hdfc-bank": "https://www.hdfc.bank.in",
  "idfc-first-bank": "https://www.idfcfirst.bank.in",
  "canara-bank": "https://www.canarabank.bank.in",
  "state-bank-of-india": "https://sbi.bank.in",
  lemfi: "https://lemfi.com",
  sendwave: "https://www.sendwave.com",
  nala: "https://www.nala.com",
  giottus: "https://www.giottus.com",
  suncrypto: "https://suncrypto.in",
  flitpay: "https://www.flitpay.com",
  koinx: "https://koinx.com",
  koinly: "https://koinly.io",
  cleartax: "https://cleartax.in",
  incometax: "https://www.incometax.gov.in",
  bridge: "https://www.bridge.xyz",
  nium: "https://www.nium.com",
  moonpay: "https://www.moonpay.com",
  coinbase: "https://www.coinbase.com",
  paxos: "https://paxos.com",
  blindpay: "https://blindpay.com",
  crossmint: "https://www.crossmint.com",
  "bitso-juno": "https://buildwithjuno.com",
  singx: "https://www.singx.co",
  flutterwave: "https://send.flutterwave.com",
  "atlantic-money": "https://atlantic.money",
  worldfirst: "https://www.worldfirst.com",
  transfermate: "https://www.transfermate.com",
  verto: "https://www.vertofx.com",
  "currencies-direct": "https://www.currenciesdirect.com",
  torfx: "https://www.torfx.com",
  moneycorp: "https://www.moneycorp.com",
  "equals-money": "https://www.equalsmoney.com",
  sokin: "https://sokin.com",
  currenxie: "https://www.currenxie.com",
  statrys: "https://statrys.com",
  aspire: "https://aspireapp.com",
  venn: "https://www.venn.ca",
  loop: "https://www.bankonloop.com",
  qonto: "https://qonto.com",
  finom: "https://finom.co",
  relay: "https://relayfi.com",
  orbitremit: "https://www.orbitremit.com",
  globalwebpay: "https://www.globalwebpay.com",
  pandaremit: "https://www.pandaremit.com",
  afriex: "https://www.afriex.com",
  nsave: "https://www.nsave.com",
  moneygram: "https://www.moneygram.com",
  "remessa-online": "https://www.remessaonline.com.br",
  koronapay: "https://koronapay.com",
  kambista: "https://kambista.com",
  brex: "https://www.brex.com",
  ramp: "https://ramp.com",
  rho: "https://www.rho.co",
  corpay: "https://www.corpay.com",
  convera: "https://convera.com",
  ebury: "https://ebury.com",
  ibanfirst: "https://www.ibanfirst.com",
  sunrate: "https://www.sunrate.com",
  wallex: "https://www.wallex.asia",
  "lianlian-global": "https://www.lianlianglobal.com",
  starling: "https://www.starlingbank.com",
  tide: "https://www.tide.co",
  paysera: "https://www.paysera.com",
  profee: "https://www.profee.com",
  "stc-bank": "https://stcbank.com.sa",
  urpay: "https://urpay.com.sa",
  enjaz: "https://www.bankalbilad.com",
  "ooredoo-money": "https://www.ooredoo.qa",
  "al-fardan-exchange": "https://alfardanexchange.com",
  "bfc-pay": "https://www.bfc.com.bh",
  sentbe: "https://www.sentbe.com",
  "gme-remit": "https://www.gmeremit.com",
  "sbi-remit": "https://www.remit.co.jp",
  "smiles-remit": "https://www.smileswallet.com",
  bigpay: "https://www.bigpayme.com",
  merchantrade: "https://www.merchantrademoney.com",
  wirebarley: "https://www.wirebarley.com",
  nomad: "https://www.nomadglobal.com",
  mukuru: "https://www.mukuru.com",
  pesa: "https://www.pesa.co",
  eversend: "https://eversend.co",
  deel: "https://www.deel.com",
  "mobily-pay": "https://mobilypay.sa",
  d360: "https://d360.com",
  barq: "https://barq.com",
  tiqmo: "https://tiqmo.com",
  hanpass: "https://www.hanpass.com",
  moin: "https://www.themoin.com",
  shyft: "https://www.shyft.co.za",
  futureforex: "https://futureforex.co.za",
  "mama-money": "https://www.mamamoney.co.za",
  fincra: "https://fincra.com",
  leatherback: "https://leatherback.co",
  accrue: "https://useaccrue.com",
  "chipper-cash": "https://chippercash.com",
  kraken: "https://www.kraken.com",
  bitvavo: "https://bitvavo.com",
  gemini: "https://www.gemini.com",
  binance: "https://www.binance.com",
  buda: "https://www.buda.com",
  luno: "https://www.luno.com",
  indodax: "https://indodax.com",
  bitkub: "https://www.bitkub.com",
  "independent-reserve": "https://www.independentreserve.com",
  "btc-markets": "https://www.btcmarkets.net",
  coinjar: "https://www.coinjar.com",
  upbit: "https://upbit.com",
  bithumb: "https://www.bithumb.com",
  coinone: "https://coinone.co.kr",
  bitoasis: "https://bitoasis.net",
  extravelmoney: "https://www.extravelmoney.com",
  hopremit: "https://moneyhop.co",
  hiwipay: "https://hiwipay.com",
  "orient-exchange": "https://www.orientexchange.in",
  "thomas-cook-india": "https://www.thomascook.in",
  "unimoni-india": "https://www.unimoni.in",
  "icici-bank": "https://www.icici.bank.in",
  "axis-bank": "https://www.axisbank.com",
  "indusind-bank": "https://www.indusind.com",
  flywire: "https://www.flywire.com",
  abound: "https://www.joinabound.com",
  remit2any: "https://www.remit2any.com",
  rupeeflo: "https://www.rupeeflo.com",
  "ace-money-transfer": "https://acemoneytransfer.com",
  "felix-pago": "https://www.felixpago.com",
  "boss-money": "https://www.bossmoney.com",
  pangea: "https://www.pangeamoneytransfer.com",
  talkremit: "https://www.talkremit.com",
  "opal-transfer": "https://www.opaltransfer.com",
  "kabayan-remit": "https://www.kabayanremit.com",
  "al-mulla-exchange": "https://www.almullaexchange.com",
  "al-muzaini": "https://www.muzaini.com",
  "beyon-money": "https://www.beyonmoney.com",
  walletii: "https://walletii.om",
  thawani: "https://thawani.om",
  neema: "https://www.getneema.com",
  okoora: "https://www.okoora.com",
  "kyodai-remittance": "https://kyodairemittance.com",
  moneymatch: "https://moneymatch.co",
  "sunway-money": "https://sunwaymoney.com",
  flip: "https://flip.id",
  topremit: "https://topremit.com",
  xtransfer: "https://www.xtransfer.com",
  yuh: "https://www.yuh.com",
  "neon-ch": "https://www.neon-free.ch",
  "knightsbridge-fx": "https://www.knightsbridgefx.com",
  "flash-payments": "https://www.flash-payments.com",
  bcremit: "https://www.bcremit.com",
  dahabshiil: "https://www.dahabshiil.com",
  "zen-com": "https://www.zen.com",
  takenos: "https://www.takenos.com",
  wallbit: "https://www.wallbit.io",
  belo: "https://www.belo.app",
  littio: "https://www.littio.co",
  "max-maicoin": "https://max.maicoin.com",
  quidax: "https://www.quidax.com",
  airtm: "https://www.airtm.com",
  astropay: "https://www.astropay.com",
  prex: "https://www.prexcard.com",
  "vita-wallet": "https://vitawallet.io",
  "el-dorado": "https://eldorado.io",
  rextie: "https://www.rextie.com",
  grabrfi: "https://www.grabrfi.com",
  "covercy-pay": "https://www.covercypay.com",
  hubpay: "https://www.hubpay.ae",
  cenoa: "https://www.cenoa.com",
  youtrip: "https://www.you.co",
  transwap: "https://www.transwap.com",
  walutomat: "https://www.walutomat.pl",
  "fin-do": "https://www.fin.do",
  "sling-money": "https://morsemoney.com",
  paga: "https://www.mypaga.com",
  tazapay: "https://tazapay.com",
  "yellow-card": "https://yellowcard.io",
  lumon: "https://www.lumonpay.com",
  "key-currency": "https://www.keycurrency.co.uk",
  ruul: "https://ruul.io",
  "cedar-money": "https://cedar.money",
  bybit: "https://www.bybit.com",
  foxbit: "https://foxbit.com.br",
  ndax: "https://ndax.io",
  uption: "https://www.uption.com.tr",
  deemoney: "https://www.deemoney.com",
  "ctbc-bank": "https://www.ctbcbank.com",
  "esun-bank": "https://www.esunbank.com",
  "cathay-united-bank": "https://www.cathaybk.com.tw",
  "bank-of-taiwan": "https://www.bot.com.tw",
  "cib-egypt": "https://www.cibeg.com",
  "nbe-egypt": "https://www.nbe.com.eg",
  "banque-misr": "https://www.banquemisr.com",
  "attijariwafa-bank": "https://www.attijariwafabank.com",
  "cih-bank": "https://www.cihbank.ma",
  wafacash: "https://www.wafacash.com",
  "cash-plus-ma": "https://www.cashplus.ma",
  vietcombank: "https://www.vietcombank.com.vn",
  techcombank: "https://techcombank.com",
  "bank-of-china": "https://www.boc.cn",
  "icbc-china": "https://www.icbc.com.cn",
  "alipay-cn": "https://global.alipay.com",
  "bdo-unibank": "https://www.bdo.com.ph",
  "bpi-ph": "https://www.bpi.com.ph",
  papara: "https://www.papara.com",
  "garanti-bbva": "https://www.garantibbva.com.tr",
  "kbank-th": "https://www.kasikornbank.com",
  kakaobank: "https://www.kakaobank.com",
  "caribe-express": "https://www.caribeexpress.com.do",
  landsbankinn: "https://www.landsbankinn.is/en",
  "arion-banki": "https://www.arionbanki.is/english/",
  "bank-of-georgia": "https://bankofgeorgia.ge/en",
  "tbc-bank": "https://www.tbcbank.ge/web/en",
  "rico-express": "https://www.rico.ge/en",
  inecobank: "https://www.inecobank.am/en",
  idram: "https://www.idram.am/en/",
  "kapital-bank": "https://www.kapitalbank.az/en",
  privatbank: "https://privatbank.ua/en",
  monobank: "https://www.monobank.ua",
  "easypay-bg": "https://www.easypay.bg/site/?lang=en",
  "bkt-albania": "https://www.bkt.com.al/en",
  "otp-banka-rs": "https://www.otpbanka.rs/en/",
  kaspi: "https://kaspi.kz",
  "freedom-bank-kz": "https://bankffin.kz/en",
  "payme-uz": "https://payme.uz",
  "uzum-bank": "https://uzumbank.uz/en",
  "aba-bank": "https://www.ababank.com",
  "wing-bank": "https://www.wingbank.com.kh/en/",
  flouci: "https://flouci.com",
  "whish-money": "https://whish.money",
  "omt-lebanon": "https://www.omt.com.lb",
  "arab-bank": "https://www.arabbank.com",
  "sg-algerie": "https://particuliers.societegenerale.dz",
  "mcb-mauritius": "https://mcb.mu",
  "hello-paisa": "https://www.hellopaisa.co.za",
  ecocash: "https://www.ecocash.co.zw",
  "dashen-bank": "https://dashenbanksc.com",
  "chapa-et": "https://chapa.co",
  "airtel-money": "https://www.airtel.africa",
  "jn-money": "https://www.jnmoneyonline.com",
  "bac-credomatic": "https://www.baccredomatic.com",
  meru: "https://www.getmeru.com",
  "banesco-panama": "https://www.banesco.com.pa",
  "biat-tunisia": "https://www.biat.com.tn",
  "nbm-malawi": "https://www.natbank.co.mw",
  "millennium-bim": "https://www.millenniumbim.co.mz",
  rawbank: "https://rawbank.com",
  "banco-popular-do": "https://popularenlinea.com",
  "ncb-jamaica": "https://www.jncb.com",
  "banco-bisa": "https://www.bisa.com",
  "itau-paraguay": "https://www.itau.com.py",
  "afriland-first-bank": "https://www.afrilandfirstbank.com",
  "interactive-brokers": "https://www.interactivebrokers.com",
  "hsbc-global-money": "https://www.hsbc.com",
  "dbs-remit": "https://www.dbs.com.sg",
  ocbc: "https://www.ocbc.com",
  uob: "https://www.uob.com.sg",
  "cibc-global-money": "https://www.cibc.com",
  "td-global-transfer": "https://www.td.com",
  commbank: "https://www.commbank.com.au",
  anz: "https://www.anz.com.au",
  maybank: "https://www.maybank2u.com.my",
  "standard-chartered": "https://www.sc.com",
  intermex: "https://www.intermexonline.com",
  viamericas: "https://www.viamericas.com",
  sharemoney: "https://www.sharemoney.com",
  placid: "https://www.placid.net",
  skrill: "https://www.skrill.com",
  n26: "https://n26.com",
  monzo: "https://monzo.com",
  "wave-africa": "https://www.wave.com",
  "orange-money": "https://orangemoney.fr",
  "mpesa-global": "https://www.safaricom.co.ke",
  bkash: "https://www.bkash.com",
  gcash: "https://www.gcash.com",
  easypaisa: "https://easypaisa.com.pk",
  "toucan-payments": "https://toucanpay.in",
  higlobe: "https://www.higlobe.com",
  husky: "https://www.husky.io",
  techfx: "https://www.techfx.com.br",
  "priyo-pay": "https://pay.priyo.com",
  remitbee: "https://www.remitbee.com",
  clearshift: "https://www.clearshiftinc.com",
  eximpe: "https://eximpe.com",
  currencyfair: "https://www.currencyfair.com",
  alpian: "https://www.alpian.com",
  veem: "https://www.veem.com",
  telexoo: "https://www.telexoo.com",
  ibani: "https://www.ibani.com",
  "b-sharpe": "https://www.b-sharpe.com",
  raenest: "https://raenest.com",
  grey: "https://grey.co",
  cleva: "https://www.getcleva.com",
  "elevate-pay": "https://www.elevatepay.co",
  paysend: "https://paysend.com",
  xe: "https://www.xe.com",
  dlocal: "https://www.dlocal.com",
  copperx: "https://copperx.io",
  caxton: "https://www.caxton.io",
  fairfx: "https://www.fairfx.com",
  passto: "https://www.passto.co.uk",
  transfez: "https://transfez.com",
  utoppia: "https://www.utoppia.com",
  bancoli: "https://bancoli.com",
  multipass: "https://multipass.co",
  "ifx-payments": "https://www.ifxpayments.com",
  "aussie-forex": "https://aussieforex.com.au",
  "smart-currency-exchange": "https://www.smartcurrencyexchange.com",
  "currency-transfer": "https://www.currencytransfer.com",
  payhere: "https://www.payhere.lk",
  "pouch-ph": "https://pouch.ph",
  juicyway: "https://juicyway.com",
  ofx: "https://www.ofx.com",
  bookmyforex: "https://www.bookmyforex.com",
  transfergo: "https://www.transfergo.com",
  valr: "https://www.valr.com",
  instarem: "https://www.instarem.com",
  ria: "https://www.riamoneytransfer.com",
  "western-union": "https://www.westernunion.com",
  "world-remit": "https://www.worldremit.com",
  bitso: "https://bitso.com",
  "coins-ph": "https://coins.ph",
  transak: "https://transak.com",
  internetowykantor: "https://internetowykantor.pl",
  dcom: "https://sendmoney.co.jp",
  africhange: "https://africhange.com",
  sendsprint: "https://sendsprint.com",
  moneytrans: "https://www.moneytrans.eu",
  "send-payments": "https://www.sendpayments.com",
  e9pay: "https://www.e9pay.co.kr",
  "seven-bank": "https://www.sevenbank.co.jp",
  remitguru: "https://www.remitguru.com",
  dolex: "https://www.dolex.com",
  "maxi-transfers": "https://www.maxitransfers.com",
  barri: "https://www.barri.com",
  kantox: "https://www.kantox.com",
  argentex: "https://www.argentex.com",
  "3s-money": "https://3s.money",
  tipalti: "https://tipalti.com",
  "papaya-global": "https://www.papayaglobal.com",
  remote: "https://remote.com",
  monex: "https://www.monexusa.com",
  stonex: "https://www.stonex.com",
  "halo-financial": "https://www.halofinancial.com",
  "spartan-fx": "https://www.spartanfx.co.uk",
  "clear-currency": "https://www.clearcurrency.co.uk",
  "rbc-international": "https://www.rbcroyalbank.com",
  "scotiabank-international": "https://www.scotiabank.com",
  "bmo-global": "https://www.bmo.com",
  westpac: "https://www.westpac.com.au",
  nab: "https://www.nab.com.au",
  "enbd-directremit": "https://www.emiratesnbd.com",
  alfred: "https://alfredpay.io",
  anclap: "https://anclap.com",
  baanx: "https://www.baanx.com",
  "banking-circle": "https://www.bankingcircle.com",
  bitgo: "https://www.bitgo.com",
  cowrie: "https://cowriesys.com",
  "episode-six": "https://episodesix.com",
  "fomo-pay": "https://www.fomopay.com",
  immersve: "https://immersve.com",
  kora: "https://korahq.com",
  lirium: "https://lirium.com",
  "mastercard-move": "https://www.mastercard.com",
  monavate: "https://www.monavate.com",
  moorwand: "https://www.moorwand.com",
  "mural-pay": "https://muralpay.com",
  "n-exchange": "https://n.exchange",
  onafriq: "https://onafriq.com",
  "onramp-money": "https://onramp.money",
  openpayd: "https://www.openpayd.com",
  parfin: "https://www.parfin.io",
  paycaddy: "https://www.paycaddy.com",
  "regency-fx": "https://www.regencyfx.com",
  ripple: "https://ripple.com",
  stablecore: "https://www.stablecore.com",
  "sterling-fx": "https://www.sterlingfx.co.uk",
  straitsx: "https://www.straitsx.com",
  thredd: "https://www.thredd.com",
  transfi: "https://www.transfi.com",
  unlimit: "https://www.unlimit.com",
  "visa-direct": "https://www.visa.com",
  webbank: "https://www.webbank.com",
  vibrant: "https://vibrantapp.com",
  oyster: "https://www.oysterhr.com",
  multiplier: "https://www.usemultiplier.com",
  gusto: "https://gusto.com",
  ontop: "https://www.getontop.com",
  rippling: "https://www.rippling.com",
  "stc-pay": "https://stcpay.com.sa",
  sadapay: "https://sadapay.pk",
  nayapay: "https://www.nayapay.com",
  polar: "https://polar.sh",
  mollie: "https://www.mollie.com",
  square: "https://squareup.com",
  hitpay: "https://www.hitpayapp.com",
  "mercado-pago": "https://www.mercadopago.com",
  paymongo: "https://www.paymongo.com",
  xendit: "https://www.xendit.co",
  "tap-payments": "https://www.tap.company",
  ziina: "https://ziina.com",
  innbucks: "https://innbucks.co.zw",
  "cbz-bank": "https://www.cbz.co.zw",
  "banco-agricola": "https://www.bancoagricola.com",
  "banco-cuscatlan": "https://www.bancocuscatlan.com",
  "banco-pichincha": "https://www.pichincha.com",
  produbanco: "https://www.produbanco.com.ec",
  kushki: "https://www.kushkipagos.com",
  "banco-general": "https://www.bgeneral.com",
  banistmo: "https://www.banistmo.com",
  banreservas: "https://www.banreservas.com",
  "banco-bhd": "https://bhd.com.do",
  "tigo-money": "https://www.tigo.com.bo",
  tilopay: "https://tilopay.com",
  "bank-audi": "https://www.bankaudi.com.lb",
  "bob-finance": "https://www.bob-finance.com",
  purpl: "https://purplme.com",
  "banca-intesa-rs": "https://www.bancaintesa.rs",
  "raiffeisen-rs": "https://www.raiffeisenbank.rs",
  "yettel-bank": "https://www.yettelbank.rs",
  "bna-algerie": "https://www.bna.dz",
  "raiffeisen-al": "https://www.raiffeisen.al",
  "credins-bank": "https://www.bankacredins.com",
  "easypay-al": "https://easypay.al",
  islandsbanki: "https://www.islandsbanki.is",
  teya: "https://www.teya.com",
  ecobank: "https://ecobank.com",
  "standard-bank": "https://www.standardbank.co.za",
  absa: "https://www.absa.co.za",
  "mtn-momo": "https://momo.mtn.com",
  cinetpay: "https://cinetpay.com",
  pesapal: "https://www.pesapal.com",
  "equity-bcdc": "https://equitygroupholdings.com/cd/",
  "tmb-drc": "https://www.tmb.cd",
  "mpesa-mz": "https://www.vm.co.mz",
  emola: "https://www.movitel.co.mz",
  "bci-mz": "https://www.bci.co.mz",
  djamo: "https://www.djamo.com",
  "bk-rwanda": "https://bk.rw",
  "crdb-bank": "https://crdbbank.co.tz",
  benefitpay: "https://www.benefit.bh",
  nbk: "https://www.nbk.com",
  kfh: "https://www.kfh.com",
  "bank-muscat": "https://www.bankmuscat.om",
  nbo: "https://www.nbo.om",
  myfatoorah: "https://www.myfatoorah.com",
  paytabs: "https://paytabs.com",
  hyperpay: "https://www.hyperpay.com",
  iyzico: "https://www.iyzico.com",
  paytr: "https://www.paytr.com",
  uala: "https://www.uala.com.ar",
  ripio: "https://www.ripio.com",
  "wechat-pay": "https://pay.wechat.com/en/index.shtml",
  "sbm-mauritius": "https://www.sbmgroup.mu",
  "sagicor-bank": "https://www.sagicor.com",
  wipay: "https://wipaycaribbean.com",
  esewa: "https://esewa.com.np",
  khalti: "https://khalti.com",
  "combank-lk": "https://www.combank.lk",
  "click-uz": "https://click.uz",
  "pasha-bank-az": "https://www.pashabank.az",
  "halyk-bank": "https://halykbank.kz",
  "acleda-bank": "https://www.acledabank.com.kh",
  "ueno-bank": "https://www.ueno.com.py",
};

/**
 * Where a provider's declared icon is too small to render crisply, its own
 * higher-resolution mark — each one referenced from that provider's homepage.
 */
export const PROVIDER_LOGO_OVERRIDES: Record<string, string> = {
  // skydo.com declares a 32px favicon; its homepage uses this 234px mark.
  skydo: "https://skydo-public-documents.s3.ap-south-1.amazonaws.com/SkydoLogo/SkydoLogoShort.png",
};

/** Hosts whose logo URLs Railor will proxy as-is (the market comparison feed's own logo CDN). */
export const REMOTE_LOGO_HOSTS = new Set(["dq8dwmysp7hk1.cloudfront.net", "wise.com"]);

interface IconCandidate {
  href: string;
  score: number;
}

/** Ranks the icons a homepage declares: vector first, then the largest raster. */
export function iconCandidates(html: string, pageUrl: string): IconCandidate[] {
  const out: IconCandidate[] = [];
  const head = html.slice(0, 200_000);
  for (const tag of head.match(/<link\b[^>]*>/gi) ?? []) {
    const attr = (name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(2).find((v) => v !== undefined);
    const rel = (attr("rel") ?? "").toLowerCase();
    const href = attr("href");
    if (!href || !/(^|\s)(icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/.test(rel) || rel.includes("mask-icon")) continue;
    let absolute: string;
    try {
      absolute = new URL(href.replace(/&amp;/g, "&"), pageUrl).toString();
    } catch {
      continue;
    }
    if (absolute.startsWith("data:")) continue;
    const type = (attr("type") ?? "").toLowerCase();
    const sizes = (attr("sizes") ?? "").toLowerCase();
    // Declared size, else one embedded in the file name (android_chrome_192x192.png).
    const size = Math.max(0, ...sizes.split(/\s+/).map((s) => Number(s.split("x")[0]) || 0)) || Number(absolute.match(/(\d{2,3})x\d{2,3}/)?.[1] ?? 0);
    const isSvg = type.includes("svg") || /\.svg(\?|$)/i.test(absolute);
    // Sites mislabel PNGs as image/x-icon (wise.com does), so the extension wins.
    const isIco = /\.ico(\?|$)/i.test(absolute) || (type === "image/x-icon" && !/\.(png|svg)(\?|$)/i.test(absolute));
    const score = isSvg ? 1_000 : isIco ? 16 : rel.includes("apple-touch-icon") ? Math.max(size, 180) : size || 32;
    out.push({ href: absolute, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Pixel width of a PNG or the largest image in an ICO; null when the format doesn't say. */
export function rasterWidth(body: Buffer): number | null {
  if (body.length > 24 && body.readUInt32BE(0) === 0x89504e47) return body.readUInt32BE(16);
  if (body.length > 6 && body.readUInt16LE(0) === 0 && body.readUInt16LE(2) === 1) {
    const count = Math.min(body.readUInt16LE(4), 32);
    let max = 0;
    for (let i = 0; i < count && 6 + i * 16 < body.length; i++) max = Math.max(max, body[6 + i * 16]! || 256);
    return max;
  }
  return null;
}

async function fetchImage(url: string, timeoutMs = 6_000): Promise<ResolvedLogo | null> {
  try {
    const { contentType, body, url: finalUrl } = await guardedGet(url, { maxBytes: 400_000, accept: "image/*", timeoutMs });
    const type = contentType || (/\.ico(\?|$)/i.test(finalUrl) ? "image/x-icon" : "");
    const sniffedSvg = body.subarray(0, 512).toString("utf8").includes("<svg");
    const resolvedType = IMAGE_TYPES.has(type) ? type : sniffedSvg ? "image/svg+xml" : /\.ico(\?|$)/i.test(finalUrl) ? "image/x-icon" : "";
    if (!resolvedType || body.length < 64) return null;
    return { contentType: resolvedType, body, sourceUrl: finalUrl };
  } catch (error) {
    if (error instanceof GuardedFetchError) return null;
    return null;
  }
}

/**
 * The best icon a site declares for itself, or null: an SVG as soon as one is
 * found, otherwise the largest raster (stopping early at 96px+). Bounded to
 * ~10 seconds in total however slow the site is.
 */
export async function resolveSiteLogo(siteUrl: string): Promise<ResolvedLogo | null> {
  const deadline = Date.now() + 10_000;
  let origin: string;
  try {
    const parsed = new URL(siteUrl.startsWith("http") ? siteUrl : `https://${siteUrl}`);
    parsed.protocol = "https:";
    origin = parsed.origin;
  } catch {
    return null;
  }
  const candidates: IconCandidate[] = [];
  try {
    const page = await guardedGet(`${origin}/`, { maxBytes: 2_000_000, accept: "text/html", timeoutMs: 5_000 });
    candidates.push(...iconCandidates(page.body.toString("utf8"), page.url));
  } catch {
    /* fall through to the conventional paths */
  }
  candidates.push({ href: `${origin}/apple-touch-icon.png`, score: 179 }, { href: `${origin}/favicon.svg`, score: 999 }, { href: `${origin}/favicon.ico`, score: 15 });
  const ordered = [...new Map(candidates.sort((a, b) => b.score - a.score).map((c) => [c.href, c])).values()].slice(0, 7);
  let fallback: { logo: ResolvedLogo; width: number } | null = null;
  for (const candidate of ordered) {
    const remaining = deadline - Date.now();
    if (remaining < 500) break;
    const logo = await fetchImage(candidate.href, Math.min(remaining, 5_000));
    if (!logo) continue;
    if (logo.contentType === "image/svg+xml") return logo;
    const width = rasterWidth(logo.body) ?? 64;
    if (width >= 96) return logo;
    if (!fallback || width > fallback.width) fallback = { logo, width };
  }
  return fallback?.logo ?? null;
}

/** A logo URL from an allowlisted feed host (see REMOTE_LOGO_HOSTS), fetched through the same guard. */
export async function resolveRemoteLogo(url: string): Promise<ResolvedLogo | null> {
  let host: string;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    host = parsed.hostname;
  } catch {
    return null;
  }
  if (!REMOTE_LOGO_HOSTS.has(host)) return null;
  return fetchImage(url);
}

/** A provider's logo: its first-party override when one exists, else the best icon its site declares. */
export async function resolveProviderLogo(slug: string, siteUrl: string | null): Promise<ResolvedLogo | null> {
  const override = PROVIDER_LOGO_OVERRIDES[slug];
  if (override) {
    const logo = await fetchImage(override);
    if (logo) return logo;
  }
  return siteUrl ? resolveSiteLogo(siteUrl) : null;
}
