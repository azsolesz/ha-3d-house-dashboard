// Redőny (house-3d-view): a szoba ablakának redőnyvezérlője (csúszka, fel / stop / le) és a mozgásirány jelzése.
import { coverMotion } from "../common/cover-motion.js";
// ha a csúszkát elhúzzák, a gomb ne ugorjon vissza, amikor a redőny elindul, hanem máshogy jelezzük a mozgást: a csúszka GOMBJA a cél
// (a húzott érték / coverMotion().target), a sáv KITÖLTÉSE (--p) a redőny valódi helye; menet közben a százalék „45% → 30%”

// a redőny állapotszava és ikonja az állásból (p: 0 = lent … 100 = fent; mv: "up" / "dn" / "" – mozog-e)
export const coverWord = (p, mv = "") => (mv === "up" ? "Nyílik" : mv === "dn" ? "Záródik" : p <= 0 ? "Zárva" : p >= 100 ? "Nyitva" : "Félig");
export const coverIcon = (p) => (p <= 0 ? "mdi:window-shutter" : p >= 100 ? "mdi:window-shutter-open" : "mdi:blinds-horizontal");

// Önálló rész: a saját állapotát (a felületen kért célok, a mozgás-feliratkozás) csak ő látja; a host (house-view.js _covers) adja: hass,
// késleltetett hívás, újrarajzolás, az ablakréteg. Nyilvános: html, live, target, setPending, dispose.
/** @typedef {Pick<import("./kits.js").BaseKit, "hass" | "later" | "update"> & { layer: () => HTMLElement|null }} CoversHost */
export class Covers {
  /** @param {CoversHost} host */
  constructor(host) {
    this._host = host;
    this._pend = {}; // redőny → a csúszkán kért érték ({ v, at }), amíg a redőny el nem indul felé
    this._timer = null; // a mozgásirány lejáratakor újrarajzol
    this._liveOff = null; // a közös rAF-hurok feliratkozásának bontója
    this._wasMoving = {};
  }

  // a csúszkán most kért cél (popups.js): a gomb ezen marad, amíg a redőny el nem indul felé (legfeljebb 4 mp)
  setPending(e, v) { this._pend[e] = { v, at: Date.now() }; }

  // a nézet leválásakor a képkockánkénti frissítés leáll
  dispose() { this._liveOff?.(); this._liveOff = null; }

  // redőny mozgásiránya (mint a house-covers-card): a cover állapota; koppintás után 4 mp-ig a kért irány; különben a sensor.<név>_moving
  // váltása után 30 mp-ig, hacsak nincs végállásban, vagy azóta a Stop gombbal megállították. Lejáratkor újrarajzol
  _motion(e, p) {
    const H = this._host, h = H.hass(), s = h.states[e];
    if (!s || s.state === "unavailable" || s.state === "unknown") return ""; // az ismeretlen állapot sem mozgás
    if (s.state === "opening") return "up";
    if (s.state === "closing") return "dn";
    // a közös mozgásmodell szerint még csúszik (a parancs után a moving jel előtt, és a végén, amíg a rajz be nem ér)
    const md = coverMotion().moving(e) && coverMotion().dir(e);
    if (md || this._pend[e]) { this.live(); if (md) return md; }
    const pos = s.attributes.current_position ?? (s.state === "closed" ? 0 : 100), now = Date.now();
    const end = (d) => (d === "up" && pos >= 100) || (d === "dn" && pos <= 0);
    const re = (at) => { clearTimeout(this._timer); this._timer = H.later(() => H.update(), Math.max(50, Math.min(at - now + 50, 3000))); };
    const t = p?._coverTap;
    if (t && now - t.at < 4000 && !end(t.d)) { re(t.at + 4000); return t.d; }
    const ms = h.states[e.replace(/^cover\./, "sensor.") + "_moving"], d = ms?.state === "forward" ? "up" : ms?.state === "reverse" ? "dn" : "";
    if (!d) return "";
    const lc = Date.parse(ms.last_changed);
    if (!(now - lc < 30000) || (p?._coverStopAt || 0) > lc || end(d)) return "";
    re(lc + 30000);
    return d;
  }

  // menet közben képkockánként frissül a redőnyblokk(ok) csúszkája, százaléka, szava és ikonja a modell szerint (a teljes újrarajzolás nélkül);
  // húzás közben a csúszkához nem nyúl. A közös rAF-hurok magától leáll, ha semmi nem mozog. Ha egy redőny megáll, egyszer teljes újrarajzolás jön:
  // a fejléc összképe, a Fel / Le tiltása és a Stop kiemelése addig a menet közbeni állapotot mutatta (akár 20 mp-ig)
  live() {
    if (this._liveOff) return;
    const cm = coverMotion(), was = this._wasMoving;
    this._liveOff = cm.onFrame(() => {
      let stopped = false;
      for (const b of /** @type {any} */ (this._host.layer()?.querySelectorAll(".rp-cv[data-cover]") || [])) {
        const e = b.dataset.cover, q = cm.pos(e);
        if (typeof q !== "number") continue;
        const p = Math.round(q), mv = cm.moving(e) ? cm.dir(e) : "", rg = b.querySelector(".rp-range"), tg = this.target(e);
        if (was[e] && !mv) stopped = true;
        was[e] = !!mv;
        if (rg && !rg.closest(".rs")?._dragging) { if (+rg.value !== tg) rg.value = tg; if (rg.style.getPropertyValue("--p") !== `${p}%`) rg.style.setProperty("--p", `${p}%`); }
        const pc = b.querySelector(".pc"), t = b.querySelector(".cv-t .t"), ic = b.querySelector(".rp-ico.cv ha-icon");
        const pct = Math.abs(tg - p) > 1 ? `${p}% → ${tg}%` : `${p}%`;
        if (pc && !rg?.closest(".rs")?._dragging && pc.textContent !== pct) pc.textContent = pct;
        if (t) { const w = coverWord(p, mv); if (t.textContent !== w) t.textContent = w; }
        if (ic && !b.classList.contains("na")) { const i = coverIcon(p); if (ic.getAttribute("icon") !== i) ic.setAttribute("icon", i); }
      }
      if (stopped) this._host.later(() => this._host.update(), 0);
    });
  }

  // a csúszka gombjának értéke: a felületen most kért cél (amíg a redőny el nem indul felé, legfeljebb 4 mp), különben a modell célja
  target(e) {
    const pd = this._pend[e], cm = coverMotion(), t = cm.target(e);
    if (pd && Date.now() - pd.at < 4000 && Math.abs((t ?? -1) - pd.v) > 1) return pd.v;
    if (pd) delete this._pend[e];
    return Math.round(t ?? cm.pos(e) ?? 0);
  }

  html(r, pop) {
    const hass = this._host.hass(), s = hass.states[r.cover];
    if (!s) return "";
    // elérhetetlen / ismeretlen állapotú redőny (Zigbee- / wifi-kiesés): „Nem elérhető”, a csúszka és mindhárom gomb tiltva – különben pozíció
    // nélkül 100 %-nak, „Nyitva”-nak venné, a Stop és a Le gomb aktív lenne (mint a Redőnyök oldalon: covers-card.js)
    const na = s.state === "unavailable" || s.state === "unknown";
    // a megjelenített állás a közös mozgásmodellből (common/cover-motion.js): a parancskor nem ugrik a célra, menet közben folyamatosan csúszik (a
    // live frissíti képkockánként a csúszkát, a százalékot, a szót és az ikont)
    const cm = coverMotion();
    cm.ingest(hass, [r.cover]);
    const pos = s.attributes.current_position, hasPos = typeof pos === "number";
    const mp = cm.pos(r.cover), p = hasPos ? Math.round(typeof mp === "number" ? mp : pos) : s.state === "closed" ? 0 : 100;
    const mv = na ? "" : this._motion(r.cover, pop), moving = !!mv;
    const off = (dis) => (na || dis ? "disabled" : "");
    // állapotszó + százalék külön sorban, az ikon az állást mutatja (fent / félig / lent); végálláson a gomb tiltva marad (a stílus ilyenkor
    // csak a nyilat halványítja)
    return `<div class="rs-t">Redőny</div><div class="rp-blk rp-cv${na ? " na" : ""}" data-cover="${r.cover}"><div class="rp-cv-row cvr">
      <div class="rp-ico cv"><ha-icon icon="${na ? "mdi:window-shutter-alert" : coverIcon(p)}"></ha-icon></div>
      <div class="cv-t"><b class="t">${na ? "Nem elérhető" : coverWord(p, mv)}</b><small class="pc">${na || !hasPos ? "" : Math.abs(this.target(r.cover) - p) > 1 ? `${p}% → ${this.target(r.cover)}%` : `${p}%`}</small></div>${hasPos
        ? `<input class="rp-range" type="range" min="0" max="100" value="${this.target(r.cover)}" style="--p:${p}%" aria-label="Redőny pozíció" ${off(false)}>` : ""}</div>
      <div class="rp-ctl">
        <button class="rp-btn${mv === "up" ? " mvu" : ""}" data-cv="open_cover" title="Fel" ${off(p >= 100 && !moving)}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
        <button class="rp-btn${moving ? " mv" : ""}" data-cv="stop_cover" title="Stop" ${off(false)}><ha-icon icon="mdi:stop"></ha-icon></button>
        <button class="rp-btn${mv === "dn" ? " mvd" : ""}" data-cv="close_cover" title="Le" ${off(p <= 0 && !moving)}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
      </div></div>`;
  }
}
