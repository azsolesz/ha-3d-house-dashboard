import { handleAction } from "./ha-compat.js";
import { DESIGN_TOKENS_CSS } from "./design.js";

// =====================================================================================================================
// glass.js – a saját kártyák közös stílus-építőelemei és koppintás-segédei:
//   GLASS_CARD_CSS     az infó-kártyák (időjárás, naptár) üveg-kerete, görgethető listái
//   HOST_TOKENS_CSS    a közös --d-* változók a :host-on (a kártya stíluslapjába kell, ha a kereten kívül is megjelenhet)
//   PANEL_CSS          a saját üvegpanelt rajzoló kártyák (Zigbee, szakasz, beállítások) kerete és halk címe (.hd)
//   POPUP_TOKENS       a browser_mod ablakba nyíló kártyák (havi naptár, előrejelzés) változói
//   bindTap, bindScrollFade, tappedClass, runTapAction   koppintás (görgetés után nem nyit), görgetési halványítás, HA-művelet
// A dizájn elve: vonalak helyett halvány kitöltés; az üveg sötétsége a keret változóiból jön.
// =====================================================================================================================
// Az elmosott üveg (backdrop-filter) a tablet böngészőjében a lekerekítésen túl is látszott (szögletes sarok a kártya mögött), ezért a
// clip-path pontosan a lekerekítés mentén vág; a külső árnyék a :host-on van, mert azt a vágás nem érinti.
export const GLASS_CARD_CSS = `:host { display: block; border-radius: var(--house-radius, 28px); box-shadow: var(--house-host-sh, var(--glass-sh, none)); }
      ha-card { position: relative; padding: 14px 14px 10px; box-sizing: border-box; cursor: pointer; color: var(--primary-text-color, #eef1f5);
        background: var(--house-card-bg, rgba(16,20,28,.55)); border: 1px solid var(--d-line); border-radius: var(--house-radius, 28px);
        -webkit-backdrop-filter: var(--house-blur, blur(16px) saturate(160%)); backdrop-filter: var(--house-blur, blur(16px) saturate(160%));
        clip-path: inset(0 round var(--house-radius, 28px)); overflow: hidden;
        box-shadow: var(--glass-hl, none); font-variant-numeric: tabular-nums; -webkit-tap-highlight-color: transparent; }
      .wait { padding: 20px 0; text-align: center; font-size: 13px; color: var(--d-t2); }
      /* görgethető listák: rejtett görgetősáv, elhalványulás azon a szélen, ahol van még tartalom (--fd: 180deg függőleges, 90deg vízszintes) */
      .sc { overscroll-behavior: contain; scrollbar-width: none; --fd: 180deg; }
      .sc::-webkit-scrollbar { display: none; }
      .sc.fe:not(.fs) { -webkit-mask-image: linear-gradient(var(--fd), #000 calc(100% - 28px), transparent); mask-image: linear-gradient(var(--fd), #000 calc(100% - 28px), transparent); }
      .sc.fs:not(.fe) { -webkit-mask-image: linear-gradient(var(--fd), transparent, #000 28px); mask-image: linear-gradient(var(--fd), transparent, #000 28px); }
      .sc.fs.fe { -webkit-mask-image: linear-gradient(var(--fd), transparent, #000 28px, #000 calc(100% - 28px), transparent);
        mask-image: linear-gradient(var(--fd), transparent, #000 28px, #000 calc(100% - 28px), transparent); }
      /* kapszula-gomb a kártya sarkában (a naptár részlet-nézetének Bezár gombja) */
      .pill { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px 0 8px; box-sizing: border-box; border-radius: 999px; cursor: pointer;
        border: 1px solid transparent; background: var(--d-raised); color: var(--primary-text-color, #eef1f5);
        font: inherit; font-size: var(--fs-s, 14px); font-weight: 500; --mdc-icon-size: 18px; -webkit-tap-highlight-color: transparent; transition: transform .12s, background .2s; }
      .pill:active { transform: scale(.95); background: var(--d-pressed); }
`;
// a keret változói a browser_mod ablakokba nyíló saját kártyákhoz (house-month-card, house-forecast-card): az ablak a dashboardon kívül nyílik,
// oda a keret változói nem öröklődnek – a :host-ra kell tenni őket
export const POPUP_TOKENS = `--c-accent: #e6c27a; --rgb-accent: 230,194,122; --c-crit: #ef6b5e; --c-hum: #7ec4e6; --c-light: #f0c674; --c-heat: #f08a5d; --c-cool: #6fa8dc;
        --line: transparent; --line-2: rgba(255,255,255,.12); --txt-2: rgba(255,255,255,.72); --txt-3: rgba(255,255,255,.5);
        --fs-xs: 12px; --fs-s: 14px; --fs-m: 17px; --fs-l: 22px; --fs-xl: 34px; --r-tile: 18px; --r-inner: 12px; --r-pill: 999px;
        --glass-hl: none; --ease-out: cubic-bezier(.2,.8,.2,1);`;
// koppintás a saját kártyákon: mint a HA-kártyáké (fire-dom-event → ll-custom, pl. browser_mod ablak), különben more-info. Görgetés után ne nyíljon
// meg az ablak: csak a (szinte) helyben maradó érintés koppintás; fn(e) – e.composedPath()-ból látszik, hová koppintottak
export const bindTap = (card, fn) => {
  let pd = null;
  card.addEventListener("pointerdown", (e) => { pd = [e.clientX, e.clientY]; });
  card.addEventListener("click", (e) => { if (!pd || Math.hypot(e.clientX - pd[0], e.clientY - pd[1]) < 10) fn(e); });
};
// görgethető lista (.sc) elhalványulásai: fs = van még előtte, fe = van még utána; x: vízszintes. Visszaadja az újraszámolót: ha a tartalom
// magassága görgetés nélkül változik (később betöltődő lista), a gazda hívja
export const bindScrollFade = (el, x) => {
  const f = () => {
    const a = x ? el.scrollLeft : el.scrollTop, v = x ? el.clientWidth : el.clientHeight, t = x ? el.scrollWidth : el.scrollHeight;
    el.classList.toggle("fs", a > 4);
    el.classList.toggle("fe", a + v < t - 4);
  };
  el.addEventListener("scroll", f, { passive: true });
  f();
  return f;
};
// a hosszan nyomandó elem kerete 1 mp alatt körbefut (a.rg réteg; a nyomás alatt az elem „hold” osztályú – bindHold) – a főoldal chipjei
// (vendég mód, éjszakai mód) és a Számlák ablak „Befizettem” gombja közös stílusa; sel: az elem, radius: a lekerekítése, színe: --cc
export const holdRingCss = (sel, radius) => `
      ${sel} .rg { position: absolute; border-radius: ${radius}; border: 2px solid rgb(var(--cc)); clip-path: inset(0 100% 0 0); opacity: 0; pointer-events: none;  inset: 0; }
      ${sel}.hold .rg { opacity: 1; clip-path: inset(0 0 0 0); transition: clip-path 1s linear; }`;
// hosszú nyomás (pl. a kapu nyitása): csak az elsődleges mutató (egy ujj, bal egérgomb) indítja; amíg fut, újabb érintés nem indít másodikat, és
// csak ugyanannak a mutatónak az elengedése / elhagyása / megszakítása számít. Különben két ujjnál vagy tenyérnél a második lenyomás felülírná
// az időzítőt, az első árván lefutna, és egy rövid érintés is nyitná a kaput. onHold: az idő letelte; onShort: korábbi elengedés (tájékoztatás);
// a nyomás alatt az elem „hold” osztályt kap. prevent: a lenyomás alapműveletét is tiltja (kijelölés, egér-utánzat)
export const bindHold = (el, ms, onHold, onShort, prevent = false) => {
  let t = null, pid = null;
  const stop = () => { clearTimeout(t); t = null; pid = null; el.classList.remove("hold"); };
  el.addEventListener("pointerdown", (ev) => {
    if (t || !ev.isPrimary || ev.button > 0) return;
    if (prevent) ev.preventDefault();
    pid = ev.pointerId;
    el.classList.add("hold");
    t = setTimeout(() => { stop(); onHold(); }, ms);
  });
  el.addEventListener("pointerup", (ev) => { if (ev.pointerId !== pid) return; const short = !!t; stop(); if (short) onShort?.(); });
  for (const type of ["pointerleave", "pointercancel"]) el.addEventListener(type, (ev) => { if (ev.pointerId === pid) stop(); });
  el.addEventListener("contextmenu", (ev) => ev.preventDefault());
};
// a koppintott rész: az első olyan elem az útvonalon, amelynek ez az osztálya van
export const tappedClass = (e, ...cls) => cls.find((c) => e.composedPath().some((n) => n.classList?.contains(c)));
// a közös értelmező (ha-compat: handleAction) – minden HA-művelet működik (navigate, perform-action, toggle …); művelet
// nélkül (vagy ismeretlen műveletnél) more-info. hass: a toggle / perform-action-höz (a kártya _hass-a).
export const runTapAction = (el, a, entity, hass = el._hass) => {
  if (a?.action === "none") return;
  handleAction(el, hass, a?.action ? a : { action: "more-info" }, entity);
};

// a közös --d-* változók a kártya :host-ján (a keretben öröklődnek, de a kártya a kereten kívül – browser_mod ablakban, más dashboardon – is megjelenhet)
export const HOST_TOKENS_CSS = `
      :host { ${DESIGN_TOKENS_CSS} }`;
// a saját üvegpanelt rajzoló kártyák kerete és halk címe (balra, kicsi, nagybetűs – a tartalom vezeti a szemet); a kártya stíluslapjának végére
// kerül
export const PANEL_CSS = `${HOST_TOKENS_CSS}
      ha-card { border-color: var(--d-line); }
      .hd { justify-content: flex-start; height: 24px; margin: 2px 6px 10px; gap: 7px; font-size: var(--d-label-size); font-weight: var(--d-label-weight);
        letter-spacing: var(--d-label-track); text-transform: uppercase; color: var(--d-t3); --mdc-icon-size: 16px; }`;
