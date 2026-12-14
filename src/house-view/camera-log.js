// Kameranapló (house-3d-view): a Frigate eseményei időablakonként, a megnézettség (Frigate review), a napló ablaka (idővonal a kép helyén, eseménylista, klip) és a kamerapötty jelvénye. Önálló
// rész: a saját állapotát (letöltött napló, megnézettség, kívülről kért esemény) csak ő látja; a házképpel a host felületen át beszél (house-view.js _camLog: a közös alap és a felugró ablakok
// kezelője – kits.js). Nyilvános: config, fetch, refreshBadges, isSeen, markSeen, unseenCount, render, setPending.
import { logRange, CAMS, logStreet, logGroups, LOG_RATIO, ymd, logShift, nightEnd, logKey, logPlaces, logName, hhmm, LOG_PRESETS, LOG_LABELS, logLabel, LOG_DUR, LOG_QUIET, LOG_RARE, LOG_ALARM_SOUNDS, logKind, logCarInfo, mmdd, logDay } from "../common/data.js";
import { callWS } from "../common/ha-compat.js";

const PAGE = 1000, MAX_PAGES = 20; // események kérésenként; a lapozás felső korlátja
const OVERLAP = 900, OPEN_MAX = 6 * 3600; // mp: ennyivel korábbról indul a frissítő lekérés; ennél régebben kezdett, nyitva maradt eseményt nem frissít
const ROWS = 300; // a lista ennyi sort mutat, a „Régebbiek” gomb ennyivel többet
const frigateCameras = () => [...new Set(Object.values(CAMS).flat().map((c) => c.frigate).filter(Boolean))];

/** @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit }} CameraLogHost */
export class CameraLog {
  /** @param {CameraLogHost} host */
  constructor(host) {
    this._host = host;
    this._L = { data: {}, at: {}, busy: {} }; // letöltött események időszakonként, lekérés ideje, folyamatban
    this._pending = null; // kívülről kért esemény (dashboard/camera-link.js): { id, range, at }
  }

  config() {
    const c = this._host.config().cam_log;
    return c === false ? null : { instance: "frigate", range: "ejjel", street: false, ...(c || {}) };
  }

  // a kívülről kért esemény (a napló ablaka kiválasztja, ha megjött a lista; 15 mp után elejti)
  setPending(p) { this._pending = p || null; }

  // a jelvények frissítése: az éjszakai időszak és a veszélyt jelző hangok legfeljebb 5 percenként (a render-state hívja)
  refreshBadges() { if (this.config() && Date.now() - (this._L.at.ejjel || 0) > 300000) { this.fetch("ejjel", true); this._fetchAlarms(); } }

  // események lekérése hiánytalanul: a Frigate a legújabbakat adja előre, legfeljebb PAGE darabot – ha ennyi jött, a régebbiek külön kérésben
  // (egy forgalmas napon 600, egy héten 4000 esemény van). Csak a naplóhoz kellő mezők maradnak (az útvonalak a válasz háromnegyedét adják)
  async _loadEvents(from, to, query = {}) {
    const cfg = this.config(), hass = this._host.hass(), all = new Map();
    for (let before = Math.ceil(to), i = 0; i < MAX_PAGES; i++) {
      let r = await callWS(hass, { type: "frigate/events/get", instance_id: cfg.instance, cameras: frigateCameras(), ...query, after: Math.floor(from), before, limit: PAGE });
      if (typeof r === "string") r = JSON.parse(r); // az integráció nyers JSON-szöveget ad vissza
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
  _unseenAlarms(c) {
    const from = Date.now() / 1000 - 86400 + 60;
    return (this._L.alarms || []).filter((e) => e.camera === c.frigate && e.start_time > from && !this.isSeen(e.id));
  }

  // a három kamera eseményei egyszerre, időablakonként; legfeljebb percenként (force: a jelvények 5 percenként)
  async fetch(k, force) {
    const L = this._L, cfg = this.config(), hass = this._host.hass();
    if (!cfg || !hass?.callWS || L.busy[k] || (!force && Date.now() - (L.at[k] || 0) < 60000)) return;
    L.busy[k] = true;
    L.at[k] = Date.now();
    const [a, b] = logRange(k);
    try {
      const cams = frigateCameras();
      // első alkalommal a teljes időszak; utána csak az előző lekérés óta jöttek, a ráhagyással és a még tartó eseményekkel együtt (a végük, a
      // rendszámuk utólag kerül beléjük) – a nyitott napló percenként frissül, egy hét teljes anyaga pedig több megabájt
      const old = L.covered?.[k] && L.data[k] ? L.data[k] : null;
      const openStarts = (old || []).filter((e) => e.end_time == null && e.start_time > b - OPEN_MAX).map((e) => e.start_time);
      const from = old ? Math.max(a, Math.min(L.covered[k] - OVERLAP, ...openStarts)) : a;
      const got = await this._loadEvents(from, b);
      const evs = [...(old || []).filter((e) => e.start_time >= a && !got.has(e.id)), ...got.values()].sort((x, y) => x.start_time - y.start_time);
      // a Frigate review-elemei: melyik esemény melyik elemhez tartozik, és meg van-e nézve (a Frigate-ben tárolva, minden eszközön közös).
      // Frigate 0.18-ban a válasz has_been_reviewed mezője mindig hamis, a „reviewed” szűrő viszont pontos, ezért két lekérés kell.
      const rget = (reviewed) => callWS(hass, { type: "frigate/reviews/get", instance_id: cfg.instance, cameras: cams, reviewed,
        after: Math.floor(reviewed ? a : from) - 600, before: Math.ceil(b), limit: 20000 }).then((x) => (typeof x === "string" ? JSON.parse(x) : x) || []).catch(() => []);
      const [rs, rn] = await Promise.all([rget(true), rget(false)]);
      L.rev ||= {};
      for (const [list, seen] of [[rn, false], [rs, true]]) for (const it of list) for (const id of it.data?.detections || []) L.rev[id] = { rid: it.id, seen };
      L.data[k] = evs;
      (L.covered ||= {})[k] = b;
      // legfeljebb 3 időszak marad meg (az éjszakai a jelvényekhez); a review-térkép a megtartott eseményekre szűkül. A megtartás a legutóbb kértek
      // sorrendjében történik (L.recent), és a nyitott naplóablak időszaka sosem esik ki. Különben az 5 perces jelvényfrissítés („ejjel”) az
      // Object.keys sorrendje miatt a nyitott „12 / 24 óra”, „7 nap” nézet adatát is eldobhatná, és az ablak „Betöltés…”-re váltana.
      L.recent = [k, ...(L.recent || []).filter((x) => x !== k)];
      const open = /** @type {any} */ (this._host.popups.layer()?.querySelector(".pop.lgp:not(.out)"))?._range;
      const keep = new Set([...new Set(["ejjel", open, ...L.recent])].filter((x) => x && x in L.data).slice(0, 3));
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

  isSeen(id) {
    const L = this._L;
    return !!(L.rev?.[id]?.seen || L.seen?.has(id));
  }

  // megnézettnek jelöli az eseményeket: a Frigate review-elemét (minden eszközön közös), ha nincs ilyen, csak helyben
  markSeen(ids) {
    const L = this._L, cfg = this.config(), hass = this._host.hass();
    if (!L.seen) { try { L.seen = new Set(JSON.parse(localStorage.getItem("haz-render-card:logseen") || "[]")); } catch (e) { L.seen = new Set(); } } // sérült vagy tiltott tárhely: üresen indul
    const rids = new Set();
    for (const id of ids) {
      L.seen.add(id);
      const r = L.rev?.[id];
      if (r && !r.seen) { rids.add(r.rid); r.seen = true; }
    }
    try { localStorage.setItem("haz-render-card:logseen", L.seenRaw = JSON.stringify([...L.seen].slice(-400))); } catch (e) { /* nem baj */ }
    if (rids.size && cfg) callWS(hass, { type: "frigate/reviews/viewed", instance_id: cfg.instance, ids: [...rids], viewed: true }).catch(() => {});
    // ha egy nem fogadott csengetés felvételét megnézték (bármelyik eszközön, pl. a telefonos push-ról), és így a lista minden eleme megnézett, a
    // tablet értesítési központjából is eltűnik: a nyugtázó gomb (templates/ertesitesek.yaml) üríti a listát. Beállítás (house-view config, nem
    // kötelező): missed_ring: { sensor, ack }
    const mr = this._host.config()?.missed_ring || { sensor: "sensor.missed_rings", ack: "input_button.missed_rings_ack" };
    const ml = hass?.states[mr.sensor]?.attributes.lista;
    if (Array.isArray(ml) && ml.length && ml.some((x) => ids.includes(x?.id)) && ml.every((x) => this.isSeen(x?.id)))
      this._host.callService("input_button", "press", { entity_id: mr.ack }); // a közös, hibakezelő hívással
    this._host.update();
  }

  // éjszakai, még meg nem nézett sorok száma a kamerán (az utcai nélkül; mint a listában: az együtt történt események egy sor,
  // logGroups; az ugatás és a saját autó nem számít), és az elmúlt 24 óra veszélyt jelző hangjai; person: volt-e köztük személy, alarm: ilyen hang
  unseenCount(c) {
    const L = this._L;
    if (Object.keys(L.at).length || L.seen) { // a másik szint kártyája is jelölhet megnézettnek: ha a tárolt lista változott, átvesszük (az első lekérés / jelölés után)
      let raw = "[]"; try { raw = localStorage.getItem("haz-render-card:logseen") || "[]"; } catch (e) { /* nem baj */ }
      if (!L.seen || L.seenRaw !== raw) { L.seen ||= new Set(); try { for (const id of JSON.parse(raw)) L.seen.add(id); } catch (e) { /* nem baj */ } L.seenRaw = raw; }
    }
    const evs = (L.data.ejjel || []).filter((e) => e.camera === c.frigate && !logStreet(e) && !LOG_QUIET.has(e.label) && logKind(e) !== "own_car" && !LOG_ALARM_SOUNDS.includes(e.label));
    const alarms = logGroups(this._unseenAlarms(c)).length;
    const nw = logGroups(evs).filter((g) => !g.ids.every((id) => this.isSeen(id)));
    return { n: nw.length + alarms, person: nw.some((g) => g.label === "person"), alarm: alarms > 0 };
  }

  async _loadClip(p, id) {
    const cfg = this.config();
    p._clip = { id, url: null };
    try {
      // iPhone / iPad (Safari, HA app): a Frigate clip.mp4-e nem kezeli a Range kérést (darabolt válasz, hossz nélkül), ezt az iOS lejátszója
      // nem játssza le. Ahol a böngésző natívan tud HLS-t, ott a Frigate HLS-lejátszási listáját használjuk (ugyanazon a notifications
      // útvonalon).
      const hls = !!document.createElement("video").canPlayType("application/vnd.apple.mpegurl");
      const r = await callWS(this._host.hass(), { type: "auth/sign_path", path: `/api/frigate/${cfg.instance}/notifications/${id}/${hls ? "master.m3u8" : "clip.mp4"}`, expires: 3600 });
      if (p._clip?.id === id) p._clip.url = r.path;
    } catch (e) {
      if (p._clip?.id === id) p._clip.err = true;
    }
    this._host.update();
  }

  // napló ablak: időablak, idővonal, eseménylista; eseményre koppintva a klip
  render(c) {
    const H = this._host, P = H.popups, key = `log:${c.id}`, cfg = this.config(), layer = P.layer(), hass = H.hass();
    let p = /** @type {any} */ (layer.querySelector(".pop:not(.out)"));
    if (!cfg || !c.frigate) { P.setOpen(null); P.close(p); return; }
    // kívülről (camera-link.js) a már nyitott naplóban is az esemény időszakára vált, különben a kért esemény nem kerülne
    // elő, és 15 mp múlva elveszne
    const pl = this._pending;
    if (p?.dataset.r === key && pl?.range && pl.range !== p._range) { p._range = pl.range; p._selected = null; p._clip = null; this.fetch(p._range); }
    if (!p || p.dataset.r !== key) {
      // meg nem nézett veszélyt jelző hang: a napló ezzel a felvétellel nyílik, különben az alap (éjszakai) időszakban nem látszana
      const al = this._pending ? null : this._unseenAlarms(c).at(-1);
      if (al) this._pending = { id: al.id, range: logKey(`d:${ymd(new Date(al.start_time * 1000))}`), at: Date.now() }; // a napja: onnan naponta lapozható
      const mf = P.morphOut(p, `cam:${c.id}`, 1); // a kamera ablakából: lapozás jobbra
      p = /** @type {any} */ (document.createElement("div"));
      p._morph = mf;
      p.className = "pop rp lgp";
      p.dataset.r = key;
      p.style.width = "min(560px, calc(100% - 12px))";
      p._range = this._pending?.range || cfg.range; // kívülről nyitva (dashboard/camera-link.js) az esemény időszaka
      // szűrő: t = látható típusok (üres = mind), x = elrejtett helyek, nw = csak új, dur = legalább ennyi mp; az eszközön megmarad
      const fdef = () => ({ t: new Set(), x: new Set(cfg.street ? [] : ["Utca"]), nw: false, dur: 0 });
      try {
        const sv = JSON.parse(localStorage.getItem("haz-render-card:logflt") || "null");
        p._filter = sv ? { t: new Set(sv.t), x: new Set(sv.x), nw: !!sv.nw, dur: +sv.dur || 0 } : fdef();
      } catch (e) { p._filter = fdef(); }
      p._defaultFilter = fdef;
      p._panel = null; // a nyitott panel: "d" = időszak, "f" = szűrő
      p._selected = null;
      const R = LOG_RATIO[c.frigate] || 16 / 9;
      const bg = (hass.states[c.camera] || hass.states[c.hq])?.attributes.entity_picture;
      p.innerHTML = `<div class="hd">${P.headerHtml({ icon: "mdi:timeline-clock-outline", name: `${c.name} – napló` })}</div>` +
        `<div class="lgcols"><div class="lgl"><section class="rs" data-k="flt" style="--i:0"></section>` +
        `<section class="rs lgpic" style="--i:1;aspect-ratio:${R.toFixed(4)}">` +
        (bg ? `<img class="lgbg" src="${bg}" alt="">` : "") + `<div class="lgsvg" data-k="svg"></div><div class="lgclip" data-k="clip"></div></section>` +
        `</div><div class="lgr"><section class="rs" data-k="ls" style="--i:2"></section></div></div>`;
      // vissza az élőképhez (ugyanabban a keretben)
      p.querySelector(".hd .x").insertAdjacentHTML("beforebegin", `<button class="lgcb" data-lcam title="Vissza az élőképhez"><ha-icon icon="mdi:cctv"></ha-icon><span>Élőkép</span></button>`);
      // széles helyen két oszlop: balra a kép / klip akkora, amekkora a kártya magasságába kifér, jobbra a lista (magában görget);
      // keskenyen egymás alatt, a kép nem zsugorodik (a lista görget)
      const OW = P.freeWidth(), OH = layer.clientHeight; // PC-n csak az infó-oszlop előtti sáv (camera-popup.js)
      // a lista legalább 320 px széles. Kisebb minimummal a tableten és PC-n is a kép kapta a helyet, a lista a minimumon maradt: a fejléce két sorba tört, a
      // „Mind megnézve” kilógott a pirulából, a sorok második sora levágódott. A kép ennyivel keskenyebb.
      if (OW >= 700) {
        const picH = OH - 12 - 24 - 56 - 44 - 2 * 8; // magasság − margó − padding − fejléc − szűrősáv − közök
        const lw = Math.round(Math.max(320, Math.min(picH * R, OW - 12 - 24 - 12 - 320)));
        p.classList.add("lgw");
        p.style.width = `${Math.min(OW - 12, lw + 24 + 12 + 320)}px`; // a lista oszlopa 320 px (OW ≥ 700-nál mindig elfér)
        p.style.setProperty("--lgw", `${lw}px`);
      }
      const setRg = (k) => { p._range = k; p._selected = null; p._clip = null; this.fetch(k); };
      const saveF = () => {
        const f = p._filter;
        try { localStorage.setItem("haz-render-card:logflt", JSON.stringify({ t: [...f.t], x: [...f.x], nw: f.nw, dur: f.dur })); } catch (e) { /* nem baj */ }
        p._selected = null; p._clip = null;
      };
      p.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (ev.target.closest("[data-close]")) { P.open(null); return; }
        if (ev.target.closest("[data-lcam]")) { P.open(`cam:${c.id}`); return; }
        // a panelen kívül koppintva a panel bezárul
        if (p._panel && !ev.target.closest(".lgflt")) { p._panel = null; this._fill(p, c); if (!ev.target.closest("[data-ev]")) return; }
        const b = ev.target.closest("[data-lr],[data-lsh],[data-lpan],[data-lmode],[data-lft],[data-lfx],[data-lnw],[data-ldur],[data-lrst],[data-ev],[data-lback],[data-lall],[data-lmore]");
        if (!b || b.disabled) return;
        const f = p._filter;
        if ("lpan" in b.dataset) { p._panel = p._panel === b.dataset.lpan ? null : b.dataset.lpan || null; this._fill(p, c); return; }
        if ("lmore" in b.dataset) { p._rows += ROWS; this._fill(p, c); return; }
        if ("lall" in b.dataset) { this.markSeen(p._unseen || []); return; }
        if (b.dataset.lr) {
          const y = new Date(); y.setDate(y.getDate() - 1);
          setRg(b.dataset.lr === "tegnap" ? `d:${ymd(y)}` : b.dataset.lr);
          p._panel = null;
        } else if (b.dataset.lsh) { const k = logShift(p._range, +b.dataset.lsh); if (k) setRg(k); }
        else if (b.dataset.lmode) {
          // egész nap ↔ éjszaka ugyanarra a napra (az éjszaka az aznap reggel véget érő)
          const rangeKey = p._range === "ejjel" ? `n:${nightEnd()}` : p._range === "ma" ? `d:${ymd(new Date())}` : p._range;
          const day = /^[dn]:/.test(rangeKey) ? rangeKey.slice(2) : ymd(new Date());
          const nk = `${b.dataset.lmode}:${day > (b.dataset.lmode === "n" ? nightEnd() : ymd(new Date())) ? ymd(new Date()) : day}`;
          if (logKey(nk) !== p._range) setRg(logKey(nk));
        } else if ("lft" in b.dataset) {
          // típus: „Mind”, vagy több is kijelölhető
          const l = b.dataset.lft;
          if (!l) f.t.clear(); else if (f.t.has(l)) f.t.delete(l); else f.t.add(l);
          saveF();
        } else if (b.dataset.lfx) { const z = b.dataset.lfx; if (f.x.has(z)) f.x.delete(z); else f.x.add(z); saveF(); }
        else if (b.dataset.lnw) { f.nw = b.dataset.lnw === "1"; saveF(); }
        else if (b.dataset.ldur) { f.dur = +b.dataset.ldur; saveF(); }
        else if ("lrst" in b.dataset) { p._filter = p._defaultFilter(); saveF(); }
        else if ("lback" in b.dataset) { p._selected = null; p._clip = null; }
        else if (b.dataset.ev) {
          if (p._selected === b.dataset.ev) { p._selected = null; p._clip = null; } else { p._selected = b.dataset.ev; this._loadClip(p, b.dataset.ev); this.markSeen(p._eventGroups?.[b.dataset.ev] || [b.dataset.ev]); }
        }
        this._fill(p, c);
      });
      // dátumválasztó: a kiválasztott nap (egész nap vagy az éjszakája, ahogy épp áll)
      p.addEventListener("change", (ev) => {
        if (!ev.target.matches(".lgdin") || !ev.target.value) return;
        const today = ymd(new Date()), v = ev.target.value > today ? today : ev.target.value;
        setRg(logKey(`${/^(ejjel|n:)/.test(p._range) ? "n" : "d"}:${v}`));
        p._panel = null;
        this._fill(p, c);
      });
      // amíg az ujj lent van, nem cserélődnek az elemek (idővonal, lista; _fillLogPopup put), különben a lenyomás és a felengedés más
      // elemre esik, és a koppintás elvész; a következő kitöltés pótolja
      p.addEventListener("pointerdown", () => { p._pressAt = Date.now(); }, true);
      for (const e of ["pointerup", "pointercancel"]) p.addEventListener(e, () => { p._pressAt = 0; }, true);
      layer.appendChild(p);
      P.armIdleClose(p);
    }
    // a kamera ablakából jövet a lekérés (és az utána jövő újrarajzolás) az átmenet után
    if (p._morph) { p._quietUntil = Date.now() + 450; setTimeout(() => p.isConnected && this.fetch(p._range), 450); }
    else if (!(p._quietUntil > Date.now())) this.fetch(p._range);
    this._fill(p, c);
    this._fitHeight(p, c);
    P.place(p, c);
    if (p._morph) { P.morphIn(p, p._morph); p._morph = null; }
  }

  // a széles (két oszlopos) naplóablak képének méretét a render becsült magasságokból számolja (margók, fejléc, sávok). Ezek a becslések kissé
  // kicsik, ezért PC-n az ablak néhány pixelt görgethetett. Az első kitöltés után ezért a valódi túllógást méri, és a képet (vele az ablakot)
  // annyival keskenyebbre veszi, hogy a kép pont ennyivel legyen alacsonyabb. Ez egyszer, a megnyitáskor fut (a lista oszlopa nem változik).
  _fitHeight(p, c) {
    if (p._heightFitted || !p.classList.contains("lgw")) return;
    p._heightFitted = true;
    // a túllógás az elrendezésből (offset*): a szakaszok beúszó mozgása (translateY) a scrollHeight-et megnövelné
    const cols = p.querySelector(".lgcols"), pb = parseFloat(getComputedStyle(p).paddingBottom) || 0;
    const over = cols ? cols.offsetTop + cols.offsetHeight + pb - p.clientHeight : 0, lw = parseFloat(p.style.getPropertyValue("--lgw")), R = LOG_RATIO[c.frigate] || 16 / 9;
    if (!(over > 0) || !lw) return;
    const nl = Math.max(240, Math.floor(lw - Math.ceil(over) * R - 1));
    p.style.setProperty("--lgw", `${nl}px`);
    p.style.width = `${Math.round(parseFloat(p.style.width) - (lw - nl))}px`;
  }

  // az idővonal a kép helyén (_fill) – px-ben a kép mostani méretéhez (minden kitöltéskor újramérve; az első, még elrendezés előtti
  // kitöltésnél becsült méret). Tengely lent, alatta az órák; a csoportok ikonjai fölötte, sávonként egymás fölött
  _timelineHtml(p, grps, a, b) {
    const pic = p.querySelector(".lgpic"), pw = pic?.clientWidth || 480, ph = pic?.clientHeight || 300;
    const IC = pw < 420 ? 34 : 44, GAP = 6, TL = 15, PAD = IC / 2 + 8, axY = ph - 30, span = Math.max(1, b - a); // TL: az ikon fölötti időpont
    const xp = (ts) => PAD + (Math.min(Math.max(ts, a), b) - a) / span * (pw - 2 * PAD);
    // órajelek: rövid időszaknál óránként, hosszabbnál 2 / 3 óránként, több napnál naponta (éjfélkor, dátummal)
    const H = span / 3600, step = H <= 7 ? 1 : H <= 14 ? 2 : H <= 30 ? 3 : 24, ticks = [];
    const d = /** @type {any} */ (new Date(a * 1000)); d.setMinutes(0, 0, 0); // any: számként is használjuk (d / 1000)
    if (step === 24) d.setHours(0);
    for (let k = 0; k < 400 && d / 1000 <= b; k++, d.setHours(d.getHours() + 1)) {
      const ts = d / 1000;
      if (ts < a || (step === 24 ? d.getHours() !== 0 : d.getHours() % step)) continue;
      ticks.push(`<i class="lgtk" style="left:${xp(ts).toFixed(1)}px;top:${axY}px"></i><span class="lgtx" style="left:${xp(ts).toFixed(1)}px;top:${axY + 9}px">` +
        `${step === 24 ? mmdd(ts) : String(d.getHours()).padStart(2, "0") + ":00"}</span>`);
    }
    // sávok: balról jobbra, az első szabad sávba (ha nincs, és nem fér több, a legrégebben szabaduló sávba – fedve)
    const maxL = Math.max(1, Math.floor((axY - 10) / (IC + GAP + TL))), lanes = [];
    const stems = [], chips = grps.map((g) => {
      const x = xp(g.evs[0].start_time);
      let ln = lanes.findIndex((r) => x - r >= IC + 8);
      if (ln < 0) ln = lanes.length < maxL ? lanes.length : lanes.indexOf(Math.min(...lanes));
      lanes[ln] = x;
      const [n, ic, col] = logLabel(g.label), seen = g.ids.every((id) => this.isSeen(id)), k = g.evs.length, y = axY - 8 - IC - ln * (IC + GAP + TL);
      stems.push(`<i class="lgst" style="left:${x.toFixed(1)}px;top:${(y + IC).toFixed(0)}px;height:${(axY - y - IC).toFixed(0)}px;--c:${col}"></i>`); // a pálcák az ikonok alatt
      return `<button class="lgev${seen ? " seen" : ""}${g.ids.includes(p._selected) ? " on" : ""}" data-ev="${g.rep.id}" title="${hhmm(g.evs[0].start_time)} ${n}${logCarInfo(g.evs) ? ` – ${logCarInfo(g.evs)}` : ""}" ` +
        `style="left:${x.toFixed(1)}px;top:${y.toFixed(0)}px;width:${IC}px;height:${IC}px;--c:${col};--mdc-icon-size:${Math.round(IC * .56)}px">` +
        `<ha-icon icon="${ic}"></ha-icon><span class="lgevt">${hhmm(g.evs[0].start_time)}</span>${k > 1 ? `<b>${k}</b>` : ""}</button>`;
    }).join("");
    // a beúszó mozgás (lgevin) csak az időszak első rajzán – a folyamatban lévő időszakok tengelye a mostig tart, így a kép percenként újraépül
    const first = p._tvRange !== p._range; p._tvRange = p._range;
    return `<div class="lgtv${first ? "" : " noin"}"><i class="lgax" style="top:${axY}px;left:${PAD - 6}px;right:${PAD - 6}px"></i>${ticks.join("")}${stems.join("")}${chips}` +
      (grps.length ? "" : `<div class="lgtv0">Nem volt esemény</div>`) + `</div>`;
  }

  _fill(p, c) {
    const put = (k, html) => {
      // amíg az ujj lent van (legfeljebb 1,5 mp-ig – ha a felengedés az ablakon kívül történt): a következő kitöltés frissít.
      if (Date.now() - (p._pressAt || 0) < 1500) return;
      const el = /** @type {any} */ (p.querySelector(`[data-k="${k}"]`)); if (el && el._html !== html) { el.innerHTML = html; el._html = html; }
    };
    const L = this._L, data = L.data[p._range], [a, b] = logRange(p._range), f = p._filter;
    const camEv = (data || []).filter((e) => e.camera === c.frigate);
    // kívülről nyitva (camera-link.js) a megadott felvétel kiválasztva, mintha a listában koppintottak volna rá (15 mp-ig vár az adatra)
    const pl = this._pending;
    if (pl && data && (!pl.range || pl.range === p._range)) {
      if (camEv.some((e) => e.id === pl.id)) {
        this._pending = null; p._selected = pl.id; this._loadClip(p, pl.id);
        setTimeout(() => this.markSeen(p._eventGroups?.[pl.id] || [pl.id]), 0);
      } else if (Date.now() - pl.at > 15000) this._pending = null;
    }
    // szűrés; skip: ezt a szempontot kihagyja (a panel darabszámaihoz). A kiválasztott esemény (csoportja) a szűrőtől függetlenül látszik – a
    // „csak új” alól is kivétel –, különben egy mentett szűrő a kívülről (camera-link.js) kért eseményt is elrejtené
    const sel = p._selected ? p._eventGroups?.[p._selected] || [p._selected] : null;
    const pass = (e, skip) => (!skip && !!sel?.includes(e.id)) || ((skip === "t" || (f.t.size ? f.t.has(logKind(e)) : !LOG_QUIET.has(e.label))) && (skip === "x" || logPlaces(e).some((z) => !f.x.has(z)) || logKind(e) === "own_car") &&
      (skip === "nw" || !f.nw || !this.isSeen(e.id) || !!sel?.includes(e.id)) && (skip === "dur" || !f.dur || (e.end_time ?? Infinity) - e.start_time >= f.dur));
    // (a saját autó az utcán is látszik; az ugatás csak a szűrőben kiválasztva)
    const evs = camEv.filter((e) => pass(e)), hidden = camEv.length - evs.length;
    const fd = p._defaultFilter(), xDef = f.x.size === fd.x.size && [...f.x].every((z) => fd.x.has(z));
    const act = (f.t.size ? 1 : 0) + (xDef ? 0 : 1) + (f.nw ? 1 : 0) + (f.dur ? 1 : 0);
    const long = b - a > 86400 + 3600, rl = logName(p._range);
    // az időköz a sávon: órás időszak „… óta”, lezárt nap „egész nap”, különben tól–ig
    const span = /^\d+$/.test(p._range) ? (long ? `${new Date(a * 1000).toLocaleDateString("hu-HU", { month: "short", day: "numeric" })} óta`
      : `${ymd(new Date(a * 1000)) === ymd(new Date()) ? "" : "tegnap "}${hhmm(a)} óta`)
      : p._range.startsWith("d:") ? "egész nap" : `${hhmm(a)}–${hhmm(b)}`;
    const sum = [data ? `${evs.length} esemény` : "betöltés…", data && hidden ? `${hidden} szűrve` : "", L.err ? "hiba a lekérésnél" : ""].filter(Boolean).join(" · ");
    const hs = p.querySelector(".hs");
    if (hs.textContent !== sum) hs.textContent = sum;
    // szűrősáv: ‹ időszak › és Szűrő; alatta (lebegve) a nyitott panel
    const prev = logShift(p._range, -1), next = logShift(p._range, 1), day = /^[dn]:/.test(p._range) ? p._range.slice(2) : p._range === "ma" ? ymd(new Date()) : p._range === "ejjel" ? nightEnd() : "";
    const chip = (on, data, html, cnt, z) => `<button class="${on ? "on" : ""}${z ? " z" : ""}" ${data}>${html}${cnt != null ? `<b>${cnt}</b>` : ""}</button>`;
    let pan = "";
    if (p._panel === "d") {
      const night = /^(ejjel|n:)/.test(p._range), today = ymd(new Date());
      pan = `<div class="lgpt">Gyors választás</div><div class="lgchips">${LOG_PRESETS.map(([k, n, ic]) => {
        const rangeKey = k === "tegnap" ? (() => { const y = new Date(); y.setDate(y.getDate() - 1); return `d:${ymd(y)}`; })() : k;
        return chip(rangeKey === p._range, `data-lr="${k}"`, `<ha-icon icon="${ic}"></ha-icon>${n}`);
      }).join("")}</div>` +
        `<div class="lgpt">Nap</div><div class="lgdrow"><input class="lgdin" type="date" max="${today}" value="${day && day <= today ? day : ""}">` +
        `<div class="vseg seg" data-seg="lmode" style="--n:2;--i:${night ? 1 : 0}">` + // csúszó lencsés választó (segLens)
        `<button class="${night ? "" : "on"}" data-lmode="d">Egész nap</button><button class="${night ? "on" : ""}" data-lmode="n">Éjszaka</button>${this._host.popups.SEG_LENS}</div></div>`;
    } else if (p._panel === "f") {
      const cnt = (skip, fn) => camEv.filter((e) => pass(e, skip) && fn(e)).length;
      // minden ismert fajta mindig külön gombként (esemény nélkül 0-val, halványan); ismeretlen címke csak ha van ilyen esemény
      const labels = [...new Set([...Object.keys(LOG_LABELS), ...camEv.map(logKind)])].filter((l) => !LOG_RARE.has(l) || f.t.has(l) || camEv.some((e) => logKind(e) === l)); // a hangok csak akkor, ha volt ilyen
      const places = [...new Set([...camEv.flatMap(logPlaces), ...f.x])].sort((x, y) => Number(x === "Utca") - Number(y === "Utca") || x.localeCompare(y, "hu"));
      pan = `<div class="lgpt">Mi</div><div class="lgchips">${chip(!f.t.size, `data-lft=""`, "Mind", cnt("t", (e) => !LOG_QUIET.has(e.label)))}` +
        labels.map((l) => { const [n, ic, col] = logLabel(l), k = cnt("t", (e) => logKind(e) === l);
          return chip(f.t.has(l), `data-lft="${l}"`, `<ha-icon icon="${ic}" style="color:rgb(${col})"></ha-icon>${n}`, k, !k); }).join("") + `</div>` +
        `<div class="lgpt">Hol</div><div class="lgchips">${places.map((z) => { const k = cnt("x", (e) => logPlaces(e).includes(z));
          return chip(!f.x.has(z), `data-lfx="${z}"`, `<ha-icon icon="${z === "Utca" ? "mdi:road-variant" : "mdi:map-marker-outline"}"></ha-icon>${z}`, k, !k); }).join("") ||
          `<span class="lgnone">Nincs esemény</span>`}</div>` +
        `<div class="lgpt">Állapot</div><div class="lgchips">${chip(!f.nw, `data-lnw="0"`, "Mind", cnt("nw", () => true))}` +
        chip(f.nw, `data-lnw="1"`, `<ha-icon icon="mdi:eye-off-outline"></ha-icon>Csak új`, cnt("nw", (e) => !this.isSeen(e.id))) + `</div>` +
        `<div class="lgpt">Időtartam</div><div class="lgchips">${LOG_DUR.map(([d, n]) => chip(f.dur === d, `data-ldur="${d}"`, n)).join("")}</div>` +
        `<div class="lgpf"><button data-lrst${act ? "" : " disabled"}><ha-icon icon="mdi:filter-remove-outline"></ha-icon>Alaphelyzet</button>` +
        `<button class="ok" data-lpan="">Kész</button></div>`;
    }
    put("flt", `<div class="lgflt"><div class="lgbar">` +
      `<button class="lgnav" data-lsh="-1" title="Előző"${prev ? "" : " disabled"}><ha-icon icon="mdi:chevron-left"></ha-icon></button>` +
      `<button class="lgdate${p._panel === "d" ? " on" : ""}" data-lpan="d"><ha-icon icon="mdi:calendar-blank-outline"></ha-icon><span>${rl}</span>` +
      `<small></small><ha-icon class="dd" icon="mdi:menu-down"></ha-icon></button>` +
      `<button class="lgnav" data-lsh="1" title="Következő"${next ? "" : " disabled"}><ha-icon icon="mdi:chevron-right"></ha-icon></button>` +
      `<button class="lgfb${p._panel === "f" ? " on" : ""}${act ? " act" : ""}" data-lpan="f"><ha-icon icon="mdi:filter-variant"></ha-icon>Szűrő${act ? `<b>${act}</b>` : ""}</button>` +
      `</div>${pan ? `<div class="lgpan">${pan}</div>` : ""}</div>`);
    // az időköz (pl. „12:00 óta”, „20:00–07:41”) külön íródik: ha a sáv része lenne, percenként újraépülne (egy nyitott dátumválasztó bezárulna)
    const sm = p.querySelector('[data-k="flt"] .lgdate small');
    if (sm && sm.textContent !== span) sm.textContent = span;
    this._host.popups.segLens(p.querySelector('[data-k="flt"]')); // Egész nap ↔ Éjszaka: a lencse átúszik (a p._range azonnal vált)
    // egy sor a listában = egy csoport (logGroups): a sor ideje a legkorábbi kezdés, a helyei / időtartama az összesé
    const grps = logGroups(evs);
    p._eventGroups = {};
    for (const g of grps) for (const id of g.ids) p._eventGroups[id] = g.ids;
    // a kép helyén idővonal: az időszak órái egy tengelyen, fölötte a csoportok a kezdésük idején, a címke ikonjával és színével; az egymást
    // fedők egymás fölé kerülnek (sávok). Amíg egyik eseményt sem választották ki, ez mutatja ikonokkal, hány órakor milyen események voltak.
    // Koppintásra a videó (data-ev, mint a lista sora).
    put("svg", this._timelineHtml(p, grps, a, b));
    // klip a kép helyén (a kiválasztott eseményé)
    const cl = p._clip, se = p._selected && evs.find((e) => e.id === p._selected);
    put("clip", se ? (cl?.url ? `<video src="${cl.url}" autoplay muted playsinline controls></video>`
      : `<div class="lgwait">${cl?.err ? "A klip nem érhető el" : "Klip betöltése…"}</div>`) +
      `<button class="lgback" data-lback><ha-icon icon="mdi:chart-timeline-variant"></ha-icon>Idővonal</button>` : "");
    // ha a klip nem tölthető be (404: a 30 napnál régebbi felvételek törlése után, vagy még tartó eseménynél), a hibaüzenet jelenik meg, különben egy
    // halott lejátszó maradna (0:00, ▶); a szöveg nem csak az aláírás hibájára jön
    const vid = cl?.url && /** @type {any} */ (p.querySelector('[data-k="clip"] video'));
    if (vid && !vid._errBound) {
      vid._errBound = true;
      vid.addEventListener("error", () => { if (p._clip === cl && p.isConnected) { cl.err = true; cl.url = null; this._fill(p, c); } });
    }
    p.querySelector(".lgpic").classList.toggle("clip", !!se);
    // eseménylista (legújabb elöl) ha az időszak több napra nyúlik (az éjszakát kivéve), napfejlécek a listában
    const days = !/^(ejjel|n:)/.test(p._range) && ymd(new Date(a * 1000)) !== ymd(new Date(b * 1000 - 1));
    let pd = "";
    if (p._rowsRange !== p._range) { p._rowsRange = p._range; p._rows = ROWS; }
    const rows = [...grps].reverse().slice(0, p._rows).map((g) => {
      const e = g.evs[0], k = g.evs.length;
      const dd = days ? ymd(new Date(e.start_time * 1000)) : "", hd = dd && dd !== pd ? `<div class="lgday">${logDay(dd)}</div>` : "";
      pd = dd || pd;
      const [n, ic, col] = logLabel(g.label), z = [...new Set(g.evs.flatMap(logPlaces))].join(", ");
      const car = logCarInfo(g.evs); // rendszám, ha a Frigate leolvasta
      const dur = g.end < Infinity ? Math.max(1, Math.round(g.end - e.start_time)) : null;
      const seen = g.ids.every((id) => this.isSeen(id));
      return hd + `<div class="lgrow${g.ids.includes(p._selected) ? " on" : ""}${seen ? " seen" : " new"}" data-ev="${g.rep.id}">` +
        `<b>${hhmm(e.start_time)}</b><ha-icon icon="${ic}" style="color:rgb(${col})"></ha-icon><span>${n}${k > 1 ? ` ×${k}` : ""}${car ? ` – ${car}` : ""}<small>${z}${dur ? ` · ${dur < 60 ? `${dur} mp` : `${Math.round(dur / 60)} perc`}` : ""}${seen ? " · megnézve" : ""}</small></span>` +
        `<ha-icon class="pl" icon="${seen ? "mdi:check-circle-outline" : "mdi:play-circle-outline"}"></ha-icon></div>`;
    }).join("") + (grps.length > p._rows ? `<button class="lgall" data-lmore><ha-icon icon="mdi:chevron-down"></ha-icon>Régebbiek (${grps.length - p._rows})</button>` : "");
    p._unseen = evs.filter((e) => !this.isSeen(e.id)).map((e) => e.id);
    const newCount = grps.filter((g) => !g.ids.every((id) => this.isSeen(id))).length;
    put("ls", `<div class="rs-t lgh"><span>Események${newCount ? ` · <em>${newCount} új</em>` : ""}</span>` +
      (newCount ? `<button class="lgall" data-lall title="Mind megnézettnek jelölése"><ha-icon icon="mdi:check-all"></ha-icon>Mind megnézve</button>` : "") +
      `</div><div class="rp-blk lglist">${rows || `<div class="lgnone">${!data ? "Betöltés…" : hidden
      ? `Nincs a szűrőnek megfelelő esemény (${hidden} rejtve)<button class="lgall" data-lrst><ha-icon icon="mdi:filter-remove-outline"></ha-icon>Szűrő törlése</button>`
      : "Nem volt esemény"}</div>`}</div>`);
  }
}
