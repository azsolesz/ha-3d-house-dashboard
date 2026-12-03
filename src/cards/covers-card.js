import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/core/format.js";
import { isUnavailable } from "../common/core/state.js";
import { defineElement, moreInfo, sunInfo, callService } from "../common/ha-compat.js";
import { shake, bindTapFx, FX_CSS } from "../common/animations.js";
import { HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { coverMotion, coverGlassOpen, coverModuleForGlass } from "../common/cover-motion.js"; // a rajz az üveghez képest (kilátás)
import { E } from "../common/model/entities.js";

// =====================================================================================================================
// house-covers-card – a Redőnyök oldal (a hat enhanced-shutter-card helyett): egy kártya az egész oldalra. Felül összegzés (a redőnyök állása kis oszlopokban, Mind fel / Mind
// le, a mai menetrend idősávon: felhúzás, lehúzás, most; Automatika és Napvédelem kapszula → more-info), alatta szintenként a szobák: élethű ablak kívülről (vakolható tok,
// fehér alumínium lamellák, fehér keret, antracit párkány, a nap állása szerinti ég az üvegen, nyitott redőnynél fény a csempén), az ablakon függőleges húzással tetszőleges
// állás (5 %-os lépés, a cél szaggatott vonallal látszik, amíg oda nem ér), alatta ▲ ■ ▼. A szint fejlécében a szint redőnyei együtt (▲ | ▼: mint a dokkban – mozgás közben a
// túloldali gomb a stop). Teljesítmény: nyugalomban nincs animáció (a nyíl csak mozgás közben úszik); rajzolás csak a figyelt entitások változásakor és percenként (a „most”
// jel és az „… óta” felirat). Beállítás: { type: custom:house-covers-card, group?: cover.unit_11_shutter, open_time?, close_time? (timestamp szenzorok),
//   automation?, sun_guard? (input_number), floors: [{ name, covers: [{ entity, name? }] }] }
// =====================================================================================================================
const ICON_SVG = {
  up: `<svg viewBox="0 0 24 24"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>`,
  down: `<svg viewBox="0 0 24 24"><path d="M12 5v14M5.5 12.5 12 19l6.5-6.5"/></svg>`,
  stop: `<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/></svg>`,
  clock: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`,
  sun: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>`,
};
const coverPosition = (st) => {
  const p = st?.attributes?.current_position;
  return typeof p === "number" ? Math.max(0, Math.min(100, Math.round(p))) : st?.state === "open" ? 100 : 0;
};
const stateDirection = (st) => (st?.state === "opening" ? "up" : st?.state === "closing" ? "dn" : "");
// A redőnyök (Zigbee) a mozgást szaggatottan jelentik: „closing” 0,3 mp, utána ~5 mp „closed”, majd újra „closing”, amíg megy. Ezért a
// sensor.<név>_moving (forward = fel, reverse = le) is számít: a váltása után legfeljebb 30 mp-ig mozgásnak vesszük, hacsak a redőny már a
// végállásban van, vagy azóta a kártyán megállították (a moving szenzor csak ~120 mp múlva áll vissza „stop”-ra).
const MOVING_WINDOW_MS = 30000;
const movingSensorOf = (e) => e.replace(/^cover\./, "sensor.") + "_moving";
const formatHM = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
// a nap állása → az üveg ege (és mennyi fény esik be a nyitott ablakon)
const skyPhase = (el) => (typeof el !== "number" || el >= 8 ? "day" : el >= 0 ? "gold" : el >= -6 ? "dusk" : "night");
const SKY_LIGHT = { day: 0.55, gold: 0.4, dusk: 0.16, night: 0 };
// „20:02 óta” / „tegnap óta” / „okt. 28. óta”
const sinceText = (iso, now) => {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), dd = Math.round((day(now) - day(d)) / 864e5);
  return dd <= 0 ? `${formatHM(d)} óta` : dd === 1 ? "tegnap óta" : `${d.toLocaleDateString("hu-HU", { month: "short", day: "numeric" })} óta`;
};
const setIfChanged = (el, k, v) => { if (el && el[k] !== v) el[k] = v; };

export class HouseCoversCard extends HouseCard {
  setConfig(c) {
    if (!Array.isArray(c.floors) || !c.floors.length) throw new Error("floors kell: [{ name, covers: [{ entity, name? }] }]");
    this._c = c;
    this._all = c.floors.flatMap((f) => f.covers.map((x) => x.entity));
    this._stopAt = {}; // a kártyán megállított redőnyök: { entity: idő }
    this._deps = [...this._all, ...this._all.map(movingSensorOf), c.group, c.open_time, c.close_time, c.automation, c.sun_guard, E.sun, E.sunElevation].filter(Boolean);
    this._dragTargets = {}; // húzással kért cél: { entity: { p, t } }
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    const btn = (a, i, t) => `<button data-a="${a}" class="i" title="${t}" aria-label="${t}">${ICON_SVG[i]}</button>`;
    const tile = (x) => `<article class="t" data-e="${escapeHtml(x.entity)}">
        <header><div class="nm"><b>${escapeHtml(x.name || x.entity)}</b><small class="st"></small></div><div class="pc"><b>0</b><span>%</span></div></header>
        <div class="win" title="Húzd fel vagy le"><div class="rv"><div class="op"><div class="sk"></div><div class="fr"></div><div class="cur"></div>
          <div class="tg"><span></span></div></div></div><div class="sill"></div><div class="bub"></div><div class="hint">Húzd fel vagy le</div></div>
        <div class="cap">${btn("open", "up", "Fel")}${btn("stop", "stop", "Megállítás")}${btn("close", "down", "Le")}</div></article>`;
    const hrs = [0, 6, 12, 18, 24].map((h) => `<span style="left:${(h / 24) * 100}%">${h}</span>`).join("");
    this.shadowRoot.innerHTML = `<style>${COVERS_CSS}</style>
      <section class="hero">
        <div class="hr1">
          <div class="eq">${this._all.map((e) => `<i data-e="${escapeHtml(e)}"><u></u></i>`).join("")}</div>
          <div class="ht"><h2></h2><p></p></div>
          <div class="gb"><button class="bb" data-a="open"><span class="i">${ICON_SVG.up}</span><span class="l">Mind fel</span></button>
            <button class="bb" data-a="close"><span class="i">${ICON_SVG.down}</span><span class="l">Mind le</span></button></div>
        </div>
        <div class="hr2"><span class="cap-t">Menetrend ma</span><span class="sp"></span>
          ${c.automation ? `<button class="chip au" data-mi="${escapeHtml(c.automation)}"><i class="dot"></i><span></span></button>` : ""}
          ${c.sun_guard ? `<button class="chip sg" data-mi="${escapeHtml(c.sun_guard)}"><span class="i">${ICON_SVG.sun}</span><span></span></button>` : ""}</div>
        <div class="tl"><div class="tt"><i class="day"></i>
          <b class="mk up"><span class="i">${ICON_SVG.up}</span><em></em></b><b class="mk dn"><span class="i">${ICON_SVG.down}</span><em></em></b><i class="now"></i></div>
          <div class="hrs">${hrs}</div></div>
      </section>
      <div class="fls">${c.floors.map((f, i) => `<section class="fl" data-f="${i}">
        <div class="fh"><h3>${escapeHtml(f.name || "")}</h3><span class="fs"></span><span class="sp"></span>
          <div class="cap sm">${btn("open", "up", `${f.name || ""}: fel`)}${btn("close", "down", `${f.name || ""}: le`)}</div></div>
        <div class="grid">${f.covers.map(tile).join("")}</div></section>`).join("")}</div>`;
    this._bind();
    // A menetrend sávjának szélessége kell a „most” és a menetjel ütközéséhez – rejtett oldalon 0, ezért megjelenéskor / átméretezéskor újrarajzol
    this._ro?.disconnect();
    this._ro = new ResizeObserver(() => this._render());
    this._ro.observe(this.shadowRoot.querySelector(".tt"));
    if (this._hass) this._render();
  }

  set hass(h) {
    const old = this._hass;
    this._hass = h;
    if (!this._c || this._drag) return;
    if (!old || this._deps.some((e) => old.states[e] !== h.states[e])) this._render();
  }

  getCardSize() { return 14; }

  connectedCallback() {
    super.connectedCallback();
    clearInterval(this._tick);
    this._tick = setInterval(() => this._render(), 60000); // a „most” jel és az „… óta” felirat
    this._cmOff ||= coverMotion().onFrame(() => this._coverFrame()); // redőny-mozgás képkockánként
  }

  disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._tick); clearTimeout(this._moveTimer); this._cmOff?.(); this._cmOff = null; }

  // A cél (modul %), ha eltér a mostani állástól: a felületen kért (amíg a redőny el nem indul felé), vagy amíg mozog, a modellé
  _goalOf(e, p) {
    const cm = coverMotion(), dt = this._dragTargets[e];
    const g = cm.moving(e) ? Math.round(cm.target(e)) : dt && Date.now() - dt.t < 6000 ? dt.p : null;
    return g != null && Math.abs(g - p) > 1 ? g : null;
  }

  // Menet közben képkockánként frissül a mozgó redőnyök csempéje (a redőny-rajz, a százalék, a fény) és a fejléc sávja a modell szerint; a .9
  // mp-es átmenet ilyenkor ki van kapcsolva (.mv), hogy ne késsen. Húzás közben nem nyúl hozzá
  _coverFrame() {
    const r = this.shadowRoot, cm = coverMotion();
    if (!r || this._drag || !this._hass) return;
    const lit = SKY_LIGHT[this.getAttribute("sky")] ?? 0;
    for (const e of this._all || []) {
      if (!cm.moving(e) || isUnavailable(this._stateOf(e)) || typeof this._stateOf(e)?.attributes?.current_position !== "number") continue;
      const p = Math.round(cm.pos(e)), t = r.querySelector(`.t[data-e="${CSS.escape(e)}"]`), q = r.querySelector(`.eq i[data-e="${CSS.escape(e)}"]`);
      if (t && t.style.getPropertyValue("--p") !== String(p)) {
        const pg = Math.round(coverGlassOpen(p)); // a rajz a páncél valódi helyén (tekercs-modell)
        t.style.setProperty("--p", p); t.style.setProperty("--pg", pg); t.style.setProperty("--lit", ((pg / 100) * lit).toFixed(3)); t.classList.add("mv");
        setIfChanged(t.querySelector(".pc b"), "textContent", String(p));
      }
      if (q) { q.style.setProperty("--p", p); q.classList.add("mv"); }
    }
  }

  _stateOf(e) { return this._hass?.states[e]; }

  // mozgásirány: a redőny állapota, ha az nem mozgást mutat, akkor a moving szenzor (lásd NUC_MV_MS)
  _moveDirection(e) {
    const st = this._stateOf(e), m = stateDirection(st);
    if (m) return m;
    const ms = this._stateOf(movingSensorOf(e)), d = ms?.state === "forward" ? "up" : ms?.state === "reverse" ? "dn" : "";
    if (!d || isUnavailable(st)) return "";
    const lc = Date.parse(ms.last_changed), p = coverPosition(st);
    if (!(Date.now() - lc < MOVING_WINDOW_MS) || (this._stopAt[e] || 0) > lc || (d === "up" && p >= 100) || (d === "dn" && p <= 0)) return "";
    clearTimeout(this._moveTimer);
    this._moveTimer = setTimeout(() => this._render(), Math.min(MOVING_WINDOW_MS - (Date.now() - lc) + 50, 3000)); // a 30 mp lejártakor (vagy előbb) újra
    return d;
  }

  // A közös hívón át (common/ha-compat: callService) – a HA hibájánál a koppintott gomb (húzásnál a redőny csempéje: el) megrázkódik
  _call(svc, entity_id, data = {}, el) {
    navigator.vibrate?.(8);
    if (svc === "stop_cover") coverMotion().stop(entity_id); // a rajz azonnal megáll, nem fut túl
    return callService(this._hass, "cover", svc, { entity_id, ...data }, undefined, () => shake(el?.isConnected ? el : null));
  }

  // csoportgomb (szint, összes): mint a dokkban – mozgás közben a túloldali gomb a stop, a menetirány gombja nem csinál semmit
  _group(a, ents, el) {
    const dir = new Map(ents.map((e) => [e, this._moveDirection(e)])), mv = ents.filter((e) => dir.get(e));
    const up = mv.some((e) => dir.get(e) === "up"), dn = mv.some((e) => dir.get(e) === "dn"), svc = a === "open" ? "open_cover" : "close_cover";
    if ((a === "open" && dn) || (a === "close" && up)) { mv.forEach((e) => (this._stopAt[e] = Date.now())); this._call("stop_cover", mv, {}, el); this._render(); return; }
    // Ha néhány már arra megy, a többi (álló, elérhető) kapja a parancsot
    if (mv.length) { const rest = ents.filter((e) => !dir.get(e) && !isUnavailable(this._stateOf(e))); if (rest.length) this._call(svc, rest, {}, el); return; }
    const all = ents === this._all && this._c.group && this._stateOf(this._c.group) ? this._c.group : ents.filter((e) => !isUnavailable(this._stateOf(e)));
    this._call(svc, all, {}, el);
  }

  _bind() {
    const r = this.shadowRoot;
    bindTapFx(r, ".bb, .cap button, .chip"); // koppintás-hullám (közös) – Mind fel / le, szint- és szobagombok, chipek
    // A gyökér kattintás-figyelője egyszer kerül fel (minden setConfig újabbat tenne fel: egy koppintás több parancs lenne)
    if (!r._houseClick) {
      r._houseClick = true;
      r.addEventListener("click", (ev) => {
        const path = ev.composedPath(), b = path.find((n) => n.dataset?.a || n.dataset?.mi);
        if (!b || b.disabled) return;
        if (b.dataset.mi) { moreInfo(this, b.dataset.mi); return; }
        const t = b.closest(".t"), f = b.closest(".fl");
        if (t) {
          if (b.dataset.a === "stop") { this._stopAt[t.dataset.e] = Date.now(); setTimeout(() => this._render()); }
          this._call(`${b.dataset.a}_cover`, t.dataset.e, {}, b);
          return;
        }
        if (f) { this._group(b.dataset.a, this._c.floors[+f.dataset.f].covers.map((x) => x.entity), b); return; }
        this._group(b.dataset.a, this._all, b);
      });
    }
    // az ablakon húzva: a redőny az ujjat követi, elengedésre set_cover_position; koppintásra csak a tipp jelenik meg
    for (const w of r.querySelectorAll(".win")) {
      const t = w.closest(".t"), e = t.dataset.e, op = w.querySelector(".op");
      let y0 = null, p = null;
      // Az ujj helye az üveg-rajzon (5 %-os lépések) → az üveg szabad része → a modul %-a (a mért görbe szerint)
      let g = null;
      const at = (y) => { const b = op.getBoundingClientRect(); g = Math.round((100 - Math.max(0, Math.min(1, (y - b.top) / b.height)) * 100) / 5) * 5; return coverModuleForGlass(g); };
      w.addEventListener("pointerdown", (ev) => {
        if (isUnavailable(this._stateOf(e))) return;
        y0 = ev.clientY; p = null;
        try { w.setPointerCapture(ev.pointerId); } catch (_) { /* szintetikus esemény */ }
      });
      w.addEventListener("pointermove", (ev) => {
        if (y0 === null || (p === null && Math.abs(ev.clientY - y0) < 6)) return;
        if (p === null) { w.classList.add("drag"); t.classList.add("drg"); this._drag = true; }
        p = at(ev.clientY);
        // Húzás közben a szaggatott CÉLVONAL megy az ujjal, a redőny-rajz a valódi helyén marad (nem ugrik vissza)
        t.classList.add("tgt"); t.style.setProperty("--tg", g); setIfChanged(t.querySelector(".tg span"), "textContent", `${p} %`);
        w.querySelector(".bub").textContent = `${p} %`;
        w.querySelector(".bub").style.top = `${op.offsetTop + op.offsetHeight * (1 - g / 100)}px`;
      });
      const end = (ev, cancel) => {
        if (y0 === null) return;
        const dragged = p !== null;
        y0 = null;
        w.classList.remove("drag"); t.classList.remove("drg");
        this._drag = false;
        if (!dragged) { if (!cancel) { w.classList.add("hi"); clearTimeout(w._hi); w._hi = setTimeout(() => w.classList.remove("hi"), 1400); } return; }
        if (!cancel && p !== coverPosition(this._stateOf(e))) { this._dragTargets[e] = { p, t: Date.now() }; this._call("set_cover_position", e, { position: p }, t); }
        else if (!this._dragTargets[e]) t.classList.remove("tgt");
        this._render();
      };
      w.addEventListener("pointerup", (ev) => end(ev, false));
      w.addEventListener("pointercancel", (ev) => end(ev, true));
    }
  }

  _render() {
    const h = this._hass, r = this.shadowRoot;
    if (!h || !r || !this._c || this._drag) return;
    const now = new Date(), c = this._c;
    const sky = skyPhase(sunInfo(this._hass).elevation);
    if (this.getAttribute("sky") !== sky) this.setAttribute("sky", sky);
    // Az állás a közös mozgásmodellből (common/cover-motion.js) jön – a parancskor nem ugrik a célra, menet közben a _coverFrame lépteti
    const cm = coverMotion();
    cm.ingest(h, this._all);
    const info = this._all.map((e) => {
      const st = this._stateOf(e), na = isUnavailable(st), mp = cm.pos(e), md = !na && cm.moving(e) ? cm.dir(e) : "";
      return { e, st, na, p: !na && typeof mp === "number" && typeof st?.attributes?.current_position === "number" ? Math.round(mp) : coverPosition(st), mv: na ? "" : md || this._moveDirection(e) };
    });
    // szobák
    for (const x of info) {
      const t = r.querySelector(`.t[data-e="${CSS.escape(x.e)}"]`);
      if (!t) continue;
      const tg = this._dragTargets[x.e];
      if (tg && (Math.abs(tg.p - x.p) <= 2 || Date.now() - tg.t > 90000 || (!x.mv && Date.now() - tg.t > 6000))) delete this._dragTargets[x.e];
      const pg = x.na ? x.p : Math.round(coverGlassOpen(x.p)); // a rajz a páncél valódi helyén (tekercs-modell); a szám a modulé
      t.style.setProperty("--p", x.p); t.style.setProperty("--pg", pg);
      t.style.setProperty("--lit", ((pg / 100) * SKY_LIGHT[sky]).toFixed(3));
      t.classList.toggle("na", x.na);
      t.classList.toggle("mv", !!x.mv);
      const goal = this._goalOf(x.e, x.p);
      t.classList.toggle("tgt", goal != null);
      if (goal != null) { t.style.setProperty("--tg", Math.round(coverGlassOpen(goal))); setIfChanged(t.querySelector(".tg span"), "textContent", `${goal} %`); }
      setIfChanged(t.querySelector(".pc b"), "textContent", x.na ? "–" : String(x.p));
      const st = x.na ? "Nem elérhető" : x.mv === "up" ? `Megy fel…${goal != null ? ` → ${goal} %` : ""}` : x.mv === "dn" ? `Megy le…${goal != null ? ` → ${goal} %` : ""}`
        : `${x.p === 0 ? "Zárva" : x.p === 100 ? "Nyitva" : "Részben nyitva"}${x.st.last_changed ? ` · ${sinceText(x.st.last_changed, now)}` : ""}`;
      setIfChanged(t.querySelector(".st"), "textContent", st);
      const [bo, bs, bc] = t.querySelectorAll(".cap button");
      bo.disabled = x.na || (x.p >= 100 && !x.mv);
      bc.disabled = x.na || (x.p <= 0 && !x.mv);
      bs.disabled = x.na || !x.mv;
      bo.classList.toggle("go", x.mv === "up");
      bc.classList.toggle("go", x.mv === "dn");
      bs.classList.toggle("mv", !!x.mv);
      const q = r.querySelector(`.eq i[data-e="${CSS.escape(x.e)}"]`);
      if (q) { q.style.setProperty("--p", x.na ? 0 : x.p); q.classList.toggle("na", x.na); q.classList.toggle("mv", !!x.mv); }
    }
    // szintek és az összes: csoportgombok + összegzés
    const grp = (list, root) => {
      const ok = list.filter((x) => !x.na), up = list.some((x) => x.mv === "up"), dn = list.some((x) => x.mv === "dn");
      const bo = root.querySelector('[data-a="open"]'), bc = root.querySelector('[data-a="close"]');
      const ico = (b, i) => { const s = b.querySelector(".i") || b; if (s._i !== i) { s.innerHTML = ICON_SVG[i]; s._i = i; } };
      ico(bo, dn ? "stop" : "up"); ico(bc, up ? "stop" : "down");
      bo.classList.toggle("mv", dn); bc.classList.toggle("mv", up);
      bo.classList.toggle("go", up); bc.classList.toggle("go", dn);
      bo.disabled = !ok.length || (!dn && !up && ok.every((x) => x.p >= 100));
      bc.disabled = !ok.length || (!dn && !up && ok.every((x) => x.p <= 0));
      return { ok, up, dn };
    };
    const sumTxt = (ok, n) => {
      const open = ok.filter((x) => x.p > 0).length;
      return !ok.length ? "nem elérhető" : open === 0 ? (n > 1 ? "mind zárva" : "zárva") : ok.every((x) => x.p >= 100) ? (n > 1 ? "mind nyitva" : "nyitva")
        : open === ok.length ? `${open} nyitva` : `${open} nyitva, ${ok.length - open} zárva`;
    };
    c.floors.forEach((f, i) => {
      const fl = r.querySelector(`.fl[data-f="${i}"]`), list = info.filter((x) => f.covers.some((y) => y.entity === x.e));
      const { ok, up, dn } = grp(list, fl.querySelector(".fh"));
      setIfChanged(fl.querySelector(".fs"), "textContent", up && dn ? "mozgásban" : up ? "mennek fel…" : dn ? "mennek le…" : sumTxt(ok, list.length));
    });
    const hero = r.querySelector(".hero"), { ok, up, dn } = grp(info, hero.querySelector(".gb"));
    const bo = hero.querySelector('.bb[data-a="open"] .l'), bc = hero.querySelector('.bb[data-a="close"] .l');
    setIfChanged(bo, "textContent", dn ? "Állj" : up ? "Mennek fel…" : "Mind fel");
    const nmv = info.filter((x) => x.mv).length, s = nmv > 1 ? "Mennek" : "Megy";
    setIfChanged(bo, "textContent", dn ? "Állj" : up ? `${s} fel…` : "Mind fel");
    setIfChanged(bc, "textContent", up ? "Állj" : dn ? `${s} le…` : "Mind le");
    const sm = sumTxt(ok, info.length);
    setIfChanged(hero.querySelector("h2"), "textContent", nmv ? `${nmv} redőny ${up && dn ? "mozog" : up ? "megy fel" : "megy le"}` : sm.charAt(0).toLocaleUpperCase("hu") + sm.slice(1));
    // menetrend: felhúzás, lehúzás, most (a nap perce / 1440); az alcímben a következő menet
    const pct = (d) => ((d.getHours() * 60 + d.getMinutes()) / 1440) * 100;
    const tm = (e) => { const s = e && this._stateOf(e)?.state, d = s ? new Date(s) : null; return d && !isNaN(d) ? d : null; };
    const to = tm(c.open_time), tc = tm(c.close_time), tt = hero.querySelector(".tt");
    const auOn = !c.automation || this._stateOf(c.automation)?.state === "on";
    const nx = [[to, "felhúzás"], [tc, "lehúzás"]].filter(([d]) => d && d > now).sort((a, b) => a[0] - b[0])[0]
      || (to ? [new Date(to.getTime() + 864e5), "felhúzás"] : null);
    const nxt = auOn && nx ? ` · ${nx[1]} ${nx[0].getDate() !== now.getDate() ? "holnap " : ""}${formatHM(nx[0])}` : "";
    const avg = ok.length ? Math.round(ok.reduce((a, x) => a + x.p, 0) / ok.length) : 0, part = ok.some((x) => x.p > 0 && x.p < 100);
    setIfChanged(hero.querySelector(".ht p"), "textContent", `${info.length} redőny${part ? ` · átlag ${avg} %` : ""}${ok.length < info.length ? ` · ${info.length - ok.length} nem elérhető` : ""}${nxt}`);
    const mk = (cls, d, lbl) => {
      const m = tt.querySelector(`.mk.${cls}`);
      m.hidden = !d;
      if (!d) return;
      m.style.left = `${pct(d)}%`;
      m.classList.toggle("past", d < now);
      setIfChanged(m.querySelector("em"), "textContent", `${lbl} ${formatHM(d)}`);
    };
    mk("up", to, "Fel"); mk("dn", tc, "Le");
    const day = tt.querySelector(".day");
    day.hidden = !(to && tc && pct(tc) > pct(to));
    if (!day.hidden) { day.style.left = `${pct(to)}%`; day.style.width = `${pct(tc) - pct(to)}%`; }
    tt.querySelector(".now").style.left = `${pct(now)}%`;
    // Ha a „most” pötty egy menet jelére csúszna (telefonon pl. „Le 16:07” 16:05-kor), a pötty elrejtőzik, és a jel kap fehér gyűrűt
    // („most itt tartunk”)
    const near = (d) => !!d && tt.clientWidth > 0 && Math.abs(pct(d) - pct(now)) / 100 * tt.clientWidth < 22;
    const nUp = near(to), nDn = !nUp && near(tc);
    tt.querySelector(".mk.up").classList.toggle("at", nUp); tt.querySelector(".mk.dn").classList.toggle("at", nDn);
    tt.querySelector(".now").classList.toggle("hid", nUp || nDn);
    const au = hero.querySelector(".chip.au");
    if (au) {
      const on = this._stateOf(c.automation)?.state === "on";
      au.classList.toggle("on", on);
      setIfChanged(au.querySelector("span"), "textContent", on ? "Automatika be" : "Automatika ki");
    }
    const sg = hero.querySelector(".chip.sg");
    if (sg) {
      const s = this._stateOf(c.sun_guard), v = parseFloat(s?.state);
      setIfChanged(sg.querySelector("span:last-child"), "textContent", isNaN(v) ? "Napvédelem" : `Napvédelem ${String(v).replace(".", ",")} ${s.attributes.unit_of_measurement || "°C"} fölött`);
    }
  }
}

const COVERS_CSS = `
  :host { display: block; container: nuc / inline-size; color: var(--primary-text-color, #eef1f5); font-variant-numeric: tabular-nums; -webkit-tap-highlight-color: transparent;
    --pearl: 184,196,208; --acc: var(--c-accent, #e6c27a);
    --sk1: #5f9fd6; --sk2: #c3dcef; --hl1: rgba(38,58,52,.75); --hl2: rgba(28,44,40,.9); }
  :host([sky="gold"]) { --sk1: #5b7fae; --sk2: #f1c48e; --hl1: rgba(46,44,48,.75); --hl2: rgba(32,30,36,.9); }
  :host([sky="dusk"]) { --sk1: #253457; --sk2: #cf8468; --hl1: rgba(22,22,34,.8); --hl2: rgba(14,14,24,.92); }
  :host([sky="night"]) { --sk1: #060b16; --sk2: #182640; --hl1: rgba(6,9,16,.85); --hl2: rgba(3,5,10,.95); }
  * { box-sizing: border-box; }
  button { font: inherit; color: inherit; border: 0; background: none; padding: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .i { display: inline-grid; place-items: center; }
  .i svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .i rect { fill: currentColor; stroke: none; }
  .glass, .hero, .t { position: relative; background: var(--house-card-bg, rgba(16,20,28,.55)); border: 1px solid var(--house-line, rgba(255,255,255,.09));
    -webkit-backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); backdrop-filter: var(--house-blur, blur(16px) saturate(160%));
    border-radius: var(--r-panel, 28px); clip-path: inset(0 round var(--r-panel, 28px)); box-shadow: var(--glass-hl, inset 0 1px 0 rgba(255,255,255,.1)); }

  /* ---- összegzés ---- */
  .hero { padding: 22px 24px 18px; }
  .hr1 { display: flex; align-items: center; gap: 20px; }
  .eq { flex: none; display: flex; align-items: flex-end; gap: 6px; height: 64px; padding: 0 2px; }
  .eq i { position: relative; width: 10px; height: 100%; border-radius: 5px; overflow: hidden;
    background: linear-gradient(180deg, var(--sk1), var(--sk2));  box-shadow: none; }
  .eq u { position: absolute; left: 0; right: 0; top: 0; height: 100%; border-radius: 0 0 4px 4px; transform: translateY(calc(var(--p, 0) * -1%));
    transition: transform .9s cubic-bezier(.3,.7,.3,1); background: repeating-linear-gradient(180deg, #ffffff 0 2px, #b9c2cc 2px 3px); }
  .eq i.na { opacity: .3; }
  .ht { flex: 1; min-width: 0; }
  .ht h2 { margin: 0; font-size: var(--fs-xl, 34px); line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  font-weight: 300; letter-spacing: -.02em; }
  .ht p { margin: 6px 0 0; }
  .gb { flex: none; display: flex; gap: 10px; }
  .bb { display: inline-flex; align-items: center; gap: 10px; height: 60px; min-width: 150px; padding: 0 22px 0 18px; border-radius: 999px;
    font-weight: 500;
    white-space: nowrap; transition: transform .12s, background .2s, opacity .2s;  border: 0; background: var(--d-raised); box-shadow: none; font-size: 15px; }
  .bb .i { width: 34px; height: 34px; border-radius: 50%; color: #fff;  background: rgba(var(--d-cover), .16); }
  .bb .i svg { width: 20px; height: 20px; }
  .bb:active { transform: scale(.96);  background: var(--d-pressed); }
  .bb:disabled { cursor: default;  opacity: 1; }
  .bb, .cap button { position: relative; } /* a koppintás-hullám rétegéhez */
  ${FX_CSS}
  .hr2 { display: flex; align-items: center; gap: 8px; margin: 22px 0 6px; }
  .cap-t, .fh h3 { margin: 0; text-transform: uppercase;  font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
  .sp { flex: 1; }
  .chip { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px 0 12px; border-radius: 999px; font-size: var(--fs-s, 14px); font-weight: 500;
    transition: transform .12s, background .2s; }
  .chip:active { transform: scale(.95);  background: var(--d-pressed); }
  /* a 36 px-es Automatika / Napvédelem kapszula 44 px-es érintési felülete (a köztük lévő rés feléig), a látvány nem változik */
  .chip { position: relative;  border: 0; background: var(--d-raised); color: var(--d-t2); } .chip::after { content: ""; position: absolute; inset: -5px -4px; border-radius: inherit; } /* a keret belső élétől: 34 + 2 × 5 */
  .chip .i svg { width: 18px; height: 18px; color: var(--c-light, #f0c674); }
  .chip .dot { width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,.3); }
  .chip.au.on .dot {  background: rgb(var(--d-ok)); box-shadow: none; }
  .tl { position: relative; padding: 34px 0 0; }
  .tt { position: relative; height: 8px; border-radius: 4px;  background: var(--d-track); }
  .tt .day { position: absolute; top: 0; bottom: 0; border-radius: 4px;
    background: linear-gradient(90deg, rgba(240,198,116,.25), rgba(240,198,116,.7) 50%, rgba(240,198,116,.25)); }
  .mk { position: absolute; top: 50%; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; display: grid; place-items: center;
    color: var(--c-light, #f0c674);  border: 0; background: rgb(30,36,46); box-shadow: inset 0 0 0 1px rgba(var(--d-light), .45), 0 2px 8px rgba(0,0,0,.4); }
  .mk .i svg { width: 16px; height: 16px; stroke-width: 2.4; }
  .mk em { position: absolute; bottom: 36px; left: 50%; transform: translateX(-50%); font-style: normal; white-space: nowrap;
    font-size: var(--fs-s, 14px); font-weight: 600; color: var(--primary-text-color, #eef1f5); }
  .mk.past { color: var(--txt-3, rgba(255,255,255,.56));  box-shadow: inset 0 0 0 1px rgba(255,255,255,.12), 0 2px 8px rgba(0,0,0,.4); }
  .mk.past em { font-weight: 500; }
  .mk[hidden], .day[hidden] { display: none; }
  .tt .now { position: absolute; top: 50%; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%; background: #fff;
    box-shadow: 0 0 0 4px rgba(255,255,255,.18), 0 0 14px rgba(255,255,255,.5); }
  /* a „most” a menet jelén: a jel fehér gyűrűt kap, a pötty rejtve (lásd _render) */
  .tt .now.hid { display: none; }
  .hrs { position: relative; height: 16px; margin-top: 12px; font-size: var(--fs-xs, 12px); }
  .hrs span { position: absolute; transform: translateX(-50%); }
  .hrs span:first-child { transform: none; } .hrs span:last-child { transform: translateX(-100%); }

  /* ---- szintek ---- */
  .fl { margin-top: 22px; }
  .fh { display: flex; align-items: center; gap: 12px; padding: 0 6px 0 8px; margin-bottom: 12px; }
  /* a szint fejléce (név, összegzés, ▲/▼) a kártyákon kívül, közvetlenül az oldal hátterén állt: nappal a világos égbolt-háttéren 1,5–1,8: 1 volt a kontrasztja. Üvegsávot kap, ugyanazzal az üveggel, mint a csempék – így bármilyen háttéren úgy olvasható, mint a kártyák. */
  .fh { min-height: 58px; padding: 6px 6px 6px 20px; border-radius: 999px; background: var(--house-card-bg, rgba(16,20,28,.55));
    border: 1px solid var(--house-line, rgba(255,255,255,.09)); box-shadow: var(--glass-hl, inset 0 1px 0 rgba(255,255,255,.1));
    -webkit-backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); backdrop-filter: var(--house-blur, blur(16px) saturate(160%));
    clip-path: inset(0 round 999px); /* mint a csempéken: a tablet böngészőjében az elmosás különben a lekerekítésen túl is látszik */ }
  /* a 12 px-es szintnév nappal az üvegen is legalább 4,5 : 1 (a .56-os szürkével ~3,9 volt) */
  .fh .fs { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fh .cap { flex: none; }
  .fh h3 + .fs::before { content: "·"; margin-right: 12px; color: var(--txt-3, rgba(255,255,255,.56)); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
  .fl { container: nucfl / inline-size; }
  /* széles nézetben (PC) a szintek egymás mellett, a szint csempéi kitöltik a szélességet – mind a hat ablak egy képernyőn (az auto-fill üres oszlopokat hagyna: a csempék a bal felén, az Emelet a képernyő alatt) */
  @container nuc (min-width: 1100px) {
    .fls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 28px; }
    .grid { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
  }
  /* keskeny csempénél a név fölül, alatta az állás (a hosszú név, pl. „Vendégszoba 1” ne vágódjon le) */
  @container nucfl (max-width: 780px) {
    .t header { flex-direction: column; gap: 4px; }
    .nm { width: 100%; }
    .pc { margin-top: 0; } .pc b { font-size: 30px; }
  }

  /* osztott kapszula: ▲ ■ ▼ (a szint fejlécében ▲ | ▼) */
  .cap { position: relative; display: flex; height: 56px; border-radius: 999px;  gap: 8px; border: 0; background: none; overflow: visible; }
  .cap button { flex: 1; display: grid; place-items: center; color: #fff;  border-radius: 999px; background: var(--d-raised); transition: background .15s, transform .12s; }
  .cap button + button {  border-left: 0; }
  .cap button:active {  background: var(--d-pressed); transform: scale(.96); }
  .cap button:disabled { cursor: default; }
  .cap.sm { height: 44px;  gap: 6px; width: 136px; }
  .cap.sm .i svg { width: 20px; height: 20px; }
  /* mozgás közben: a stop ezüst, finoman lüktető alapot kap, a menetirány nyila úszik (csak mozgás közben fut) */
  .cap button.house_button_7 svg, .bb.go .i svg { animation: coverNudgeUp 1.1s ease-in-out infinite; }
  .cap button[data-a="close"].go svg, .bb[data-a="close"].go .i svg { animation-name: coverNudgeDown; }
  @keyframes coverNudgeUp { 0%, 100% { transform: translateY(2px); opacity: .4; } 50% { transform: translateY(-2px); opacity: 1; } }
  @keyframes coverNudgeDown { 0%, 100% { transform: translateY(-2px); opacity: .4; } 50% { transform: translateY(2px); opacity: 1; } }
  @keyframes nucmv { 0%, 100% { background: rgba(var(--pearl), .30); } 50% { background: rgba(var(--pearl), .12); } }

  /* ---- szoba ---- */
  .t { padding: 18px 18px 18px; overflow: hidden; transition: border-color .3s, box-shadow .3s; }
  /* a nyitott ablakon beeső fény a csempe alján (nappal erősebb, éjjel semmi) */
  .t::before { content: ""; position: absolute; left: 6%; right: 6%; top: 52%; bottom: -10%; pointer-events: none; opacity: var(--lit, 0); transition: opacity .9s;
    background: radial-gradient(60% 70% at 50% 0%, rgba(255,226,170,.55), rgba(255,226,170,.12) 55%, transparent 75%);
    clip-path: polygon(14% 0, 86% 0, 100% 100%, 0 100%); }
  .t.na { opacity: .5; }
  .t header { position: relative; display: flex; align-items: flex-start; gap: 10px; }
  .nm { flex: 1; min-width: 0; }
  .nm b { display: block; font-size: var(--fs-m, 17px); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nm small { display: block; margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  font-size: 13px; color: var(--d-t2); }
  .pc { flex: none; display: flex; align-items: baseline; gap: 2px; margin-top: -4px; }
  .pc b { font-size: var(--fs-xl, 34px); font-weight: 300; letter-spacing: -1px; line-height: 1; }
  .pc span { font-size: var(--fs-s, 14px); }

  /* ablak kívülről: vakolható redőnytok – kívülről nem látszik, a redőny a káva tetejéből jön le fehér ablakkeret, fehér alumínium redőny a keret előtt, fehér vezetősínek, antracit párkány */
  .win { position: relative; aspect-ratio: 1.06; margin: 16px 0 18px; touch-action: none; cursor: ns-resize; user-select: none; -webkit-user-select: none; }
  .rv { position: absolute; inset: 0 12px 8px; border-radius: 6px 6px 2px 2px; background: linear-gradient(180deg, #0c1118, #161d28);
    box-shadow: inset 0 3px 12px rgba(0,0,0,.65), inset 0 0 0 1px rgba(255,255,255,.04), 0 1px 0 rgba(255,255,255,.05); }
  /* vezetősínek a két oldalon (az üveg és a redőny fölött) */
  .rv::before, .rv::after { content: ""; position: absolute; z-index: 1; top: 8px; bottom: 0; width: 8px; pointer-events: none;
    background: linear-gradient(90deg, #c9d0d8, #f6f8fa 45%, #dfe4ea); box-shadow: 0 0 3px rgba(0,0,0,.35); }
  .rv::before { left: 7px; } .rv::after { right: 7px; }
  .op { position: absolute; inset: 8px 11px 0; overflow: hidden; border-radius: 2px; }
  /* a szemöldök árnyéka: a redőny a falból bújik elő */
  .op::after { content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none; box-shadow: inset 0 9px 10px -6px rgba(0,0,0,.6); }
  .sk { position: absolute; inset: 0;
    background: radial-gradient(130% 55% at 22% 118%, var(--hl1) 60%, transparent 61%), radial-gradient(100% 48% at 88% 124%, var(--hl2) 60%, transparent 61%),
      linear-gradient(180deg, var(--sk1), var(--sk2)); }
  /* nap (nappal / arany órában) vagy hold és csillagok (éjjel) – állók */
  .sk::before { content: ""; position: absolute; left: 70%; top: 18%; width: 22%; aspect-ratio: 1; border-radius: 50%;
    background: radial-gradient(circle, rgba(255,246,214,.95) 0 18%, rgba(255,236,180,.35) 30%, transparent 68%); }
  :host([sky="gold"]) .sk::before { top: 46%; background: radial-gradient(circle, rgba(255,214,150,.95) 0 18%, rgba(255,190,120,.4) 32%, transparent 68%); }
  :host([sky="dusk"]) .sk::before { display: none; }
  :host([sky="night"]) .sk::before { left: 72%; top: 16%; width: 9%; background: #eef0e6; box-shadow: 0 0 18px 4px rgba(230,236,255,.22), inset -4px -3px 0 rgba(170,180,200,.55); }
  :host([sky="night"]) .sk::after { content: ""; position: absolute; inset: 0 0 40% 0; opacity: .85;
    background: radial-gradient(1.2px 1.2px at 12% 22%, #fff, transparent), radial-gradient(1px 1px at 28% 12%, #fff, transparent), radial-gradient(1.4px 1.4px at 44% 30%, #fff, transparent),
      radial-gradient(1px 1px at 56% 10%, #fff, transparent), radial-gradient(1.2px 1.2px at 88% 40%, #fff, transparent), radial-gradient(1px 1px at 20% 48%, #fff, transparent),
      radial-gradient(1px 1px at 62% 52%, #fff, transparent), radial-gradient(1.3px 1.3px at 36% 62%, #fff, transparent); }
  /* a redőnypáncél: fehér alumínium lamellák, alul a záróléc gumitömítéssel; állás: --p (0 = lent, 100 = fent, a tokban) */
  .cur { position: absolute; left: 0; right: 0; top: 0; height: 100%; transform: translateY(calc(var(--pg, var(--p, 0)) * -1%)); /* pg = a valódi hely (párkányra érés) */ transition: transform .9s cubic-bezier(.3,.7,.3,1);
    background: linear-gradient(90deg, rgba(0,0,0,.12), transparent 10%, transparent 90%, rgba(0,0,0,.12)),
      repeating-linear-gradient(180deg, #ffffff 0 1px, #f2f5f8 1px 4.5px, #dfe5eb 4.5px 8.5px, #a9b2bc 8.5px 10px); }
  .cur::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 9px; background: linear-gradient(180deg, #ffffff, #d3d9e0 70%, #b7c0c9);
    box-shadow: 0 2px 0 #2f343b, 0 4px 9px rgba(0,0,0,.45); }
  :host([sky="night"]) .cur { filter: brightness(.72); } :host([sky="dusk"]) .cur { filter: brightness(.85); }
  .win.drag .cur { transition: none; }
  .t.mv .cur, .eq i.mv u { transition: none; } /* menet közben a mozgásmodell lépteti képkockánként (cover-motion.js) */
  /* fehér ablakkeret: két szárny, középen osztó (kívülről nincs kilincs); az üvegen finom csillanás – a redőny mögött */
  .fr { position: absolute; inset: 0; border: 7px solid #eef1f4; border-radius: 2px; box-shadow: inset 0 0 0 1px rgba(0,0,0,.18), inset 0 2px 6px rgba(0,0,0,.35);
    background: linear-gradient(118deg, transparent 22%, rgba(255,255,255,.13) 30%, transparent 38%, transparent 58%, rgba(255,255,255,.07) 64%, transparent 70%); }
  .fr::before { content: ""; position: absolute; left: 50%; top: -7px; bottom: -7px; width: 12px; transform: translateX(-50%);
    background: linear-gradient(90deg, #d9dee4, #f4f6f8 40%, #e6eaee); box-shadow: 0 0 2px rgba(0,0,0,.3); }
  :host([sky="night"]) .fr, :host([sky="night"]) .fr::before, :host([sky="night"]) .rv::before, :host([sky="night"]) .rv::after { filter: brightness(.78); }
  /* antracit párkány, szélesebb a kávánál */
  .sill { position: absolute; left: 0; right: 0; bottom: 0; height: 12px; border-radius: 2px 2px 5px 5px;
    background: linear-gradient(180deg, #4b525c, #2c3139 55%, #20242a); box-shadow: inset 0 1px 0 rgba(255,255,255,.2), 0 8px 16px rgba(0,0,0,.45); }
  /* húzás közben az állás buboréka; a kért cél szaggatott vonala, amíg a redőny oda nem ér */
  .bub { position: absolute; right: -2px; top: 0; transform: translate(0, -50%); padding: 6px 12px; border-radius: 999px; font-size: var(--fs-m, 17px); font-weight: 600;
    background: var(--acc); color: #1b1b1b; box-shadow: 0 4px 14px rgba(0,0,0,.45); opacity: 0; pointer-events: none; transition: opacity .15s; }
  .win.drag .bub { opacity: 1; }
  .t.drg .pc b { color: var(--acc); }
  .tg { position: absolute; left: 0; right: 0; top: calc((100 - var(--tg, 0)) * 1%); height: 0; border-top: 2px dashed var(--acc); opacity: 0; transition: opacity .3s, top .3s; pointer-events: none; }
  .tg span { position: absolute; right: 16px; top: -12px; padding: 2px 8px; border-radius: 999px; font-size: var(--fs-xs, 12px); font-weight: 600; background: var(--acc); color: #1b1b1b; }
  .t.tgt .tg { opacity: .95; }
  .hint { position: absolute; left: 50%; top: 52%; transform: translate(-50%, -50%) scale(.96); padding: 8px 14px; border-radius: 999px; white-space: nowrap;
    font-size: var(--fs-s, 14px); font-weight: 500; opacity: 0; pointer-events: none;
    transition: opacity .2s, transform .2s;  border: 0; background: rgba(14,18,25,.85); }
  .win.hi .hint { opacity: 1; transform: translate(-50%, -50%); }
  .t.na .win { cursor: default; }

  @media (prefers-reduced-motion: reduce) {
    .cur, .eq u { transition: none; }
    .cap button.house_button_23, .bb.mv, .cap button.house_button_7 svg, .bb.go .i svg { animation: none; }
  }
  /* keskeny képernyő (telefon): az összegzés gombjai a cím alá */
  @media (max-width: 640px) {
    .hero { padding: 18px; }
    .hr1 { flex-wrap: wrap; gap: 14px; }
    .gb { width: 100%; } .bb { flex: 1; min-width: 0; justify-content: center; }
    .ht h2 { font-size: var(--fs-l, 22px); }
    .hr2 { flex-wrap: wrap; }
    .bb { padding: 0 14px 0 10px; gap: 8px; }
    .win { aspect-ratio: 1.4; }
    /* telefonon két ablak egy sorban (egy oszlopban hat ablak kb. 4 képernyőnyi görgetés volt); a név, alatta az állás */
    .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .t { padding: 12px; }
    .t header { flex-direction: column; gap: 4px; }
    .nm { width: 100%; } .nm b { font-size: var(--fs-s, 15px); }
    .pc { margin-top: 0; } .pc b { font-size: 26px; }
    .grid .win { aspect-ratio: 1.06; margin: 10px 0 12px; }
    .grid .cap { height: 44px; }
    .hint { font-size: var(--fs-xs, 12px); padding: 6px 10px; }
    /* páratlan számú szobánál az utolsó nem marad egyedül a sor felén: kitölti a sort, bal oldalt a név, az állás és a gombok jobbra az ablak (ugyanakkora, mint a szomszéd soroké) */
    .grid > .t:last-child:nth-child(odd) { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto;
      column-gap: 12px; align-items: start; }
    .grid > .t:last-child:nth-child(odd) header { grid-column: 1; grid-row: 1; }
    .grid > .t:last-child:nth-child(odd) .win { grid-column: 2; grid-row: 1 / 3; margin: 0; }
    .grid > .t:last-child:nth-child(odd) .cap { grid-column: 1; grid-row: 2; align-self: end; }
  }
  /* kinézet Az üvegpanelek (összegzés, csempék, szintsáv) maradnak, a belső elemek keret nélküliek: a ▲ ■ ▼ három külön nagy emelt gomb (mint a szobaablak redőny-blokkjában), végálláson csak a nyíl halvány; mozgás közben a stop árnyalt + gyűrű (a lüktető háttér helyett, a háttér nem animál) a menetirány nyila úszik tovább. Szakaszcímek a halk címke-tokennel; a Mind fel / Mind le nagy emelt kapszula. */
  ${HOST_TOKENS_CSS}
  .glass, .hero, .t, .fh { border-color: var(--d-line); }
  .ht p, .fh .fs { font-size: 13px; color: var(--d-t2); }
  /* végálláson (tiltva) csak a nyíl halvány, mint a szoba- és szintgomboknál és a dokkban – nem az egész gomb */
  .bb:disabled .i { opacity: .3; }
  .bb.mv { animation: none; background: rgba(var(--d-cover), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-cover), .5); }
  .fh h3 { color: var(--d-t2); } /* a szintsáv nappal is olvasható maradjon */
  .chip.au.on { color: #fff; background: rgba(var(--d-ok), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-ok), .38); }
  .mk.at { box-shadow: inset 0 0 0 1px rgba(var(--d-light), .45), 0 0 0 3px rgba(255,255,255,.85), 0 0 14px rgba(255,255,255,.45); }
  .mk.past em, .hrs { color: var(--d-t3); }
  .pc span { color: var(--d-t3); }
  .t.mv { border-color: var(--d-line); background: linear-gradient(rgba(var(--d-cover), .12), rgba(var(--d-cover), .12)), var(--house-card-bg, rgba(16,20,28,.55));
    box-shadow: var(--d-hl), inset 0 0 0 1px rgba(var(--d-cover), .38); }
  /* osztott kapszula helyett külön gombok */
  .cap button:disabled { opacity: 1; background: var(--d-raised); }
  .cap button:disabled svg { opacity: .3; }
  .cap button.house_button_23 { animation: none; background: rgba(var(--d-cover), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-cover), .5); }
  `;

defineElement("house-covers-card", HouseCoversCard, { name: "Redőnyök (Nappali)", description: "A Redőnyök oldal: összegzés, menetrend, szintenként élethű, húzható ablakok" });
