// Kameranapló – adatforrás (a camera-log.js-ből kiemelve). A Frigate eseményei időszakonként (lekérés lapozva,
// frissítés csak az előző lekérés óta, legfeljebb 3 megtartott időszak), a veszélyt jelző hangok, a megnézettség (a Frigate review-eleme – minden
// eszközön közös – és a helyi tároló), a jelvény darabszáma, a klip aláírt címe. Nincs benne DOM: a nyitott naplóablak időszakát a host adja
// (openRange). A tiszta részek: common/domain/camera-log.js (logFetchFrom, logMerge, logKeepRanges, logIndexReviews, logBadgeEvents).
// Nyilvános: config, events, error, fetch, refreshBadges, unseenAlarms, isSeen, markSeen, unseenCount, clipUrl.
import { logRange, CAMS, logGroups, LOG_ALARM_SOUNDS, logFetchFrom, logMerge, logKeepRanges, logIndexReviews, logBadgeEvents } from "../common/data.js";
import { hasWebSocket, callWS, signPath } from "../common/ha-compat.js";

const PAGE = 1000, MAX_PAGES = 20; // események kérésenként; a lapozás felső korlátja
const SEEN_KEY = "haz-render-card:logseen"; // a helyben megnézettek (a másik szint kártyája / ablaka is olvassa)
const frigateCameras = () => [...new Set(Object.values(CAMS).flat().map((c) => c.frigate).filter(Boolean))];

/** @typedef {import("../common/domain/camera-log.js").LogEvent} LogEvent */
/** @typedef {import("../common/domain/camera-log.js").LogReviewItem} LogReviewItem */
/** a Frigate-integráció egy eseménye (frigate/events/get) – a használt mezők
 * @typedef {{ id: string, camera: string, label: string, sub_label?: unknown, data?: { recognized_license_plate?: string }, zones?: string[],
 *   start_time: number, end_time?: number | null }} FrigateEvent */
/**
 * @typedef {{ hass: () => any, config: () => any, update: () => void, callService: (domain: string, service: string, data: object) => Promise<boolean>,
 *   openRange: () => string | null | undefined }} CameraLogDataHost
 */
/** a napló beállítása (house-view config cam_log) @typedef {{ instance: string, range: string, street: boolean }} CameraLogConfig */

export class CameraLogData {
  /** @param {CameraLogDataHost} host */
  constructor(host) {
    this._host = host;
    // letöltött események időszakonként, lekérés ideje, folyamatban; covered: meddig van meg; recent: a legutóbb kértek; rev: review-index
    this._L = /** @type {{ data: Record<string, LogEvent[]>, at: Record<string, number>, busy: Record<string, boolean>, covered?: Record<string, number>,
      recent?: string[], rev?: import("../common/domain/camera-log.js").LogReviewIndex, alarms?: LogEvent[], alarmBusy?: boolean, err?: string | null,
      seen?: Set<string>, seenRaw?: string }} */ ({ data: {}, at: {}, busy: {} });
  }

  /** @returns {CameraLogConfig | null} */
  config() {
    const c = this._host.config().cam_log;
    return c === false ? null : { instance: "frigate", range: "night", street: false, ...(c || {}) };
  }
  /** az időszak letöltött eseményei (amíg nem jött meg: undefined) @param {string} k */
  events(k) { return this._L.data[k]; }
  /** a legutóbbi lekérés hibája */
  get error() { return this._L.err || null; }

  // a jelvények frissítése: az éjszakai időszak és a veszélyt jelző hangok legfeljebb 5 percenként (a render-state hívja)
  refreshBadges() { if (this.config() && Date.now() - (this._L.at.night || 0) > 300000) { this.fetch("night", true); this._fetchAlarms(); } }

  // események lekérése hiánytalanul: a Frigate a legújabbakat adja előre, legfeljebb PAGE darabot – ha ennyi jött, a régebbiek külön kérésben
  // (egy forgalmas napon 600, egy héten 4000 esemény van). Csak a naplóhoz kellő mezők maradnak (az útvonalak a válasz háromnegyedét adják)
  /** @param {number} from @param {number} to @param {object} [query] @returns {Promise<Map<string, LogEvent>>} */
  async _loadEvents(from, to, query = {}) {
    const cfg = this.config(), hass = this._host.hass(), all = new Map();
    for (let before = Math.ceil(to), i = 0; i < MAX_PAGES; i++) {
      let r = /** @type {FrigateEvent[] | string | null | undefined} */ (await callWS(hass, { type: "frigate/events/get", instance_id: cfg?.instance, cameras: frigateCameras(), ...query, after: Math.floor(from), before, limit: PAGE }));
      if (typeof r === "string") r = /** @type {FrigateEvent[]} */ (JSON.parse(r)); // az integráció nyers JSON-szöveget ad vissza
      const n0 = all.size;
      for (const e of r || []) all.set(e.id, { id: e.id, camera: e.camera, label: e.label, sub_label: e.sub_label, plate: e.data?.recognized_license_plate, zones: e.zones, start_time: e.start_time, end_time: e.end_time });
      if (!r || r.length < PAGE || all.size === n0) break;
      before = Math.ceil(Math.min(...r.map((e) => e.start_time)));
    }
    return all;
  }

  // az elmúlt 24 óra veszélyt jelző hangjai (a jelvényhez, napszaktól függetlenül)
  async _fetchAlarms() {
    const L = this._L;
    if (L.alarmBusy) return;
    L.alarmBusy = true;
    try {
      const now = Date.now() / 1000;
      const ev = await this._loadEvents(now - 86400, now, { labels: LOG_ALARM_SOUNDS });
      L.alarms = [...ev.values()].filter((e) => LOG_ALARM_SOUNDS.includes(e.label)).sort((x, y) => x.start_time - y.start_time);
      this._host.update();
    } catch (e) { /* a napló maga jelzi a lekérés hibáját */ }
    L.alarmBusy = false;
  }

  // a kamera meg nem nézett, 24 óránál frissebb veszélyt jelző hangjai
  /** @param {{ frigate?: string }} c @returns {LogEvent[]} */
  unseenAlarms(c) {
    const from = Date.now() / 1000 - 86400 + 60;
    return (this._L.alarms || []).filter((e) => e.camera === c.frigate && e.start_time > from && !this.isSeen(e.id));
  }

  // a három kamera eseményei egyszerre, időablakonként; legfeljebb percenként (force: a jelvények 5 percenként)
  /** @param {string} k @param {boolean} [force] */
  async fetch(k, force) {
    const L = this._L, cfg = this.config(), hass = this._host.hass();
    if (!cfg || !hasWebSocket(hass) || L.busy[k] || (!force && Date.now() - (L.at[k] || 0) < 60000)) return;
    L.busy[k] = true;
    L.at[k] = Date.now();
    const [a, b] = logRange(k);
    try {
      const cams = frigateCameras();
      const old = L.covered?.[k] && L.data[k] ? L.data[k] : null;
      const from = logFetchFrom(old, L.covered?.[k] || 0, a, b);
      const got = await this._loadEvents(from, b);
      const evs = logMerge(old, got, a);
      // a Frigate review-elemei: melyik esemény melyik elemhez tartozik, és meg van-e nézve (a Frigate-ben tárolva, minden eszközön közös).
      // Frigate 0.18-ban a válasz has_been_reviewed mezője mindig hamis, a „reviewed” szűrő viszont pontos, ezért két lekérés kell.
      /** @param {boolean} reviewed @returns {Promise<LogReviewItem[]>} */
      const rget = (reviewed) => callWS(hass, { type: "frigate/reviews/get", instance_id: cfg.instance, cameras: cams, reviewed,
        after: Math.floor(reviewed ? a : from) - 600, before: Math.ceil(b), limit: 20000 }).then((x) => (typeof x === "string" ? JSON.parse(x) : x) || []).catch(() => []);
      const [rs, rn] = await Promise.all([rget(true), rget(false)]);
      logIndexReviews((L.rev ||= {}), rn, rs);
      L.data[k] = evs;
      (L.covered ||= {})[k] = b;
      // legfeljebb 3 időszak marad meg; a review-térkép a megtartott eseményekre szűkül (logKeepRanges)
      L.recent = [k, ...(L.recent || []).filter((x) => x !== k)];
      const keep = logKeepRanges(L.recent, this._host.openRange(), L.data);
      L.recent = L.recent.filter((x) => keep.has(x));
      for (const x of Object.keys(L.data)) if (!keep.has(x)) { delete L.data[x]; delete L.at[x]; delete L.covered[x]; }
      const ids = new Set([...[...keep].flatMap((x) => L.data[x]), ...(L.alarms || [])].map((e) => e.id));
      for (const id of Object.keys(L.rev)) if (!ids.has(id)) delete L.rev[id];
      L.err = null;
    } catch (e) {
      L.err = e?.message || String(e);
      L.data[k] ||= [];
    }
    L.busy[k] = false;
    this._host.update();
  }

  /** @param {string} id */
  isSeen(id) {
    const L = this._L;
    return !!(L.rev?.[id]?.seen || L.seen?.has(id));
  }

  // megnézettnek jelöli az eseményeket: a Frigate review-elemét (minden eszközön közös), ha nincs ilyen, csak helyben
  /** @param {string[]} ids */
  markSeen(ids) {
    const L = this._L, cfg = this.config(), hass = this._host.hass();
    if (!L.seen) { try { L.seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]")); } catch (e) { L.seen = new Set(); } } // sérült vagy tiltott tárhely: üresen indul
    const rids = new Set();
    for (const id of ids) {
      L.seen.add(id);
      const r = L.rev?.[id];
      if (r && !r.seen) { rids.add(r.rid); r.seen = true; }
    }
    try { localStorage.setItem(SEEN_KEY, L.seenRaw = JSON.stringify([...L.seen].slice(-400))); } catch (e) { /* nem baj */ }
    if (rids.size && cfg) callWS(hass, { type: "frigate/reviews/viewed", instance_id: cfg.instance, ids: [...rids], viewed: true }).catch(() => {});
    // ha egy nem fogadott csengetés felvételét megnézték (bármelyik eszközön, pl. a telefonos push-ról), és így
    // a lista minden eleme megnézett, a tablet értesítési központjából is eltűnik – a nyugtázó gomb (templates/ertesitesek.yaml) üríti a listát.
    // Beállítás (house-view config, nem kötelező): missed_ring: { sensor, ack }
    const mr = this._host.config()?.missed_ring || { sensor: "sensor.missed_rings", ack: "input_button.missed_rings_ack" };
    const ml = hass?.states[mr.sensor]?.attributes.lista;
    if (Array.isArray(ml) && ml.length && ml.some((x) => ids.includes(x?.id)) && ml.every((x) => this.isSeen(x?.id)))
      this._host.callService("input_button", "press", { entity_id: mr.ack }); // a közös, hibakezelő hívással
    this._host.update();
  }

  // éjszakai, még meg nem nézett sorok száma a kamerán (az utcai nélkül; mint a listában: az együtt történt események egy sor,
  // logGroups; az ugatás és a saját autó nem számít), és az elmúlt 24 óra veszélyt jelző hangjai; person: volt-e köztük személy, alarm: ilyen hang
  /** @param {{ frigate?: string }} c @returns {{ n: number, person: boolean, alarm: boolean }} */
  unseenCount(c) {
    const L = this._L;
    if (Object.keys(L.at).length || L.seen) { // a másik szint kártyája is jelölhet megnézettnek: ha a tárolt lista változott, átvesszük (az első lekérés / jelölés után)
      let raw = "[]"; try { raw = localStorage.getItem(SEEN_KEY) || "[]"; } catch (e) { /* nem baj */ }
      if (!L.seen || L.seenRaw !== raw) { L.seen ||= new Set(); try { for (const id of JSON.parse(raw)) L.seen.add(id); } catch (e) { /* nem baj */ } L.seenRaw = raw; }
    }
    const evs = logBadgeEvents(L.data.night || [], c.frigate || "");
    const alarms = logGroups(this.unseenAlarms(c)).length;
    const nw = logGroups(evs).filter((g) => !g.ids.every((id) => this.isSeen(id)));
    return { n: nw.length + alarms, person: nw.some((g) => g.label === "person"), alarm: alarms > 0 };
  }

  // a felvétel aláírt címe. iPhone / iPad (Safari, HA app): a Frigate clip.mp4-e nem kezeli a Range kérést (darabolt válasz, hossz
  // nélkül), ezt az iOS lejátszója nem játssza le – ahol a böngésző natívan tud HLS-t (hls), a Frigate HLS-lejátszási listája (ugyanazon az útvonalon)
  /** @param {string} id @param {boolean} hls @returns {Promise<string>} */
  clipUrl(id, hls) {
    return signPath(this._host.hass(), `/api/frigate/${this.config()?.instance}/notifications/${id}/${hls ? "master.m3u8" : "clip.mp4"}`, 3600);
  }
}
