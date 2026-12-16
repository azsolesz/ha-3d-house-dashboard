import { HouseCard } from "../common/core/card.js";
import { escapeHtml, agoText, minutesSince, offsetText } from "../common/core/format.js";
import { defineElement, fmtState, callService } from "../common/ha-compat.js";
import { openMenu, closeMenu } from "../common/menu.js";
import * as fx from "../common/animations.js";
import { PANEL_CSS } from "../common/glass.js";
import { adoptSharedStyles, iconOnCss } from "../common/design.js";

// =====================================================================================================================
// house-settings-card – a Beállítások oldal blokkjai (Kijelző, Automatizmusok), az Eszközök oldal kártyáinak stílusában.
// A sorok szerkezete egyszer épül fel; állapotváltozáskor csak az érintett sor frissül (a húzott csúszkát nem írja felül).
// Beállítás: { type: custom:house-settings-card, title, icon, rows: [
//   { type: head, name }                                       – alcím
//   { e: switch.* | automation.* | input_boolean.*, name, sub?, icon }   – kapcsoló (automatizmusnál: „utoljára …” is)
//   { e: number.* | input_number.*, type: slider, name, sub?, icon, pct?: true, unit? } – csúszka (pct: a 0…max értéket %-ban mutatja)
//   { e: input_datetime.*, type: time, name, sub?, icon }      – időpont (óó:pp)
//   csúszkán fmt: "offset" → órában tárolt eltolás szövegesen („pontosan”, „+15 perc”, „−1 óra 30 perc”); time_of: sensor.* (timestamp) → a leírásban „ma óó:pp”
//   paramétersor (az automatizmus alatt, behúzva): nest: true, dep: automation.* (ha az ki van kapcsolva, a sor halványabb)
//   { e: select.* | input_select.*, type: select, name, sub?, icon }   – választó (saját lenyíló lista: nu-menu.js)
//   { e: select.* | input_select.*, type: segment, name, sub?, icon, labels?: { opció: felirat }, icons?: { opció: mdi:… }, options?: [...] }
//                                                                      – lencsés választó a név alatt (kevés opcióhoz, pl. Fűtés | Hűtés | Ki)
//   { e: sensor.*, type: info, name, icon }                            – csak olvasható érték a név alatt
//   { type: buttons, items: [{ e: button.*, name, icon, confirm?: true }] } – gombsor (confirm: második koppintásra fut)
// ] }
// =====================================================================================================================
export class HouseSettingsCard extends HouseCard {
  // csak a saját nyitott listáját zárja be (a közös closeMenu bármelyik kártyáét bezárná)
  disconnectedCallback() { super.disconnectedCallback(); if (this._menuAnchor?.classList.contains("open")) closeMenu(); this._menuAnchor = null; }
  setConfig(c) {
    this._c = { title: "", icon: "mdi:cog-outline", rows: [], ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this._built = false;
    this._seen = {};
  }

  set hass(h) {
    this._hass = h;
    if (!this._built || this._optionsChanged()) { this._built = false; this._seen = {}; this._build(); }
    this._update();
  }

  // a lencsés választó gombjai az entitás opcióiból épülnek: ha az entitás csak később érkezik meg (HA-indulás), vagy más lett az opciólistája, a
  // sor gomb nélkül (vagy a régi gombokkal) maradna
  _optionsChanged() {
    return this._c.rows.some((r, i) => {
      const s = r.type === "segment" && !r.options && this._hass?.states[r.e], opts = s?.attributes?.options;
      if (!opts || this._seen[i] === s) return false; // ugyanaz az állapot-objektum: nem változhatott az opciólista
      const now = [...this.shadowRoot.querySelectorAll(`[data-r="${i}"] .seg button`)].map((b) => b.dataset.o);
      return now.length !== opts.length || now.some((o, k) => o !== String(opts[k]));
    });
  }

  getCardSize() { return 2 + (this._c?.rows.length || 0); }

  _build() {
    const c = this._c, ic = (i) => `<ha-icon icon="${escapeHtml(i)}"></ha-icon>`;
    const rows = c.rows.map((r, i) => {
      if (r.type === "head") return `<div class="sh">${escapeHtml(r.name)}</div>`;
      if (r.type === "buttons") return `<div class="bt">${(r.items || []).map((b, j) =>
        `<button data-b="${i}:${j}">${ic(b.icon || "mdi:gesture-tap-button")}<span>${escapeHtml(b.name)}</span></button>`).join("")}</div>`;
      const head = `<div class="ri">${ic(r.icon || "mdi:cog-outline")}</div><div class="tx"><b>${escapeHtml(r.name)}</b><small></small></div>`;
      const ns = r.nest ? " ns" : "";
      if (r.type === "slider") return `<div class="r sl${ns}" data-r="${i}">${head}<em></em>` +
        `<input type="range" aria-label="${escapeHtml(r.name)}"></div>`;
      if (r.type === "select") return `<div class="r pk${ns}" data-r="${i}">${head}<button class="pick" aria-haspopup="listbox"><b></b></button></div>`;
      // lencsés választó (.seg + .ind + .sh, közös lens()) – az opciók az entitásból (vagy a beállításból), felirat / ikon opciónként
      if (r.type === "segment") { const s = this._hass?.states[r.e], opts = r.options || s?.attributes?.options || [];
        return `<div class="r sg${ns}" data-r="${i}">${head}<div class="seg" style="--n:${Math.max(1, opts.length)};--i:0" data-i="-1"><span class="ind off"><i class="sh"></i></span>` +
          opts.map((o) => `<button data-o="${escapeHtml(o)}">${r.icons?.[o] ? ic(r.icons[o]) : ""}<span>${escapeHtml(r.labels?.[o] ?? (s ? fmtState(this._hass, s, o) : o))}</span></button>`).join("") + `</div></div>`; }
      if (r.type === "info") return `<div class="r inf${ns}" data-r="${i}">${head}</div>`;
      if (r.type === "time") return `<div class="r tm${ns}" data-r="${i}">${head}<input type="time" aria-label="${escapeHtml(r.name)}"></div>`;
      return `<div class="r tg" data-r="${i}" role="switch" tabindex="0">${head}<span class="sw"><i></i></span></div>`;
    }).join("");
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      ha-card { padding: 12px 12px 8px; box-sizing: border-box; color: var(--primary-text-color, #eef1f5);
        border: 1px solid var(--house-line, rgba(255,255,255,.09)); border-radius: var(--house-radius, 28px); box-shadow: var(--house-shadow, none);
        }
      .r, .bt button, .pick { position: relative; } ${fx.FX_CSS}
      .hd { display: flex; align-items: center; }
      .sh { text-transform: uppercase;  margin: 16px 6px 8px; font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      .r { display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; align-items: center; column-gap: 12px; min-height: 60px;
        -webkit-tap-highlight-color: transparent;  background: var(--d-surface); border-radius: var(--d-r-block); padding: 8px 12px 8px 10px; }
      .tg { cursor: pointer; transition: background .15s; }
      .tg:active {  background: var(--d-pressed); }
      .ri { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; color: #cfd8e3; --mdc-icon-size: 20px;
        transition: background .25s, color .25s;  background: rgba(var(--d-off), .16); }
      .r.on .ri {  background: rgba(var(--d-accent), .22); color: rgb(var(--d-accent)); }
      .tx { min-width: 0; }
      .tx b { display: block; }
      .tx small { display: block; margin-top: 2px; line-height: 1.35;  font-size: 13px; color: var(--d-t2); }
      .tx small:empty { display: none; }
      .sw { position: relative; width: 50px; height: 30px; border-radius: 999px;
        box-sizing: border-box; transition: background .25s, border-color .25s;  border: 0; background: var(--d-track); }
      .sw i { position: absolute; width: 22px; height: 22px; border-radius: 50%; background: #cfd8e3; transition: transform .25s cubic-bezier(.2,.8,.2,1), background .25s;  top: 4px; left: 4px; }
      .r.on .sw {  background: rgb(var(--d-accent)); }
      .r.on .sw i {  background: #fff; transform: translateX(20px); }
      .r.un { opacity: .45; pointer-events: none; }
      .sl { grid-template-rows: auto auto; row-gap: 4px; }
      .sl em { font-style: normal; min-width: 44px; text-align: right;  font-size: 15px; font-weight: 600; color: #fff; }
      .sl input { grid-column: 2 / -1; width: 100%; height: 28px; margin: 0; background: none; -webkit-appearance: none; appearance: none; --p: 50%; }
      /* a csúszka 46 px magas érintési felületet kap (a sáv középen marad); a negatív margó miatt a sor magassága nem változik.
         Alul 3 px-lel a következő sor szélére ér: a z-index miatt ott is a csúszkáé (a lap fejléce, z-index 2, fölötte marad) */
      .sl input { height: 46px; margin: -9px 0; position: relative; z-index: 1; }
      .sl input::-webkit-slider-runnable-track { height: 6px; border-radius: 3px;  background: linear-gradient(90deg, rgb(var(--d-accent)) var(--p), var(--d-track) var(--p)); }
      .sl input::-moz-range-track { height: 6px; border-radius: 3px;  background: linear-gradient(90deg, rgb(var(--d-accent)) var(--p), var(--d-track) var(--p)); }
      .sl input::-webkit-slider-thumb { -webkit-appearance: none; width: 22px; height: 22px; margin-top: -8px; border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
      .sl input::-moz-range-thumb { width: 22px; height: 22px; border: 0; border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.4); }
      .sl.nv input { opacity: .5; }
      /* paramétersor: az automatizmusa alatt, behúzva, ikon nélkül; ha az automatizmus ki van kapcsolva, halványabb */
      .r.ns { min-height: 48px; border-top: 0; }
      .r.ns .ri { visibility: hidden; }
      .r.ns .tx b {  font-size: 14px; font-weight: 500; color: var(--d-t2); }
      .r.ns.dim { opacity: .5; }
      .tm input { height: 36px; padding: 0 12px; border-radius: 999px;
        color: #eef1f5; font: inherit; font-size: 15px; font-variant-numeric: tabular-nums; color-scheme: dark;  border: 0; background: var(--d-raised); font-weight: 600; }
      .tm input:focus { outline: none;  background: rgba(var(--d-accent), .12); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); }
      .pick { display: flex; align-items: center; gap: 8px; max-width: 220px; height: 40px; padding: 0 12px 0 14px; border-radius: 999px;
        color: #fff; font: inherit; font-weight: 500; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: transform .12s, background .2s, border-color .2s;  border: 0; background: var(--d-raised); font-size: 15px; }
      .pick b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .pick::after { content: ""; flex: none; width: 7px; height: 7px; margin: -4px 2px 0 2px; border-right: 1.5px solid rgba(255,255,255,.7); border-bottom: 1.5px solid rgba(255,255,255,.7); transform: rotate(45deg); }
      .pick:active { transform: scale(.97);  background: var(--d-pressed); }
      .inf .tx small {  color: #fff; font-size: 14px; }
      /* lencsés választó (a személy-ablak és az előrejelzés választójának mintájára): a név alatt teljes szélességben, semleges fehér lencse */
      .sg { grid-template-rows: auto auto; row-gap: 8px; }
      .seg { grid-column: 2 / -1; position: relative; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 3px; padding: 3px; border-radius: 16px;
        background: rgba(255,255,255,.07); --fx: rgba(255,255,255,.9); }
      .seg button { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; gap: 7px; min-width: 0; height: 40px; padding: 0 10px; border: 0;
        border-radius: 13px; background: none; color: rgba(255,255,255,.72); font: inherit; font-size: 15px; font-weight: 500; white-space: nowrap; cursor: pointer;
        --mdc-icon-size: 18px; -webkit-tap-highlight-color: transparent; transition: color .25s; }
      .seg button > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
      .seg button.on { color: #fff; }
      .seg .ind { position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px - (var(--n) - 1) * 3px) / var(--n)); transform: translateX(calc(var(--i) * (100% + 3px)));
        border-radius: 13px; overflow: hidden; pointer-events: none; z-index: 0; background: var(--d-sel-bg, rgba(255,255,255,.14)); box-shadow: var(--d-sel-sh, none); }
      .seg .ind.off { opacity: 0; }
      .seg .ind .sh { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; transform: translateX(-120%) skewX(-20deg); opacity: 0; background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent); }
      .r.sg.un .seg { opacity: .6; }
      .bt { display: flex; flex-wrap: wrap;  gap: 10px; padding: 10px 0 4px; }
      .bt button { flex: 1 1 140px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 12px; border-radius: 999px; cursor: pointer;
        color: #eef1f5; font: inherit; font-weight: 500;
        --mdc-icon-size: 18px; -webkit-tap-highlight-color: transparent; transition: transform .12s, background .2s, border-color .2s; white-space: nowrap;  height: 48px; border: 0; background: var(--d-raised); font-size: 15px; }
      .bt button:active { transform: scale(.97);  background: var(--d-pressed); }
      /* ---- kinézet: a sorok vonal helyett halvány kitöltésű csempék kis réssel (lista: a bekapcsolt
         sor nem kap gyűrűt, a kapcsoló és az ikon jelez); a bekapcsolt sor ikonköre arany, telt ikonnal; a kapcsoló, a csúszka, a választó és a gombok a szobaablak felületeit kapják (emelt kapszula, sín, árnyalt aktív) ---- */
      ${PANEL_CSS}
      /* felugró ablakban (beállítás-ablak, browser_mod) a keret változói nincsenek: ott nem rajzol második üveglapot, a sorok az ablak felületén ülnek */
      ha-card { background: var(--house-card-bg, none); border-color: var(--house-line, transparent);
        -webkit-backdrop-filter: var(--house-blur, none); backdrop-filter: var(--house-blur, none); }
      .hd + .sh { margin-top: 0; }
      .r + .r { border-top: 0; margin-top: 6px; }
      ${iconOnCss(".r.on .ri", c.rows.map((x) => String(x.icon || "").replace(/^mdi:/, "")))}
      ${iconOnCss(".seg button.on", c.rows.flatMap((x) => Object.values(x.icons || {})).map((x) => String(x).replace(/^mdi:/, "")))}
        /* a választó kijelölt ikonja telt */
      .tx b { font-size: 15px; font-weight: 600; }
      /* a paramétersor az automatizmusa csempéjéhez tapad (egy blokk, 2 px-es réssel; :has nélküli böngészőben külön csempék) */
      .r.ns { margin-top: 2px; border-radius: 6px; }
      .r:has(+ .r.ns) { border-bottom-left-radius: 6px; border-bottom-right-radius: 6px; }
      .r.ns:not(:has(+ .r.ns)) { border-bottom-left-radius: var(--d-r-block); border-bottom-right-radius: var(--d-r-block); }
      /* a nyitott lenyíló gombja semleges (lenyomott felület), mint a lista kijelölése (common/menu.js) */
      .pick.open { background: var(--d-pressed); box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); }
      .bt button.ask { background: rgba(var(--d-warn), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-warn), .5); }
      .bt button.ok { background: rgba(var(--d-ok), .2); box-shadow: inset 0 0 0 1px rgba(var(--d-ok), .5); }
    </style><ha-card><div class="hd">${ic(c.icon)}${escapeHtml(c.title)}</div>${rows}</ha-card>`;
    const r = this.shadowRoot;
    r.querySelector("ha-card").addEventListener("click", (ev) => {
      const tg = ev.target.closest(".tg");
      if (tg) { this._toggle(c.rows[+tg.dataset.r], tg); return; }
      const pk = ev.target.closest(".pick");
      if (pk) {
        const row = c.rows[+pk.closest(".r").dataset.r], s = this._hass.states[row.e];
        if (s) openMenu((this._menuAnchor = pk), (s.attributes.options || []).map((o) => [o, fmtState(this._hass, s, o)]), s.state,
          (v) => this._call(row.e.split(".")[0], "select_option", { entity_id: row.e, option: v }, pk));
        return;
      }
      const so = ev.target.closest(".seg button");
      if (so) { this._segPick(c.rows[+so.closest(".r").dataset.r], so); return; }
      const b = ev.target.closest("[data-b]");
      if (b) this._press(b);
    });
    for (const inp of r.querySelectorAll(".sl input")) {
      const row = c.rows[+inp.closest(".r").dataset.r];
      inp.addEventListener("input", () => { inp._drag = true; this._showSliderValue(inp, row, +inp.value); });
      for (const e of ["pointerup", "pointercancel"]) inp.addEventListener(e, () => setTimeout(() => { inp._drag = false; }, 600)); // ha a change elmarad (a kiinduló értéken engedték el)
      inp.addEventListener("change", () => {
        inp._drag = false;
        inp._hold = Date.now() + 1500;
        this._call(row.e.split(".")[0], "set_value", { entity_id: row.e, value: +inp.value }, inp.closest(".r")); // number / input_number
      });
    }
    for (const inp of r.querySelectorAll(".tm input")) {
      const row = c.rows[+inp.closest(".r").dataset.r];
      inp.addEventListener("focus", () => (inp._edit = true));
      inp.addEventListener("blur", () => (inp._edit = false));
      inp.addEventListener("change", () => {
        if (/^\d\d:\d\d/.test(inp.value)) this._call("input_datetime", "set_datetime", { entity_id: row.e, time: `${inp.value.slice(0, 5)}:00` }, inp.closest(".r"));
      });
    }
    this._built = true;
    // a dashboard szokásos mozgásai (nu-anim.js): koppintás-hullám. a sorok nem úsznak be (az adat azonnal látszik)
    fx.bindTapFx(r, ".tg, .bt button, .pick, .seg button");
    this._fxReady = false; setTimeout(() => { this._fxReady = true; }, 600); // az első állapotbeállítás ne animáljon
  }

  // lencsés választó – a lencse koppintáskor (optimistán) átúszik, a HA visszajelzésekor nem ugrik; ha 5 mp alatt nem az jön vissza
  // (hiba), a valódi állapotra úszik vissza
  _segPick(row, btn) {
    const seg = btn.closest(".seg"), el = seg.closest(".r"), btns = [...seg.querySelectorAll("button")], to = btns.indexOf(btn), from = +seg.dataset.i;
    if (to === from) return;
    this._segSet(seg, to);
    fx.lens(seg, from, to, 3);
    el._pend = { o: btn.dataset.o, until: Date.now() + 5000 };
    this.cancel(el._pendT);
    el._pendT = this.later(() => { el._pend = null; delete this._seen[+el.dataset.r]; this._update(); }, 5100);
    this._call(row.e.split(".")[0], "select_option", { entity_id: row.e, option: btn.dataset.o }, seg);
  }

  _segSet(seg, i) {
    seg.style.setProperty("--i", Math.max(0, i)); seg.dataset.i = i;
    seg.querySelector(".ind").classList.toggle("off", i < 0);
    seg.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
  }

  _toggle(row, el) {
    const s = this._hass.states[row.e];
    if (!s) return;
    const d = row.e.split(".")[0], on = s.state === "on";
    this._call(d === "automation" ? "automation" : "homeassistant", on ? "turn_off" : "turn_on", { entity_id: row.e }, el);
  }

  // a kártya hívásai a közös hívón át (common/ha-compat: callService) – a HA hibájánál a koppintott kapcsoló / választó / sor (el) megrázkódik.
  // Visszatérés: true / false (nem utasít el)
  _call(domain, service, data, el) { return callService(this._hass, domain, service, data, undefined, () => fx.shake(el?.isConnected ? el : null)); }

  // megerősítést kérő gomb: első koppintás → „Biztos? Koppints újra” (3 mp-ig), második → fut
  _press(btn) {
    const [i, j] = btn.dataset.b.split(":").map(Number), it = this._c.rows[i].items[j], lbl = btn.querySelector("span");
    if (it.confirm && !btn.classList.contains("ask")) {
      btn.classList.add("ask"); lbl.textContent = "Biztos? Koppints újra";
      fx.attention(btn);
      clearTimeout(btn._t); btn._t = setTimeout(() => { btn.classList.remove("ask"); lbl.textContent = it.name; }, 3000);
      return;
    }
    clearTimeout(btn._t);
    btn.classList.remove("ask"); btn.classList.add("ok"); lbl.textContent = "Elküldve";
    fx.confirmFx(btn);
    // ha a hívás nem sikerült, az „Elküldve” helyett újra a gomb neve (és megrázkódik: _call)
    this._call("button", "press", { entity_id: it.e }, btn).then((ok) => { if (!ok && btn.classList.contains("ok")) { clearTimeout(btn._t); btn.classList.remove("ok"); lbl.textContent = it.name; } });
    btn._t = setTimeout(() => { btn.classList.remove("ok"); lbl.textContent = it.name; }, 2000);
  }

  _showSliderValue(inp, row, v) {
    const max = +inp.max || 100, min = +inp.min || 0;
    inp.style.setProperty("--p", `${((v - min) / (max - min)) * 100}%`);
    const em = inp.closest(".r").querySelector("em");
    em.textContent = row.pct ? `${Math.round(((v - min) / (max - min)) * 100)}%`
      : row.fmt === "offset" ? offsetText(v)
      : `${v.toLocaleString("hu-HU")}${row.unit ?? ""}`;
  }

  _ago(t) {
    return agoText(minutesSince(t));
  }

  _update() {
    const h = this._hass, r = this.shadowRoot;
    this._c.rows.forEach((row, i) => {
      if (!row.e) return;
      const s = h.states[row.e], el = r.querySelector(`[data-r="${i}"]`);
      if (row.dep && el) el.classList.toggle("dim", h.states[row.dep]?.state !== "on");
      if (!el || (i in this._seen && this._seen[i] === s && !row.e.startsWith("automation.") && !row.time_of)) return; // automatizmusnál az „utoljára” szöveg az idővel változik
      this._seen[i] = s;
      const un = !s || s.state === "unavailable";
      el.classList.toggle("un", un);
      const sm = el.querySelector("small");
      if (row.type === "slider") {
        const inp = el.querySelector("input"), a = s?.attributes || {}, v = parseFloat(s?.state);
        inp.min = a.min ?? 0; inp.max = a.max ?? 100; inp.step = a.step ?? 1;
        el.classList.toggle("nv", !isFinite(v));
        if (inp._hold > Date.now() && v !== +inp.value) delete this._seen[i]; // elengedés után az új állapot még úton van: a régi értékre nem ugrik vissza, a következő frissítés újra megnézi
        else if (!inp._drag) { inp.value = /** @type {any} */ (isFinite(v) ? v : (+inp.min + +inp.max) / 2); this._showSliderValue(inp, row, +inp.value); }
        if (!isFinite(v)) el.querySelector("em").textContent = "—";
        const at = row.time_of && Date.parse(h.states[row.time_of]?.state);
        const when = at ? `ma ${new Date(at).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" })}` : "";
        sm.textContent = un ? "Nem elérhető" : [row.sub, when].filter(Boolean).join(" · ");
        return;
      }
      if (row.type === "select") {
        const pb = el.querySelector(".pick b"), pv = un ? "–" : fmtState(h, s);
        if (pb.textContent !== pv) { const had = pb.textContent; pb.textContent = pv; if (had && this._fxReady) { fx.pop(pb.parentElement); fx.roll(pb, 1); } }
        sm.textContent = un ? "Nem elérhető" : row.sub || "";
        return;
      }
      if (row.type === "segment") {
        const seg = el.querySelector(".seg"), btns = [...seg.querySelectorAll("button")], p = el._pend;
        if (p && (Date.now() > p.until || s?.state === p.o)) { el._pend = null; this.cancel(el._pendT); }
        const to = btns.findIndex((b) => b.dataset.o === (el._pend ? el._pend.o : s?.state)), from = +seg.dataset.i;
        if (to !== from) { this._segSet(seg, to); if (this._fxReady && to >= 0) fx.lens(seg, from, to, 3); }
        sm.textContent = un ? "Nem elérhető" : row.sub || "";
        return;
      }
      if (row.type === "info") { sm.textContent = un || !s.state ? "–" : fmtState(h, s); return; }
      if (row.type === "time") {
        const inp = el.querySelector("input");
        if (!inp._edit && s) inp.value = String(s.state).slice(0, 5);
        sm.textContent = un ? "Nem elérhető" : row.sub || "";
        return;
      }
      const on = s?.state === "on";
      if (this._fxReady && el.classList.contains("on") !== on) { const ri = el.querySelector(".ri"); if (on) { fx.pop(ri); fx.spinIn(ri?.firstElementChild); } else fx.tileOff(ri?.firstElementChild, false); }
      el.classList.toggle("on", on);
      el.setAttribute("aria-checked", on);
      const last = row.e.startsWith("automation.") && s?.attributes.last_triggered ? `utoljára ${this._ago(s.attributes.last_triggered)}` : "";
      const txt = un ? "Nem elérhető" : [row.sub, last].filter(Boolean).join(" · ");
      if (sm.textContent !== txt) sm.textContent = txt;
    });
  }
}
defineElement("house-settings-card", HouseSettingsCard, { name: "Beállítások blokk (Nappali)", description: "Kapcsolók, csúszkák és gombok a Beállítások oldalra" });
