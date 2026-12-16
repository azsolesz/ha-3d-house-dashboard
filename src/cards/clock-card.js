import { HouseCard } from "../common/core/card.js";
import { defineElement, sunInfo } from "../common/ha-compat.js";
import { nameDayOf } from "../common/name-days.js";
import { hmPad as hm } from "../common/core/format.js";
import { E } from "../common/model/entities.js";

// =====================================================================================================================
// house-clock-card – az óra-blokk saját komponensként: óra, alatta a napvonal (napkelte – a nap helye – napnyugta),
// dátum, névnap. A kidolgozás a 2026-os dizájn szerinti:
//   - vékony számok, a kettőspont két fénylő arany pötty
//   - a napvonal vastagabb sáv, a megtett rész halványból aranyba fut, a végén a „nap”; éjjel üres karika a vonal elején,
//     a következő napkelte és napnyugta időpontjával
//   - a dátum nagybetűs, pontosan az óra szélességét tölti ki (a betűköz igazodik), a nap neve félkövér
//   - a névnap arany, középen
// Az első és az utolsó számjegy üres oldalsávját (a betűtípus „bearing”-jét) levágjuk, hogy a látható szám a blokk szélén kezdődjön.
// Beállítás: { type: custom:house-clock-card, sun?: "sun.sun", name_day?: true }
//   A méret a --house-clock-size változóból jön (alap: --fs-clock, 144 px); a `compact` attribútum (telefon) a kis, olvasható méreteket adja.
// Újramérés (fit): percenként, a compact attribútum váltásakor és betűtípus betöltésekor.
// =====================================================================================================================

const WEEKDAYS = ["vasárnap", "hétfő", "kedd", "szerda", "csütörtök", "péntek", "szombat"];
const pad = (n) => String(n).padStart(2, "0");
const TIME_WEIGHT = 200;
const DATE_SPACING = [0.04, 0.24]; // a dátum betűköze (em): ezen a sávon belül igazodik az óra szélességéhez

export class HouseClockCard extends HouseCard {
  setConfig(c) {
    this._c = { sun: E.sun, name_day: true, ...(c || {}) };
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._built = false;
    this._key = this._dh = null; // az újraépített blokkban a dátum sora is üres
    if (this.isConnected) this._render();
  }

  set hass(h) {
    this._hass = h;
    this._render();
  }

  getCardSize() { return 3; }

  static get observedAttributes() { return ["compact"]; }

  attributeChangedCallback() { this.fit(); }

  connectedCallback() {
    super.connectedCallback();
    if (!this._c) this.setConfig({}); // beállítás nélkül (a keret beépített órájaként) is működik
    this._render();
    // a perc váltását saját ütem figyeli (a rajz csak akkor íródik újra, ha a perc vagy a nap adata változott)
    this._tick = setInterval(() => this._render(), 1000);
    // az Inter betöltése után a szélességek változnak – a később betöltődő betűre is (loadingdone; a ready már teljesülhetett)
    document.fonts?.ready.then(() => this.fit());
    document.fonts?.addEventListener?.("loadingdone", (this._onFonts ||= () => { this._rightTrim = null; this.fit(); }));
  }

  disconnectedCallback() { super.disconnectedCallback(); clearInterval(this._tick); document.fonts?.removeEventListener?.("loadingdone", this._onFonts); }

  _build() {
    this._built = true;
    this.shadowRoot.innerHTML = `<style>
      :host { display: inline-block; color: #fff; font-family: var(--house-font, inherit); font-variant-numeric: tabular-nums; font-feature-settings: "tnum", "cv11"; }
      .clock { display: inline-flex; flex-direction: column; align-items: stretch; line-height: 1; text-shadow: 0 1px 8px rgba(0,0,0,.45);
        --gold: var(--c-accent, #e6c27a); --size: var(--house-clock-size, var(--fs-clock, 144px)); }
      /* a sorok nem szélesítik a blokkot: a szélességet az óra adja */
      .sun, .dt, .nn { width: 0; min-width: 100%; box-sizing: border-box; }
      .tm { display: flex; align-items: center; height: var(--size); font-size: var(--size); font-weight: ${TIME_WEIGHT}; letter-spacing: -.02em; white-space: nowrap; }
      .cn { display: flex; flex-direction: column; gap: .22em; margin: 0 .1em 0 .09em; }
      .cn i { width: .1em; height: .1em; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #f6dca0, var(--gold) 60%, #c9a45c);
        box-shadow: 0 0 .09em rgba(230,194,122,.55); }
      /* napvonal */
      .sun { display: flex; align-items: center; gap: 12px; margin-top: 8px; padding: 0 var(--inset); font-size: 19px; font-weight: 500; letter-spacing: .02em; color: rgba(255,255,255,.92); }
      .sun[hidden] { display: none; }
      .ln { position: relative; flex: 1; min-width: 0; height: 3px; margin: 0 4px; border-radius: 2px;
        background: rgba(255,255,255,.22); } /* A vékony sáv a felirat alatt is elfér. */
      .dn { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; background: linear-gradient(90deg, rgba(230,194,122,.35), #f0cf8a); }
      .pt { position: absolute; top: 50%; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; text-shadow: none;
        background: radial-gradient(circle at 35% 30%, #fff1c9, #f2c868 65%, #dfa94a); box-shadow: 0 0 0 4px rgba(240,200,110,.2), 0 0 16px rgba(240,200,110,.8); }
      .sun.night .dn { display: none; }
      .sun.night .pt { width: 12px; height: 12px; margin: -6px 0 0 -6px; background: transparent; border: 1.5px solid rgba(255,255,255,.8); box-sizing: border-box; box-shadow: none; }
      /* dátum: nagybetűs, a betűközt a fit() állítja, hogy a sor az óra szélességét töltse ki */
      .dt { margin-top: 9px; padding: 0 var(--inset); font-size: 25px; font-weight: 400; text-transform: uppercase; white-space: nowrap; text-align: center; color: rgba(255,255,255,.95); }
      .dt b { font-weight: 600; }
      .dt > span { display: inline-block; }
      .nn { margin-top: 7px; font-size: 21px; font-weight: 500; letter-spacing: .02em; text-align: center; white-space: nowrap; color: #ecca85; }
      .nn:empty { display: none; }
      .clock { --inset: 18px; }
      /* telefon: kis, olvasható méretek */
      :host([compact]) .clock { --size: var(--house-clock-size, 60px); --inset: 4px; }
      :host([compact]) .tm { letter-spacing: -.015em; }
      :host([compact]) .sun { gap: 6px; margin-top: 6px; font-size: 12px; }
      :host([compact]) .ln { height: 2px; margin: 0 2px; }
      :host([compact]) .pt { width: 11px; height: 11px; margin: -5.5px 0 0 -5.5px; box-shadow: 0 0 0 3px rgba(240,200,110,.2), 0 0 10px rgba(240,200,110,.8); }
      :host([compact]) .dt { margin-top: 6px; font-size: 12px; }
      :host([compact]) .nn { margin-top: 4px; font-size: 14px; }
    </style><div class="clock"><div class="tm"><span class="h"></span><span class="cn"><i></i><i></i></span><span class="m"></span></div>
      <div class="sun" hidden><span class="a"></span><div class="ln"><i class="dn"></i><b class="pt"></b></div><span class="b"></span></div>
      <div class="dt"><span></span></div><div class="nn"></div></div>`;
  }

  _render() {
    if (!this._c || !this.isConnected) return;
    if (!this._built) this._build();
    const d = new Date(), sun = sunInfo(this._hass, this._c.sun);
    const key = `${d.getHours()}:${d.getMinutes()}|${d.getDate()}|${sun.up}|${sun.nextRising}|${sun.nextSetting}`;
    if (this._key === key) return;
    this._key = key;
    const $ = (s) => this.shadowRoot.querySelector(s);
    $(".h").textContent = pad(d.getHours());
    $(".m").textContent = pad(d.getMinutes());
    const dh = `${d.toLocaleDateString("hu-HU", { month: "long", day: "2-digit" })}, <b>${WEEKDAYS[d.getDay()]}</b>`;
    if (this._dh !== dh) { this._dh = dh; $(".dt > span").innerHTML = dh; }
    $(".nn").textContent = this._c.name_day ? nameDayOf(d) : "";
    this._sunLine(sun, d);
    this.fit();
  }

  // nappal a ma reggeli napkeltétől a napnyugtáig a nap helye; éjjel a következő napkelte és napnyugta, a karika a vonal elején
  _sunLine(sun, d) {
    const el = this.shadowRoot.querySelector(".sun");
    const rise = new Date(sun?.nextRising), set = new Date(sun?.nextSetting);
    el.hidden = !(rise.getTime() && set.getTime());
    if (el.hidden) return;
    const day = !!sun.up, from = day ? new Date(rise.getTime() - 864e5) : rise;
    const done = day ? Math.min(1, Math.max(0, (d - from) / (set - from))) : 0, p = `${(done * 100).toFixed(1)}%`;
    el.classList.toggle("night", !day);
    el.querySelector(".a").textContent = hm(from);
    el.querySelector(".b").textContent = hm(set);
    el.querySelector(".dn").style.width = p;
    el.querySelector(".pt").style.left = p;
  }

  // újramérés: a számjegyek oldalsávjának levágása, majd a dátum betűköze (és ha kell, mérete) az óra szélességéhez
  fit() {
    if (!this._built) return;
    const tm = this.shadowRoot.querySelector(".tm"), dt = this.shadowRoot.querySelector(".dt"), tx = dt.firstElementChild;
    try {
      const cs = getComputedStyle(tm), ctx = (this._ctx ||= document.createElement("canvas").getContext("2d"));
      ctx.font = `${TIME_WEIGHT} ${cs.fontSize} ${cs.fontFamily}`;
      const first = ctx.measureText(tm.querySelector(".h").textContent[0] || "0");
      // a jobb vágás állandó – a számjegyek közül a legkevesebbet vágóé (betűtípusonként egyszer mérve). Eddig az utolsó számjegytől
      // függött: az óra szélessége percenként változott, és a keret teljes elrendezése (a fejléc ResizeObservere) percenként újraszámolódott
      if (this._rightTrim?.font !== ctx.font) this._rightTrim = { font: ctx.font, v: Math.max(...[..."0123456789"].map((ch) => { const m = ctx.measureText(ch); return m.actualBoundingBoxRight - m.width; })) };
      tm.style.marginLeft = `${first.actualBoundingBoxLeft.toFixed(1)}px`;
      tm.style.marginRight = `${(this._rightTrim.v - (parseFloat(cs.letterSpacing) || 0)).toFixed(1)}px`;
    } catch (e) { /* mérés nélkül a betű saját sávjával */ }
    if (!tx.textContent) return;
    dt.style.fontSize = "";
    tx.style.letterSpacing = "0px";
    tx.style.marginRight = "";
    const cs = getComputedStyle(dt), fs = parseFloat(cs.fontSize);
    const room = dt.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), chars = [...tx.textContent].length;
    let width = tx.getBoundingClientRect().width;
    if (!room || !width || chars < 2) return;
    if (width + DATE_SPACING[0] * fs * (chars - 1) > room) { // a legkisebb betűközzel sem fér ki: a betű arányosan kisebb
      const k = room / (width + DATE_SPACING[0] * fs * (chars - 1)), size = Math.floor(fs * k * 10) / 10;
      dt.style.fontSize = `${size}px`;
      width *= size / fs;
    }
    const size = parseFloat(getComputedStyle(dt).fontSize);
    const gap = Math.max(DATE_SPACING[0] * size, Math.min(DATE_SPACING[1] * size, (room - width) / (chars - 1)));
    tx.style.letterSpacing = `${gap.toFixed(2)}px`;
    tx.style.marginRight = `${(-gap).toFixed(2)}px`; // a záró betűköz ne tolja el a közepet
  }
}
defineElement("house-clock-card", HouseClockCard, { name: "Óra (Nappali)", description: "Óra, napvonal, dátum, névnap" });
