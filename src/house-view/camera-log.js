// Kameranapló (house-3d-view): a Frigate eseményei időablakonként, a megnézettség (Frigate review), a napló ablaka (idővonal a kép helyén,
// eseménylista, klip) és a kamerapötty jelvénye.
// Önálló rész: a saját állapotát (letöltött napló, megnézettség, kívülről kért esemény) csak ő látja; a házképpel a host
// felületen át beszél (house-view.js _camLog: a közös alap és a felugró ablakok kezelője – kits.js). Nyilvános: config, fetch, refreshBadges, isSeen, markSeen, unseenCount, render, setPending.
// három részre bontva – ez a vezérlés (az ablak élete: nyitás, koppintás, szűrő, kívülről kért esemény, klip
// betöltése, a DOM-részek frissítése); az adat: camera-log-data.js (Frigate-lekérés, megnézettség, jelvény – DOM nélkül); a nézet:
// camera-log-view.js (csak HTML-szöveg). A tiszta szabályok (frissítő lekérés, megtartott időszakok, szűrő): common/domain/camera-log.js.
import { logRange, ymd, logShift, nightEnd, logKey, logGroups, LOG_RATIO, logPasses } from "../common/data.js";
import { CameraLogData } from "./camera-log-data.js";
import { logShellHtml, LOG_LIVE_BUTTON, logTimelineHtml, logSpanText, logSummaryText, logFilterHtml, logClipHtml, logListHtml } from "./camera-log-view.js";

const ROWS = 300; // a lista ennyi sort mutat, a „Régebbiek” gomb ennyivel többet
const FILTER_KEY = "haz-render-card:logflt"; // a szűrő az eszközön megmarad

/** @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit }} CameraLogHost */
export class CameraLog {
  /** @param {CameraLogHost} host */
  constructor(host) {
    this._host = host;
    this._pending = null; // kívülről kért esemény (dashboard/camera-link.js): { id, range, at }
    // az adatforrás: a nyitott naplóablak időszakát innen kapja (az sosem esik ki a megtartott időszakok közül)
    this._data = new CameraLogData({ hass: host.hass, config: host.config, update: host.update, callService: host.callService,
      openRange: () => /** @type {any} */ (host.popups.layer()?.querySelector(".pop.lgp:not(.out)"))?._range });
  }

  config() { return this._data.config(); }
  // a kívülről kért esemény (a napló ablaka kiválasztja, ha megjött a lista; 15 mp után elejti)
  setPending(p) { this._pending = p || null; }
  refreshBadges() { this._data.refreshBadges(); }
  /** @param {string} k @param {boolean} [force] */
  fetch(k, force) { return this._data.fetch(k, force); }
  /** @param {string} id */
  isSeen(id) { return this._data.isSeen(id); }
  /** @param {string[]} ids */
  markSeen(ids) { this._data.markSeen(ids); }
  unseenCount(c) { return this._data.unseenCount(c); }

  // a kiválasztott esemény klipje (aláírt cím); amíg tölt: „Klip betöltése…”, hibánál „A klip nem érhető el”
  async _loadClip(p, id) {
    p._clip = { id, url: null };
    try {
      const hls = !!document.createElement("video").canPlayType("application/vnd.apple.mpegurl");
      const url = await this._data.clipUrl(id, hls);
      if (p._clip?.id === id) p._clip.url = url;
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
    // kívülről (camera-link.js) a már nyitott naplóban is az esemény időszakára vált (különben a kért esemény
    // nem kerülne elő, és 15 mp múlva elveszne)
    const pl = this._pending;
    if (p?.dataset.r === key && pl?.range && pl.range !== p._range) { p._range = pl.range; p._selected = null; p._clip = null; this.fetch(p._range); }
    if (!p || p.dataset.r !== key) {
      // meg nem nézett veszélyt jelző hang: a napló ezzel a felvétellel nyílik, különben az alap (éjszakai) időszakban nem látszana
      const al = this._pending ? null : this._data.unseenAlarms(c).at(-1);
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
        const sv = JSON.parse(localStorage.getItem(FILTER_KEY) || "null");
        p._filter = sv ? { t: new Set(sv.t), x: new Set(sv.x), nw: !!sv.nw, dur: +sv.dur || 0 } : fdef();
      } catch (e) { p._filter = fdef(); }
      p._defaultFilter = fdef;
      p._panel = null; // a nyitott panel: "d" = időszak, "f" = szűrő
      p._selected = null;
      const R = LOG_RATIO[c.frigate] || 16 / 9;
      const bg = (hass.states[c.camera] || hass.states[c.hq])?.attributes.entity_picture;
      p.innerHTML = logShellHtml({ header: P.headerHtml({ icon: "mdi:timeline-clock-outline", name: `${c.name} – napló` }), ratio: R, bg });
      p.querySelector(".hd .x").insertAdjacentHTML("beforebegin", LOG_LIVE_BUTTON); // vissza az élőképhez (ugyanabban a keretben)
      // széles helyen két oszlop: balra a kép / klip akkora, amekkora a kártya magasságába kifér, jobbra a lista (magában görget);
      // keskenyen egymás alatt, a kép nem zsugorodik (a lista görget)
      const OW = P.freeWidth(), OH = layer.clientHeight; // PC-n csak az infó-oszlop előtti sáv (camera-popup.js)
      // a lista legalább 320 px széles (a 260 px-es minimummal a tableten és PC-n a kép kapná a helyet, a lista a minimumon
      // maradna: a fejléce két sorba tört, a „Mind megnézve” kilógna a pirulából, a sorok második sora levágódna); a kép ennyivel keskenyebb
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
        try { localStorage.setItem(FILTER_KEY, JSON.stringify({ t: [...f.t], x: [...f.x], nw: f.nw, dur: f.dur })); } catch (e) { /* nem baj */ }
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
          setRg(b.dataset.lr === "yesterday" ? `d:${ymd(y)}` : b.dataset.lr);
          p._panel = null;
        } else if (b.dataset.lsh) { const k = logShift(p._range, +b.dataset.lsh); if (k) setRg(k); }
        else if (b.dataset.lmode) {
          // egész nap ↔ éjszaka ugyanarra a napra (az éjszaka az aznap reggel véget érő)
          const rangeKey = p._range === "night" ? `n:${nightEnd()}` : p._range === "today" ? `d:${ymd(new Date())}` : p._range;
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
        setRg(logKey(`${/^(night|n:)/.test(p._range) ? "n" : "d"}:${v}`));
        p._panel = null;
        this._fill(p, c);
      });
      // amíg az ujj lent van, nem cserélődnek az elemek (idővonal, lista; _fillLogPopup put) – különben a lenyomás és a
      // felengedés más elemre esik, és a koppintás elvész; a következő kitöltés pótolja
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

  // a széles (két oszlopos) naplóablak képének méretét a render becsült magasságokból számolja (a régi kinézet
  // margói, fejléce, sávjai); a mostani kinézetben ezek nagyobbak, így PC-n az ablak 4–6 px-et görgetett (1072 / 1066). Az első kitöltés után
  // a valódi túllógást méri, és a képet (vele az ablakot) annyival keskenyebbre veszi, hogy a kép pont ennyivel legyen alacsonyabb – egyszer,
  // a megnyitáskor (a lista oszlopa nem változik). Mindkét kinézetben fut (a régiben a becslés pontos, ott nincs túllógás, nincs teendő)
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

  _fill(p, c) {
    const put = (k, html) => {
      // amíg az ujj lent van (legfeljebb 1,5 mp-ig – ha a felengedés az ablakon kívül történt): a következő kitöltés frissít.
      if (Date.now() - (p._pressAt || 0) < 1500) return;
      const el = /** @type {any} */ (p.querySelector(`[data-k="${k}"]`)); if (el && el._html !== html) { el.innerHTML = html; el._html = html; }
    };
    const D = this._data, isSeen = (id) => D.isSeen(id), data = D.events(p._range), [a, b] = logRange(p._range), f = p._filter;
    const camEv = (data || []).filter((e) => e.camera === c.frigate);
    // kívülről nyitva (camera-link.js) a megadott felvétel kiválasztva, mintha a listában koppintottak volna rá (15 mp-ig vár az adatra)
    const pl = this._pending;
    if (pl && data && (!pl.range || pl.range === p._range)) {
      if (camEv.some((e) => e.id === pl.id)) {
        this._pending = null; p._selected = pl.id; this._loadClip(p, pl.id);
        setTimeout(() => this.markSeen(p._eventGroups?.[pl.id] || [pl.id]), 0);
      } else if (Date.now() - pl.at > 15000) this._pending = null;
    }
    // szűrés (common/domain/camera-log.js logPasses); a kiválasztott esemény (csoportja) a szűrőtől függetlenül látszik
    const sel = p._selected ? p._eventGroups?.[p._selected] || [p._selected] : null;
    const passes = (e, skip) => logPasses(e, f, skip, sel, isSeen);
    const evs = camEv.filter((e) => passes(e)), hidden = camEv.length - evs.length;
    const fd = p._defaultFilter(), xDef = f.x.size === fd.x.size && [...f.x].every((z) => fd.x.has(z));
    const act = (f.t.size ? 1 : 0) + (xDef ? 0 : 1) + (f.nw ? 1 : 0) + (f.dur ? 1 : 0);
    const span = logSpanText(p._range, a, b);
    const sum = logSummaryText({ loaded: !!data, shown: evs.length, hidden, error: !!D.error });
    const hs = p.querySelector(".hs");
    if (hs.textContent !== sum) hs.textContent = sum;
    const day = /^[dn]:/.test(p._range) ? p._range.slice(2) : p._range === "today" ? ymd(new Date()) : p._range === "night" ? nightEnd() : "";
    put("flt", logFilterHtml({ range: p._range, panel: p._panel, filter: f, active: act, prev: logShift(p._range, -1), next: logShift(p._range, 1), day,
      camEvents: camEv, passes, isSeen, segLens: this._host.popups.SEG_LENS }));
    // az időköz (pl. „12:00 óta”, „20:00–07:41”) külön íródik – ha a sáv része lenne, percenként újraépülne (egy nyitott dátumválasztó bezárulna)
    const sm = p.querySelector('[data-k="flt"] .lgdate small');
    if (sm && sm.textContent !== span) sm.textContent = span;
    this._host.popups.segLens(p.querySelector('[data-k="flt"]')); // Egész nap ↔ Éjszaka: a lencse átúszik (a p._range azonnal vált)
    // egy sor a listában = egy csoport (logGroups)
    const grps = logGroups(evs);
    p._eventGroups = {};
    for (const g of grps) for (const id of g.ids) p._eventGroups[id] = g.ids;
    // útvonal helyett idővonal, amíg nincs kijelölt esemény: a kép helyén idővonal – az időszak órái egy tengelyen, fölötte a csoportok a kezdésük
    // idején, a címke ikonjával és színével; az egymást fedők egymás fölé kerülnek (sávok). Koppintásra a videó (data-ev, mint a lista sora).
    const pic = p.querySelector(".lgpic"), first = p._tvRange !== p._range;
    p._tvRange = p._range;
    put("svg", logTimelineHtml({ pw: pic?.clientWidth || 480, ph: pic?.clientHeight || 300, grps, a, b, selected: p._selected, first, isSeen }));
    // klip a kép helyén (a kiválasztott eseményé)
    const cl = p._clip, se = p._selected && evs.find((e) => e.id === p._selected);
    put("clip", logClipHtml({ selected: !!se, url: cl?.url, err: !!cl?.err }));
    // ha a klip nem tölthető be (404: a 30 napnál régebbi felvételek törlése után, vagy még tartó eseménynél), a hibaüzenet jelenik
    // meg – különben egy halott lejátszó maradna (0:00, ▶); a szöveg nem csak az aláírás hibájára jön
    const vid = cl?.url && /** @type {any} */ (p.querySelector('[data-k="clip"] video'));
    if (vid && !vid._errBound) {
      vid._errBound = true;
      vid.addEventListener("error", () => { if (p._clip === cl && p.isConnected) { cl.err = true; cl.url = null; this._fill(p, c); } });
    }
    p.querySelector(".lgpic").classList.toggle("clip", !!se);
    // eseménylista (legújabb elöl); ha az időszak több napra nyúlik (az éjszakát kivéve), napfejlécek
    const days = !/^(night|n:)/.test(p._range) && ymd(new Date(a * 1000)) !== ymd(new Date(b * 1000 - 1));
    if (p._rowsRange !== p._range) { p._rowsRange = p._range; p._rows = ROWS; }
    p._unseen = evs.filter((e) => !isSeen(e.id)).map((e) => e.id);
    put("ls", logListHtml({ grps, rows: p._rows, days, selected: p._selected, isSeen, loaded: !!data, hidden }));
  }
}
