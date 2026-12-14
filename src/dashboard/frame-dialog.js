// =====================================================================================================================
// house-frame-dialog – a keret saját felugró ablaka. A keretből (fejléc, dokk, infó-oszlop, Több panel, oldalak, házkép) induló
// browser_mod-ablakok (fire-dom-event → browser_mod.popup) ebben nyílnak, a HA modális párbeszédablaka helyett. Ok (tableti mérés): a modális
// ablak nyitáskor és záráskor az egész oldal stílusát újraszámoltatta (~0,33 mp akadás mindkét irányban). Ez az elem a document.body-ban ül
// (mint a browser_mod ablaka, ugyanabban a CSS-környezetben – a keret változói nem öröklődnek rá), de nem modális, ezért a beillesztése csak
// a saját részfáját érinti. Az automatizmusok által, a szerverről nyitott ablakok (kapucsengő, kapu) továbbra is a browser_mod-on mennek.
//
// Kinézet: a felugró ablakok közös kerete (common/popup-chrome.js), hogy minden ablak egyforma legyen. A házkép ablakainak fejléce: ikonkör,
// cím 21/600, alatta halvány állapotsor (popup-meta.js), a bezáró X 48 px, megnyomásra összehúzódik és negyedet fordul. Közös az üveg
// (--d-pop-bg; álüveg módban a tablet előre elmosott háttere, mint minden más ablakon) és az ikonbőr; a tartalom kártyái a popup_style
// tartalmi változóit kapják (POPUP_CONTENT_VARS). Méret: normál 580 px, wide 90 % (browser_mod), legfeljebb a képernyő magassága − 80 px,
// középen; telefonon (≤ 450 px széles vagy ≤ 500 px magas) a képernyőt tölti ki 6 px-es szegéllyel, lekerekítve (mint a házkép ablakai), a
// rendszersávok (notch, home-sáv) helyén kívül. Mozgás (common/animations.js): a megérintett elemből nő ki (popup-grow.js POP_KEYFRAMES, mint
// a házkép ablakai), záráskor oda húzódik vissza; a mozgás idejére az üveg elmosás nélküli sötét felület (mozgó üveg nem mos el). Csökkentett
// mozgásnál nincs animáció. Bezárás: X, koppintás a sötét háttérre és Esc (ha dismissable), a böngésző vissza gombja (saját
// history-bejegyzés), closeDialog().
//
// Használat (dashboard/dialogs.js): el.show({ title, size, dismissable, content }, helpers, hass, from); el.hass = …; el.closeDialog().
// Események: house-dialog-closed (a záró animáció után, a DOM-ból már kikerült elemen).
// =====================================================================================================================
import { defineElement, createCard, setHass } from "../common/ha-compat.js";
import { play, calm } from "../common/animations.js";
import { POP_KEYFRAMES, POP_MS, POP_EASE } from "./popup-grow.js";
import { DESIGN_TOKENS_CSS, adoptSharedStyles } from "../common/design.js";
import { popupHeaderCss, popupHeaderHtml, closeButtonCss } from "../common/popup-chrome.js";
import { bindScrollFade } from "../common/glass.js";
import { popupMeta } from "./popup-meta.js";

const CLOSE_MS = 200; // a záró visszahúzódás ideje (a házkép ablakaié is 0,2 mp)

// a popup_style ha-dialog blokkjának tartalmi változói (a kártyák: halvány kitöltés keret nélkül, 18 px-es sarok, a Mushroom és a HA csempe
// feliratai, a jelentés szerinti színek). Ugyanazok az értékek, hogy a tartalom pontosan úgy nézzen ki, mint a browser_mod ablakában.
const POPUP_CONTENT_VARS = `
  --ha-font-family-body: "Inter", Roboto, system-ui, sans-serif;
  --primary-color: #e6c27a;
  --primary-text-color: #fff; --rgb-primary-text-color: 255,255,255; --secondary-text-color: rgba(255,255,255,.72); --disabled-text-color: rgba(255,255,255,.5);
  --divider-color: rgba(255,255,255,.08);
  --ha-card-background: rgba(255,255,255,.05); --ha-card-border-width: 0; --ha-card-border-color: transparent; --ha-card-border-radius: 18px; --ha-card-box-shadow: none;
  --mush-spacing: 12px; --mush-icon-size: 48px; --mush-icon-symbol-size: .54em;
  --mush-card-primary-font-size: 15px; --mush-card-primary-font-weight: 600; --mush-card-primary-line-height: 20px;
  --mush-card-secondary-font-size: 13px; --mush-card-secondary-font-weight: 400; --mush-card-secondary-line-height: 18px;
  --mush-subtitle-font-size: 12px; --mush-subtitle-font-weight: 600; --mush-subtitle-letter-spacing: .09em; --mush-subtitle-color: rgba(255,255,255,.5);
  --mush-title-font-size: 21px; --mush-title-font-weight: 600;
  --ha-tile-info-primary-font-size: 15px; --ha-tile-info-primary-font-weight: 600; --ha-tile-info-primary-line-height: 20px; --ha-tile-info-primary-color: #fff;
  --ha-tile-info-secondary-font-size: 13px; --ha-tile-info-secondary-font-weight: 400; --ha-tile-info-secondary-line-height: 18px; --ha-tile-info-secondary-color: rgba(255,255,255,.72);
  --tile-icon-opacity: .16; --tile-icon-hover-opacity: .22; --tile-icon-border-radius: 50%;
  --mush-rgb-red: 239,107,94; --mush-rgb-orange: 232,161,90; --mush-rgb-deep-orange: 240,138,93; --mush-rgb-amber: 242,184,75; --mush-rgb-yellow: 240,198,116; --mush-rgb-green: 140,197,154; --mush-rgb-light-green: 163,209,174; --mush-rgb-teal: 230,194,122; --mush-rgb-cyan: 126,196,230; --mush-rgb-light-blue: 126,196,230; --mush-rgb-blue: 111,168,220; --mush-rgb-purple: 169,155,214; --mush-rgb-deep-purple: 169,155,214; --mush-rgb-grey: 154,163,173; --mush-rgb-white: 255,255,255;
  --red-color: #ef6b5e; --deep-orange-color: #f08a5d; --orange-color: #e8a15a; --amber-color: #f2b84b; --yellow-color: #f0c674; --green-color: #8cc59a; --light-green-color: #a3d1ae; --teal-color: #b8c4d0; --cyan-color: #7ec4e6; --light-blue-color: #7ec4e6; --blue-color: #6fa8dc; --purple-color: #a99bd6; --deep-purple-color: #a99bd6; --grey-color: #9aa3ad; --state-climate-heat-color: #f08a5d; --state-climate-cool-color: #6fa8dc;
  --state-icon-color: #9aa3ad; --state-active-color: #e6c27a;
  --state-sensor-battery-high-color: #8cc59a; --state-sensor-battery-medium-color: #f2b84b; --state-sensor-battery-low-color: #ef6b5e;
  --state-binary_sensor-moisture-on-color: #ef6b5e;
  --mdc-checkbox-unchecked-color: rgba(255,255,255,.5); --mdc-theme-secondary: #e6c27a;`;

const CSS = `
  [hidden] { display: none !important; }
  :host { position: fixed; inset: 0; z-index: 100; display: block; font-family: "Inter", Roboto, system-ui, sans-serif; -webkit-tap-highlight-color: transparent;
    ${DESIGN_TOKENS_CSS} }
  /* a háttér: sötétítés + enyhe elmosás (álüveg módban az elmosás nélkül – élő elmosás ott sehol nincs) */
  .scrim { position: absolute; inset: 0; background: rgba(0,0,0,.38); -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); }
  .wrap { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; }
  .dlg { pointer-events: auto; position: relative; box-sizing: border-box; display: flex; flex-direction: column; width: min(580px, calc(100vw - 32px));
    max-height: calc(100svh - 80px); border-radius: var(--d-r-panel); overflow: hidden; color: #fff; ${POPUP_CONTENT_VARS}
    background: var(--d-pop-bg); -webkit-backdrop-filter: var(--d-blur); backdrop-filter: var(--d-blur); border: 1px solid var(--d-line);
    box-shadow: var(--d-hl), 0 18px 50px rgba(0,0,0,.45); }
  .dlg.wide { width: 90vw; }
  /* mozgás közben elmosás nélküli sötét felület (popup-grow.js: ugyanez a browser_mod ablakán) */
  .dlg.mv { background: rgba(18,22,28,.9); -webkit-backdrop-filter: none; backdrop-filter: none; }
  /* fejléc és bezáró: a felugró ablakok közös kerete */
  .hd { flex: none; box-sizing: border-box; padding: var(--pc-pad) var(--pc-pad) var(--pc-gap); }
  ${popupHeaderCss("")}
  ${closeButtonCss(".x")}
  .ct { flex: 1 1 auto; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; padding: 0 var(--pc-pad) 32px; box-sizing: border-box; }
  /* hosszú listájú ablak (popup-meta.js fade): az alja elhalványul, amíg van még lejjebb – mint a főoldal naptára */
  .ct.fade.fe { -webkit-mask-image: linear-gradient(#000 calc(100% - 28px), transparent); mask-image: linear-gradient(#000 calc(100% - 28px), transparent); }
  /* telefonon a képernyőt tölti ki 6 px-es szegéllyel (mint a házkép ablakai); a rendszersávok (iPhone: notch / Dynamic Island, home-sáv; fekve
     oldalt a notch) helye kimarad, különben a cím és a bezáró X a notch alá lóg (a HA viewport-fit=cover-rel fut, az env() él) */
  @media (max-width: 450px), (max-height: 500px) {
    .wrap { inset: calc(6px + env(safe-area-inset-top, 0px)) calc(6px + env(safe-area-inset-right, 0px)) calc(6px + env(safe-area-inset-bottom, 0px))
      calc(6px + env(safe-area-inset-left, 0px)); }
    .dlg, .dlg.wide { width: 100%; height: 100%; max-height: none; }
    .hd { padding: 16px 16px 14px; }
    .ct { padding: 0 16px 24px; }
  }`;

// A zárás history.back()-je aszinkron: amíg a popstate meg nem jön, új bejegyzést nem teszünk fel. Különben a késve lefutó visszalépés
// az új ablak bejegyzését venné le, és az új ablak azonnal bezárulna.
let backPending = null;
const waitBack = () => {
  backPending = new Promise((res) => {
    const done = () => { clearTimeout(t); removeEventListener("popstate", done); backPending = null; res(); };
    const t = setTimeout(done, 500); // ha a visszalépés elmarad (nincs hova), ne várjon örökké
    addEventListener("popstate", done);
  });
};

export class HouseFrameDialog extends HTMLElement {
  constructor() {
    super();
    // a közös ikonbőr és üveg (álüveg módban az előre elmosott háttér), mint minden saját ablakon; a tartalom kártyái a sajátjukat felveszik
    const r = this.attachShadow({ mode: "open" });
    r.innerHTML = `<style>${CSS}</style><div class="scrim"></div><div class="wrap"><div class="dlg" role="dialog" aria-modal="true">` +
      `<div class="hd">${popupHeaderHtml({ icon: "mdi:information-outline" })}</div><div class="ct"></div></div></div>`;
    adoptSharedStyles(r);
    this._dlg = /** @type {HTMLElement} */ (r.querySelector(".dlg"));
    this._scrim = /** @type {HTMLElement} */ (r.querySelector(".scrim"));
    this._ct = /** @type {HTMLElement} */ (r.querySelector(".ct"));
    const fade = bindScrollFade(this._ct, false);
    this._fadeRo = new ResizeObserver(() => fade()); // a lista az ablak nyitása után töltődik be: a magassága görgetés nélkül is változik
    this._card = null;
    this._open = false;
    this._dismissable = true;
    this._from = null; // a megérintett elem közepe (képernyő-koordináta): innen nő ki, ide húzódik vissza
    this._histId = null;
    this._seq = 0; // a legutóbbi nyitás sorszáma (a késleltetett history-bejegyzés csak a még nyitott ablaké legyen)
    this._meta = null; // a fejléc ikonja és állapotsora a tartalomhoz (popup-meta.js)
    this._sub = /** @type {HTMLElement} */ (r.querySelector(".ht small"));
    r.querySelector(".x").addEventListener("click", () => this.closeDialog());
    // koppintás a sötét háttérre (a .wrap átengedi az érintést, csak az ablak fogja el)
    this._scrim.addEventListener("click", () => { if (this._dismissable) this.closeDialog(); });
    // Esc: csak akkor zár, ha nem egy fölötte nyílt HA-ablakban (pl. a tartalomból nyitott részletekben) nyomták le –
    // azt a HA zárja.
    this._onKey = (e) => {
      if (e.key !== "Escape" || !this._dismissable || !this._open || e.composedPath().some((n) => /** @type {any} */ (n).localName === "dialog" && /** @type {any} */ (n).open)) return;
      this.closeDialog();
    };
    // vissza gomb: a saját bejegyzésünk lekerült a history-ról, ezért zárunk (visszalépni már nem kell)
    this._onPop = () => { if (this._open && this._histId && history.state?.houseDialog !== this._histId) { this._histId = null; this.closeDialog(); } };
  }

  get open() { return this._open; }

  set hass(h) { if (this._card) setHass(this._card, h); this._renderSub(h); }

  // az állapotsor: csak akkor íródik újra, ha a szöveg változott (a többi DOM-hoz nem nyúl)
  _renderSub(h) {
    if (!this._meta) return;
    let t = "";
    try { t = this._meta.sub(h) || ""; } catch (e) { t = ""; }
    if (this._sub.textContent !== t) this._sub.textContent = t;
  }

  // d: a browser_mod.popup adatai (title, size, dismissable, content); helpers: a HA kártyakészítője; from: { x, y } vagy null; cfg: a
  // keret beállítása (az állapotsorhoz – popup-meta.js). Nyitott ablaknál a tartalom cserélődik (a history-bejegyzés marad), mint a
  // browser_mod-nál az új popup.
  show(d, helpers, hass, from, cfg = {}) {
    const replacing = this._open;
    for (const x of this.shadowRoot.getAnimations()) x.cancel(); // egy félbemaradt zárás ne fusson tovább
    this._open = true;
    this.style.pointerEvents = "";
    this._dismissable = d.dismissable !== false;
    this._from = from || null;
    const title = d.title ? String(d.title) : "";
    this._dlg.classList.toggle("wide", d.size === "wide");
    const hd = /** @type {HTMLElement} */ (this._dlg.querySelector(".hd"));
    hd.hidden = !title; // cím nélküli ablak (pl. személy): a kártyának saját fejléce és bezárója van
    hd.querySelector("b").textContent = title;
    /** @type {HTMLElement} */ (hd.querySelector(".x")).hidden = !this._dismissable;
    this._meta = popupMeta(d.content, cfg);
    hd.querySelector(".ri ha-icon").setAttribute("icon", this._meta.icon);
    this._renderSub(hass);
    this._card = createCard(helpers, d.content, hass, (n) => { this._card = n; setHass(n, hass); this._watchFade(); });
    this._ct.replaceChildren(this._card);
    this._ct.scrollTop = 0;
    this._watchFade();
    if (!this.isConnected) document.body.appendChild(this);
    addEventListener("keydown", this._onKey);
    addEventListener("popstate", this._onPop);
    if (!replacing || !this._histId) {
      const seq = ++this._seq;
      const push = () => {
        if (!this._open || seq !== this._seq) return;
        this._histId = `${Date.now()}-${seq}`;
        try { history.pushState({ houseDialog: this._histId }, ""); } catch (e) { this._histId = null; }
      };
      if (backPending) backPending.then(push); else push();
    }
    if (!replacing) this._grow(true);
  }

  // az alsó halványítás figyelője csak annál az ablaknál fut, amelyik kéri
  _watchFade() {
    this._fadeRo.disconnect();
    this._ct.classList.toggle("fade", !!this._meta?.fade);
    if (this._open && this._meta?.fade) for (const el of [this._ct, this._card]) if (el) this._fadeRo.observe(el);
  }

  // bezárás: visszahúzódik a megérintett elembe, utána kikerül a DOM-ból; a saját history-bejegyzés visszalépve törlődik.
  // instant: mozgás nélkül (a keret leválásakor)
  closeDialog(instant = false) {
    if (!this._open) return;
    this._open = false;
    this._fadeRo.disconnect();
    removeEventListener("keydown", this._onKey);
    removeEventListener("popstate", this._onPop);
    if (this._histId && history.state?.houseDialog === this._histId) { waitBack(); history.back(); }
    this._histId = null;
    this.style.pointerEvents = "none";
    const finish = () => {
      if (this._open) return; // közben újra megnyílt
      this.remove();
      this.style.pointerEvents = "";
      this._ct.replaceChildren();
      this._card = null;
      this._meta = null;
      this.dispatchEvent(new CustomEvent("house-dialog-closed"));
    };
    if (instant) { for (const x of this.shadowRoot.getAnimations()) x.cancel(); finish(); } else this._grow(false, finish);
  }

  // kinövés / visszahúzódás: transform + opacity, a mozgás idejére .mv (elmosás nélkül); a háttér csak megjelenik / elhalványul
  _grow(open, done) {
    const dlg = this._dlg;
    if (calm()) { done?.(); return; }
    if (this._from) {
      const a = dlg.getBoundingClientRect();
      dlg.style.transformOrigin = `${Math.round(this._from.x - a.left)}px ${Math.round(this._from.y - a.top)}px`;
    } else dlg.style.transformOrigin = "";
    dlg.classList.add("mv");
    const kf = open ? POP_KEYFRAMES : POP_KEYFRAMES.slice().reverse();
    const an = play(dlg, kf, open ? { duration: POP_MS, easing: POP_EASE } : { duration: CLOSE_MS, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" });
    play(this._scrim, open ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: open ? 220 : CLOSE_MS, easing: "ease-out", fill: open ? "none" : "forwards" });
    let ended = false;
    const gen = (this._gen = (this._gen || 0) + 1); // egy későbbi mozgás (pl. zárás közbeni újranyitás) után a régi vége már nem nyúl az ablakhoz
    const end = () => {
      if (ended) return;
      ended = true;
      if (gen !== this._gen) { done?.(); return; }
      dlg.classList.remove("mv");
      dlg.style.transformOrigin = "";
      if (!open) for (const x of this.shadowRoot.getAnimations()) x.cancel(); // a forwards-kitöltés ne maradjon a következő nyitásra
      done?.();
    };
    if (!an) { end(); return; }
    an.addEventListener("finish", end);
    an.addEventListener("cancel", end);
  }
}

defineElement("house-frame-dialog", HouseFrameDialog);
