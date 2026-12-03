import { HouseCard } from "../common/core/card.js";
import { escapeHtml, agoText, minutesSince } from "../common/core/format.js";
import { defineElement, moreInfo, callService } from "../common/ha-compat.js";
import { shake, pop, bindTapFx, FX_CSS } from "../common/animations.js";
import { PANEL_CSS } from "../common/glass.js";
import { adoptSharedStyles, iconOnCss } from "../common/design.js";

// =====================================================================================================================
// house-zigbee-card – Zigbee hálózat az Eszközök oldalra: bridge állapota, eszközszám, offline eszközök, a leggyengébb jelű (LQI) és a
// régóta nem jelentkező eszközök, párosítás gomb. Adat: a Zigbee2MQTT eszközei a HA eszköz-regiszteréből (a bridge „via” eszközei), azok
// *_linkquality és *_last_seen szenzorai (recorder nélkül). Csak akkor rajzol újra, ha ezek közül valami változott. Beállítás: { type:
// custom:house-zigbee-card, bridge?: binary_sensor.house_connectivity, permit_join?, version?, update?,
//   weak?: 5 (ennyi leggyengébb), lqi_warn?: 50, silent_h?: 25 (ennyi óra csend után „néma”) }
// =====================================================================================================================
export class HouseZigbeeCard extends HouseCard {
  setConfig(c) {
    this._c = { bridge: "binary_sensor.house_connectivity", permit_join: "switch.house_switch_22",
      version: "sensor.house_sensor_19", update: "update.house_update", weak: 5, lqi_warn: 50, silent_h: 25, ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      ha-card { padding: 12px; box-sizing: border-box; color: var(--primary-text-color, #eef1f5); background: var(--house-card-bg, rgba(16,20,28,.55));
        border: 1px solid var(--house-line, rgba(255,255,255,.09)); border-radius: var(--house-radius, 28px); box-shadow: var(--house-shadow, none);
        -webkit-backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); backdrop-filter: var(--house-blur, blur(16px) saturate(160%));
        font-variant-numeric: tabular-nums; }
      .hd { display: flex; align-items: center; }
      .st { display: grid; grid-template-columns: repeat(4, 1fr); }
      .t { min-width: 0;  padding: 12px 14px; }
      .t small { display: block; }
      .t b { display: flex; align-items: center; gap: 6px; margin-top: 4px; white-space: nowrap;  font-size: 26px; font-weight: 300; letter-spacing: -.02em; }
      .t b i { width: 9px; height: 9px; border-radius: 50%; flex: none;  box-shadow: 0 0 0 3px rgba(var(--d-ok), .2); background: rgb(var(--d-ok)); }
      .t b i.off {  box-shadow: 0 0 0 3px rgba(var(--d-crit), .2); background: rgb(var(--d-crit)); }
      .t .sub { display: block; margin-top: 2px; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;  color: var(--d-t3); }
      .t .sub.up {  color: rgb(var(--d-accent)); }
      .t.bad b { color: #ef6b5e; } .t.warn b { color: #f2b84b; }
      .cols { display: grid; grid-template-columns: 1fr 1fr; margin-top: 8px; }
      .l { min-width: 0;  padding: 12px 14px 6px; }
      .lt { margin-bottom: 4px; }
      .r { display: grid; grid-template-columns: minmax(0, 1fr) 72px 34px; align-items: center; gap: 10px; height: 34px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      .r.two { grid-template-columns: minmax(0, 1fr) auto; }
      /* a sorok (koppintásra az eszköz ablaka) egymás alatt rés nélkül állnak, kiterjesztés nem fér el – a sor 34 → 40 px magas */
      .r { height: 40px;  margin: 0 -8px; padding: 0 8px; border-radius: var(--d-r-inner); transition: background .15s; }
      .r span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
      .r em { font-style: normal; font-size: 13px; text-align: right; white-space: nowrap;  color: var(--d-t2); }
      .r em.bad {  color: rgb(var(--d-crit)); }
      .bar { height: 6px; border-radius: 3px; overflow: hidden;  background: var(--d-track); }
      .bar i { display: block; height: 100%; border-radius: 3px; background: var(--b, #8cc59a); }
      .ok { display: flex; align-items: center; gap: 8px; height: 34px; --mdc-icon-size: 18px;  font-size: 13px; color: var(--d-t2); }
      .ok ha-icon {  color: rgb(var(--d-ok)); }
      .pj { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 44px; border-radius: 999px; cursor: pointer;
        color: #eef1f5; font: inherit; font-weight: 500;
        --mdc-icon-size: 18px; -webkit-tap-highlight-color: transparent; transition: transform .12s, background .2s, border-color .2s;  margin-top: 10px; border: 0; background: var(--d-raised); font-size: 15px; }
      .pj:active { transform: scale(.98);  background: var(--d-pressed); }
      .pj.on ha-icon {  color: rgb(var(--d-accent)); }
      @keyframes pjp { 0%, 100% { box-shadow: 0 0 0 0 rgba(230,194,122,.0); } 50% { box-shadow: 0 0 14px 0 rgba(230,194,122,.35); } }
      @media (prefers-reduced-motion: reduce) { }
      @media (max-width: 700px) { .st { grid-template-columns: repeat(2, 1fr); } .cols { grid-template-columns: 1fr; } }
      /* koppintás-hullám (közös bindTapFx) a párosítás gombján és a sorokon – a hullám rétegének pozicionált szülő kell */
      ${FX_CSS}
      .r, .pj { position: relative; }
      /* kinézet: a négy szám és a két lista keret nélküli, halvány csempe; a címkék a halk szakaszcímek; a párosítás gombja emelt kapszula, aktívan arany kitöltés + belső gyűrű (a végtelen lüktetés helyett egyszeri felpattanás) */
      ${PANEL_CSS}
      .st, .cols { gap: 10px; }
      .t, .l { border: 0; background: var(--d-surface); border-radius: var(--d-r-block); }
      .t small, .lt { font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track);
        text-transform: uppercase; color: var(--d-t3); }
      .t.bad { background: rgba(var(--d-crit), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-crit), .38); }
      .t.warn { background: rgba(var(--d-warn), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-warn), .38); }
      .r:active { background: var(--d-pressed); }
      .r em.warn { color: rgb(var(--d-warn)); }
      .pj.on { animation: none; background: rgba(var(--d-accent), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); }
      ${iconOnCss(".pj.on", ["access-point"])}
      ${iconOnCss(":host", ["check-circle"])}
    </style><ha-card><div class="hd"><ha-icon icon="mdi:zigbee"></ha-icon>Zigbee hálózat</div><div class="bd"></div></ha-card>`;
    const r = this.shadowRoot;
    // a sorokon (data-mv a rajzban) csak a hullám fut, a gomb-rugózás nem – egy teljes szélességű soron túl nagy mozdulat
    bindTapFx(r, ".pj, .r");
    r.querySelector(".bd").addEventListener("click", (e) => {
      // a közös hívón át (common/ha-compat: callService) – a HA hibájánál a gomb megrázkódik
      const pj = e.target.closest(".pj");
      if (pj) { callService(this._hass, "switch", "toggle", { entity_id: this._c.permit_join }, undefined, () => shake(pj.isConnected ? pj : null)); return; }
      const row = e.target.closest("[data-e]");
      if (row) moreInfo(this, row.dataset.e);
    });
    this._key = null; this._html = null;
  }

  set hass(h) {
    this._hass = h;
    // a Zigbee eszközök és szenzoraik listája csak a regiszter változásakor épül újra
    if (this._entityRegistry !== h.entities || this._deviceRegistry !== h.devices) { this._entityRegistry = h.entities; this._deviceRegistry = h.devices; this._index(); }
    const ids = [this._c.bridge, this._c.permit_join, this._c.version, this._c.update, ...this._ids];
    const key = ids.map((e) => h.states[e]?.state).join("|") + "|" + Math.floor(Date.now() / 600000); // 10 percenként a „mióta” szöveg miatt
    if (key === this._key) return;
    this._key = key;
    this._render();
  }

  getCardSize() { return 6; }

  _index() {
    const h = this._hass, ents = Object.values(h.entities || {}), bridgeDev = h.entities?.[this._c.bridge]?.device_id;
    const byDev = {};
    for (const e of ents) if (e.device_id) (byDev[e.device_id] ||= []).push(e.entity_id);
    this._devs = Object.values(h.devices || {})
      .filter((d) => d.id !== bridgeDev && (d.via_device_id === bridgeDev || (d.identifiers || []).some((i) => String(i[1]).startsWith("zigbee2mqtt_0x"))))
      .map((d) => {
        const es = byDev[d.id] || [];
        // av: az elérhetőség jelzője – a Z2M elérhetőségnél az eszköz minden entitása egyszerre lesz unavailable, egy elég
        const lqi = es.find((e) => e.endsWith("_linkquality"));
        return { name: d.name_by_user || d.name || d.id, av: h.states[lqi] ? lqi : es.find((e) => h.states[e]), lqi, seen: es.find((e) => e.endsWith("_last_seen")) };
      }).filter((d) => d.av);
    // újrarajzolás csak ezekre (a last_seen minden üzenetnél változik – a „néma” eszközökhöz elég a 10 perces frissítés)
    this._ids = this._devs.flatMap((d) => [d.av, d.lqi]).filter(Boolean);
  }

  _render() {
    const h = this._hass, c = this._c, st = (e) => h.states[e];
    const online = st(c.bridge)?.state === "on", ver = st(c.version)?.state, upd = st(c.update)?.state === "on", pj = st(c.permit_join)?.state === "on";
    const now = Date.now(), silentMs = c.silent_h * 3600000;
    const devs = this._devs.map((d) => {
      const off = st(d.av)?.state === "unavailable";
      const q = parseFloat(st(d.lqi)?.state), t = Date.parse(st(d.seen)?.state);
      return { ...d, off, q: isFinite(q) ? q : null, t: isFinite(t) ? t : null };
    });
    const offl = devs.filter((d) => d.off);
    const silent = devs.filter((d) => !d.off && d.t != null && now - d.t > silentMs).sort((a, b) => a.t - b.t);
    const weakAll = devs.filter((d) => !d.off && d.q != null).sort((a, b) => a.q - b.q);
    const weakN = weakAll.filter((d) => d.q < c.lqi_warn).length;
    const ago = (t) => agoText(minutesSince(t, now));
    const col = (q) => (q < c.lqi_warn ? "#ef6b5e" : q < 100 ? "#f2b84b" : "#8cc59a");
    const tile = (cls, label, val, sub) => `<div class="t ${cls}"><small>${label}</small><b>${val}</b>${sub || ""}</div>`;
    const weak = weakAll.slice(0, c.weak).map((d) => `<div class="r" data-e="${d.lqi}" data-mv><span>${escapeHtml(d.name)}</span>` +
      `<div class="bar"><i style="width:${Math.max(4, Math.min(100, (d.q / 255) * 100)).toFixed(0)}%;--b:${col(d.q)}"></i></div><em>${d.q}</em></div>`).join("");
    const att = [...offl.map((d) => `<div class="r two" data-e="${d.av}" data-mv><span>${escapeHtml(d.name)}</span><em class="bad">offline</em></div>`),
      ...silent.map((d) => `<div class="r two" data-e="${d.seen}" data-mv><span>${escapeHtml(d.name)}</span><em class="warn">${ago(d.t)}</em></div>`)].slice(0, c.weak).join("");
    const wasOn = this._pjOn; this._pjOn = pj;
    // csak akkor íródik újra, ha a látható tartalom változott – a kulcsban minden eszköz LQI-je benne van (pár mp-enként változik), a teljes
    // újraépítés elnyelhetné a koppintást is (a sor a lenyomás és a felengedés között kicserélődött)
    const html =
      `<div class="st">` +
      tile("", "Bridge", `<i class="${online ? "" : "off"}"></i>${online ? "Online" : "Offline"}`,
        ver && ver !== "unavailable" && ver !== "unknown" ? `<span class="sub${upd ? " up" : ""}">${upd ? "Frissítés elérhető" : `v${escapeHtml(ver)}`}</span>` : "") +
      tile("", "Eszközök", devs.length) +
      tile(offl.length ? "bad" : "", "Offline", offl.length) +
      tile(weakN ? "warn" : "", "Gyenge jel", weakN, `<span class="sub">LQI &lt; ${c.lqi_warn}</span>`) +
      `</div><div class="cols">` +
      `<div class="l"><div class="lt">Leggyengébb jel</div>${weak || `<div class="ok">Nincs jelerősség-adat</div>`}</div>` +
      `<div class="l"><div class="lt">Figyelmet kér</div>${att || `<div class="ok"><ha-icon icon="mdi:check-circle"></ha-icon>Minden eszköz rendben jelentkezik</div>`}</div>` +
      `</div><button class="pj${pj ? " on" : ""}"><ha-icon icon="${pj ? "mdi:access-point" : "mdi:access-point-plus"}"></ha-icon>` +
      `${pj ? "Párosítás aktív · koppints a leállításhoz" : "Új eszköz párosítása"}</button>`;
    if (html !== this._html) { this._html = html; this.shadowRoot.querySelector(".bd").innerHTML = html; }
    // a párosítás nem lüktet végtelenül – bekapcsoláskor egyszer felpattan (common/animations.js)
    if (pj && wasOn === false) pop(this.shadowRoot.querySelector(".pj"));
  }
}
defineElement("house-zigbee-card", HouseZigbeeCard, { name: "Zigbee hálózat (Nappali)", description: "Zigbee2MQTT bridge, offline és gyenge jelű eszközök, párosítás" });
