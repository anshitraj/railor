/**
 * Pure geometry for the 3D payment-corridor globe. Kept free of three.js and the DOM so it can be
 * unit tested and shared between the engine and the React shell.
 *
 * Convention (matches three.js `SphereGeometry` UVs for an equirectangular texture):
 *   x = cos(lat)·cos(lng), y = sin(lat), z = -cos(lat)·sin(lng)
 * so lng = -180 is the left edge of the texture and lat = +90 the top.
 */
export type Vec3 = [x: number, y: number, z: number];
export interface LatLngLike { lat: number; lng: number }

const RAD = Math.PI / 180;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function latLngToVector({ lat, lng }: LatLngLike, radius = 1): Vec3 {
  const phi = lat * RAD;
  const lambda = lng * RAD;
  const ring = Math.cos(phi) * radius;
  return [ring * Math.cos(lambda), Math.sin(phi) * radius, -ring * Math.sin(lambda)];
}

export function vectorToLatLng([x, y, z]: Vec3): LatLngLike {
  const length = Math.hypot(x, y, z) || 1;
  return { lat: Math.asin(clamp(y / length, -1, 1)) / RAD, lng: Math.atan2(-z, x) / RAD };
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (a: Vec3): Vec3 => {
  const length = Math.hypot(a[0], a[1], a[2]);
  return length < 1e-9 ? [1, 0, 0] : [a[0] / length, a[1] / length, a[2] / length];
};

/** Great-circle angle (radians) between two lat/lng points. */
export function angleBetween(from: LatLngLike, to: LatLngLike): number {
  return Math.acos(clamp(dot(latLngToVector(from), latLngToVector(to)), -1, 1));
}

/** How far above the surface the middle of a corridor arc floats, as a fraction of the globe radius. */
export function arcHeight(angle: number): number {
  return Math.min(0.46, 0.05 + angle * 0.165);
}

/** Lifted great-circle arc from `from` to `to`, sampled `segments + 1` times. */
export function arcPoints(from: LatLngLike, to: LatLngLike, segments: number): Vec3[] {
  const a = latLngToVector(from);
  const b = latLngToVector(to);
  const angle = Math.acos(clamp(dot(a, b), -1, 1));
  const height = arcHeight(angle);
  // For near-antipodal pairs the slerp is undefined: swing through a pole-ward axis instead.
  const axis: Vec3 = Math.sin(angle) < 1e-5 ? normalize(cross(a, [0, 1, 0])) : [0, 0, 0];
  const points: Vec3[] = [];
  for (let index = 0; index <= segments; index += 1) {
    const t = index / segments;
    let direction: Vec3;
    if (Math.sin(angle) < 1e-5) {
      // Rotate a around `axis` by angle * t (Rodrigues).
      const theta = angle * t;
      const k = cross(axis, a);
      const d = dot(axis, a);
      direction = [
        a[0] * Math.cos(theta) + k[0] * Math.sin(theta) + axis[0] * d * (1 - Math.cos(theta)),
        a[1] * Math.cos(theta) + k[1] * Math.sin(theta) + axis[1] * d * (1 - Math.cos(theta)),
        a[2] * Math.cos(theta) + k[2] * Math.sin(theta) + axis[2] * d * (1 - Math.cos(theta)),
      ];
    } else {
      const sine = Math.sin(angle);
      const wa = Math.sin((1 - t) * angle) / sine;
      const wb = Math.sin(t * angle) / sine;
      direction = [wa * a[0] + wb * b[0], wa * a[1] + wb * b[1], wa * a[2] + wb * b[2]];
    }
    const lift = 1.004 + height * Math.sin(Math.PI * t);
    const unit = normalize(direction);
    points.push([unit[0] * lift, unit[1] * lift, unit[2] * lift]);
  }
  return points;
}

export const GLOBE_MIN_DISTANCE = 1.32;
export const GLOBE_MAX_DISTANCE = 5.0;
export const GLOBE_HOME: { target: LatLngLike; distance: number } = { target: { lat: 21, lng: 28 }, distance: 3.95 };

export interface GlobeView { target: LatLngLike; distance: number }

/** Where to point the camera so both ends of a corridor sit comfortably on the visible hemisphere. */
export function viewForRoute(from: LatLngLike, to: LatLngLike): GlobeView {
  const a = latLngToVector(from);
  const b = latLngToVector(to);
  const angle = Math.acos(clamp(dot(a, b), -1, 1));
  const mid: Vec3 = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  // Lift the focus a touch so the arc's apex isn't pushed to the top edge by perspective.
  const target = angle > Math.PI - 1e-3 ? from : vectorToLatLng(mid);
  return {
    target: { lat: clamp(target.lat - Math.min(6, angle * 4), -75, 75), lng: target.lng },
    distance: clamp(1.45 + angle * 1.38, 1.75, 4),
  };
}

export function viewForCountry(centroid: LatLngLike): GlobeView {
  return { target: { lat: clamp(centroid.lat, -70, 70), lng: centroid.lng }, distance: 2.0 };
}

/** Camera position for a view, on the sphere of radius `distance`. */
export function cameraPositionFor(view: GlobeView): Vec3 {
  return latLngToVector(view.target, view.distance);
}

/** Country ids in the picking texture are 1..254, stored in R with a checksum in G so AA-blended edge pixels never decode. */
const CHECK_MULTIPLIER = 67;
export function encodeCountryId(id: number): [r: number, g: number] {
  return [id, (id * CHECK_MULTIPLIER) % 256];
}
export function decodeCountryId(r: number, g: number): number {
  return r > 0 && (r * CHECK_MULTIPLIER) % 256 === g ? r : 0;
}

/** ISO 3166-1 numeric (world-atlas) -> alpha-2. */
export const ISO_NUMERIC_TO_ALPHA2: Readonly<Record<string, string>> = {
  "004": "AF", "008": "AL", "010": "AQ", "012": "DZ", "016": "AS", "020": "AD", "024": "AO", "028": "AG", "031": "AZ", "032": "AR",
  "036": "AU", "040": "AT", "044": "BS", "048": "BH", "050": "BD", "051": "AM", "052": "BB", "056": "BE", "060": "BM", "064": "BT",
  "068": "BO", "070": "BA", "072": "BW", "074": "BV", "076": "BR", "084": "BZ", "086": "IO", "090": "SB", "092": "VG", "096": "BN",
  "100": "BG", "104": "MM", "108": "BI", "112": "BY", "116": "KH", "120": "CM", "124": "CA", "132": "CV", "136": "KY", "140": "CF",
  "144": "LK", "148": "TD", "152": "CL", "156": "CN", "158": "TW", "162": "CX", "166": "CC", "170": "CO", "174": "KM", "175": "YT",
  "178": "CG", "180": "CD", "184": "CK", "188": "CR", "191": "HR", "192": "CU", "196": "CY", "203": "CZ", "204": "BJ", "208": "DK",
  "212": "DM", "214": "DO", "218": "EC", "222": "SV", "226": "GQ", "231": "ET", "232": "ER", "233": "EE", "234": "FO", "238": "FK",
  "239": "GS", "242": "FJ", "246": "FI", "248": "AX", "250": "FR", "254": "GF", "258": "PF", "260": "TF", "262": "DJ", "266": "GA",
  "268": "GE", "270": "GM", "275": "PS", "276": "DE", "288": "GH", "292": "GI", "296": "KI", "300": "GR", "304": "GL", "308": "GD",
  "312": "GP", "316": "GU", "320": "GT", "324": "GN", "328": "GY", "332": "HT", "334": "HM", "336": "VA", "340": "HN", "344": "HK",
  "348": "HU", "352": "IS", "356": "IN", "360": "ID", "364": "IR", "368": "IQ", "372": "IE", "376": "IL", "380": "IT", "384": "CI",
  "388": "JM", "392": "JP", "398": "KZ", "400": "JO", "404": "KE", "408": "KP", "410": "KR", "414": "KW", "417": "KG", "418": "LA",
  "422": "LB", "426": "LS", "428": "LV", "430": "LR", "434": "LY", "438": "LI", "440": "LT", "442": "LU", "446": "MO", "450": "MG",
  "454": "MW", "458": "MY", "462": "MV", "466": "ML", "470": "MT", "474": "MQ", "478": "MR", "480": "MU", "484": "MX", "492": "MC",
  "496": "MN", "498": "MD", "499": "ME", "500": "MS", "504": "MA", "508": "MZ", "512": "OM", "516": "NA", "520": "NR", "524": "NP",
  "528": "NL", "531": "CW", "533": "AW", "534": "SX", "540": "NC", "548": "VU", "554": "NZ", "558": "NI", "562": "NE", "566": "NG",
  "570": "NU", "574": "NF", "578": "NO", "580": "MP", "581": "UM", "583": "FM", "584": "MH", "585": "PW", "586": "PK", "591": "PA",
  "598": "PG", "600": "PY", "604": "PE", "608": "PH", "612": "PN", "616": "PL", "620": "PT", "624": "GW", "626": "TL", "630": "PR",
  "634": "QA", "638": "RE", "642": "RO", "643": "RU", "646": "RW", "652": "BL", "654": "SH", "659": "KN", "660": "AI", "662": "LC",
  "663": "MF", "666": "PM", "670": "VC", "674": "SM", "678": "ST", "682": "SA", "686": "SN", "688": "RS", "690": "SC", "694": "SL",
  "702": "SG", "703": "SK", "704": "VN", "705": "SI", "706": "SO", "710": "ZA", "716": "ZW", "724": "ES", "728": "SS", "729": "SD",
  "732": "EH", "740": "SR", "744": "SJ", "748": "SZ", "752": "SE", "756": "CH", "760": "SY", "762": "TJ", "764": "TH", "768": "TG",
  "772": "TK", "776": "TO", "780": "TT", "784": "AE", "788": "TN", "792": "TR", "795": "TM", "796": "TC", "798": "TV", "800": "UG",
  "804": "UA", "807": "MK", "818": "EG", "826": "GB", "831": "GG", "832": "JE", "833": "IM", "834": "TZ", "840": "US", "850": "VI",
  "854": "BF", "858": "UY", "860": "UZ", "862": "VE", "876": "WF", "882": "WS", "887": "YE", "894": "ZM",
};
