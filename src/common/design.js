// design.js – a ház dizájnrendszerének közös része: a változók (DESIGN_TOKENS_CSS), az ikonbőr és az üveg módja.
// A szabálykönyv:. Nincs dizájnváltó: a 2026-os kinézet az egyetlen.
// IKONBŐR. A kód több száz helyen <ha-icon icon="mdi:…">-t ír ki, név szerint keresi, cseréli és animálja őket. Ezeket nem írjuk át
// a Solar-rajzok CSS-ből kerülnek rájuk. Az oldal gyökerére ikononként két változó kerül (a rajz adat-URL-je: --hi-<név> = vonalas
// -hi-<név>-on = kéttónusú telt), a megosztott szabályok pedig ezt maszkként a <ha-icon>-ra festik, az eredeti rajzot elrejtve (a HA
// ikonja a --icon-primary-color színével rajzol). Így az ikoncsere (setAttribute("icon")), a méret (--mdc-icon-size), a szín (color)
// és minden animáció változatlanul működik. Amihez nincs megfelelő (icons.js MDI_TO_ICON), az MDI marad.
//   adoptSharedStyles(gyökér) az ikonbőr és az üveg megosztott stíluslapja a komponens árnyék-DOM-jába (a szabályok fajsúlya nulla
//                               a komponens saját szabályai mindig erősebbek); minden saját komponens az attachShadow után hívja
//   iconOnCss("választó") a „bekapcsolt” állapot telt ikonjai, pl. iconOnCss(".seg button.on")
// ÜVEG. glass: "pre" (a keret beállítása) = előre elmosott háttér élő elmosás (backdrop-filter) helyett; nélküle élő elmosás.
//   setGlass("pre") / setGlass("") a kapcsoló az oldal gyökerén (html[data-house-glass]); currentGlass() a mostani érték
import { POPUP_SCRIM } from "./popup-scrim.js";
import { MDI_TO_ICON, iconDataUrl, hasIcon } from "./icons.js";

const ROOT = document.documentElement, STYLE_ID = "house-design-vars";

// a közös változók – a komponens :host-jára: :host { ${DESIGN_TOKENS_CSS} }
export const DESIGN_TOKENS_CSS = `--d-scrim: ${POPUP_SCRIM}; --d-surface: rgba(255,255,255,.05); --d-raised: rgba(255,255,255,.09); --d-pressed: rgba(255,255,255,.14); --d-track: rgba(255,255,255,.12);
        --d-line: rgba(255,255,255,.08); --d-hl: inset 0 1px 0 rgba(255,255,255,.10); --d-t2: rgba(255,255,255,.72); --d-t3: rgba(255,255,255,.5);
        --d-r-panel: 28px; --d-r-block: 18px; --d-r-inner: 12px; --d-r-pill: 999px;
        --d-pop-bg: linear-gradient(180deg, rgba(24,28,36,.72), rgba(14,17,23,.80)); --d-blur: blur(22px) saturate(160%);
        --d-label-size: 12px; --d-label-weight: 600; --d-label-track: .09em;
        --pc-pad: 20px; --pc-gap: 16px; --pc-hd-gap: 14px; --pc-ico: 50px; --pc-ico-font: 26px; --pc-title: 21px; --pc-sub: 13px; --pc-x: 48px;
          --pc-x-ico: 20px; /* a felugró ablakok közös kerete (popup-chrome.js) */
        --d-off: 154,163,173; --d-light: 240,198,116; --d-heat: 240,138,93; --d-cool: 111,168,220; --d-device: 169,155,214; --d-cover: 184,196,208;
        --d-hum: 126,196,230; --d-ok: 140,197,154; --d-warn: 242,184,75; --d-crit: 239,107,94; --d-accent: 230,194,122;
        --d-sel-bg: linear-gradient(180deg, rgba(255,255,255,.17), rgba(255,255,255,.10));
          --d-sel-sh: inset 0 1px 0 rgba(255,255,255,.16), 0 4px 14px rgba(0,0,0,.25); /* semleges választó kiválasztott eleme (a szintválasztó lencséje;
          a választó fehér, az állapot a saját színével, az arany csak hangsúly) */`;

// a csomagban meglévő rajzú célikonok (a szobapanel csomagja csak a saját ikonjait viszi, a többi csomag mindet)
const SKIN_ENTRIES = Object.entries(MDI_TO_ICON).filter(([, name]) => hasIcon(name));

// az ikonok rajzai az oldal gyökerén, célikononként egyszer. Egy oldalon több csomag is futhat (a kártyák + dashboard és a szobapanel
// mindenhol betöltődik), eltérő ikonkészlettel. Ezért mindegyik csak a még hiányzó rajzokat teszi fel, nem az első nyer – különben a kisebb
// készlet után induló csomag ikonjai üresen maradnának. A már feltett nevek közös nyilvántartása a window-on van.
let rootVarsDone = false;
function installRootVars() {
  if (rootVarsDone) return;
  rootVarsDone = true;
  const done = (/** @type {any} */ (window).__houseIconVars ||= new Set()), first = !document.getElementById(STYLE_ID);
  const rows = [...new Set(SKIN_ENTRIES.map(([, name]) => name))].filter((name) => !done.has(name)).map((name) => {
    done.add(name);
    return `--hi-${name}:${iconDataUrl(name)};--hi-${name}-on:${iconDataUrl(name, true)};`;
  });
  if (!first && !rows.length) return;
  const st = document.createElement("style");
  st.id = first ? STYLE_ID : `${STYLE_ID}-${document.querySelectorAll(`style[id^="${STYLE_ID}"]`).length}`;
  st.textContent = `:root{${first ? "--hi-hide:transparent;--hi-paint:currentColor;--hi-display:inline-flex;" : ""}${rows.join("")}}`;
  document.head.appendChild(st);
}

// az ikonbőr szabályai (lásd a fejlécet); a :where() miatt nulla a fajsúlyuk. Rajz nélküli célra nincs szabály: ott az MDI marad
// --hi-on: a telt (bekapcsolt) rajz – az iconOnCss választó-szintű szabálya ebből veszi
const SKIN_RULES = SKIN_ENTRIES.map(([mdi, name]) =>
  `:where(ha-icon[icon="mdi:${mdi}"]){--icon-primary-color:var(--hi-hide);display:var(--hi-display,inline);background-color:var(--hi-paint);` +
  `-webkit-mask:var(--hi-${name}) center/contain no-repeat;mask:var(--hi-${name}) center/contain no-repeat;--hi-on:var(--hi-${name}-on)}`).join("\n");

// ELŐRE ELMOSOTT HÁTTÉR („álüveg”, glass: "pre") – élő elmosás (backdrop-filter) helyett az üveglapok a háttérkép egyszer
// elmosott másolatát mutatják a saját helyükön: a színezés (ugyanazok az átlátszóságok) + alatta a --house-preblur réteg. Ezt a keret írja
// az oldal gyökerére (dashboard/weather-background.js _preblur: url + a kép helye a nézetben, fixed – így minden elem a mögötte lévő darabot
// mutatja, elemenkénti számolás nélkül). Amíg nincs kész kép: matt kitöltés. A felvett lap a komponens saját stílusa után jön, az !important a
// saját :host / elem-szintű változóit is felülírja. A kártya- és a dashboard-csomag a modul saját példányát hordja: a váltásról
// dokumentum-esemény értesít minden példányt (house-glass-change), és mindegyik a saját lapját kapcsolja.
const PRE_FALLBACK = "linear-gradient(rgba(16,20,28,.84), rgba(16,20,28,.84))";
const pre = (tint) => `${tint}, var(--house-preblur, ${PRE_FALLBACK}) !important`;
const PRE_RULES = `:host, *, *::before, *::after { -webkit-backdrop-filter: none !important; backdrop-filter: none !important;
  --d-blur: none !important; --glass-blur: none !important; --house-blur: none !important; --ha-card-backdrop-filter: none !important;
  --glass-bg: ${pre("linear-gradient(rgba(16,20,28,.55), rgba(16,20,28,.55))")}; --surf-1: ${pre("linear-gradient(rgba(16,20,28,.55), rgba(16,20,28,.55))")};
  --house-card-bg: ${pre("linear-gradient(rgba(16,20,28,.55), rgba(16,20,28,.55))")}; --glass-bg-2: ${pre("linear-gradient(rgba(14,18,25,.74), rgba(14,18,25,.74))")};
  --d-pop-bg: ${pre("linear-gradient(180deg, rgba(24,28,36,.72), rgba(14,17,23,.80))")}; --pop-bg: ${pre("linear-gradient(180deg, rgba(24,28,36,.72), rgba(14,17,23,.80))")}; }`;
export const currentGlass = () => ROOT.dataset.houseGlass || "";
let skinSheet = null, preSheet = null;
const syncGlass = () => { if (preSheet) preSheet.disabled = currentGlass() !== "pre"; };
document.addEventListener("house-glass-change", syncGlass);
export function setGlass(name) {
  const value = name ? String(name) : "";
  if (currentGlass() === value) return;
  if (value) ROOT.dataset.houseGlass = value; else delete ROOT.dataset.houseGlass;
  document.dispatchEvent(new Event("house-glass-change"));
}

// A szabályok (kb. 50 kB) egyetlen megosztott stíluslapban élnek, amelyet minden árnyék-DOM csak „felvesz” (adoptedStyleSheets) – így a
// böngésző egyszer értelmezi őket, nem komponensenként. Konstruálható stíluslap nélkül (régi Safari) sima <style> kerül be, üveg nélkül.
export function adoptSharedStyles(root) {
  if (!root || root._houseSkin) return;
  root._houseSkin = true;
  installRootVars();
  try {
    if (!skinSheet) { skinSheet = new CSSStyleSheet(); skinSheet.replaceSync(SKIN_RULES); preSheet = new CSSStyleSheet(); preSheet.replaceSync(PRE_RULES); syncGlass(); }
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, skinSheet, preSheet];
  } catch (e) {
    const st = document.createElement("style");
    st.textContent = SKIN_RULES;
    root.appendChild(st);
  }
}

// a megadott választó alatti ikonok a telt (bekapcsolt) rajzot kapják. names: csak ezek az mdi-nevek (a többi ikon a választó alatt vonalas
// marad); nélküle minden Solar-ikon – egyetlen szabállyal (a --hi-on változóból; azonos fajsúly, mint a nevenkénti szabályoké). Ikononként külön
// szabály ~346 szabály, komponensenként kb. 100 kB CSS lenne
export const iconOnCss = (selector, names) => !names
  ? `${selector} ha-icon[icon]{-webkit-mask-image:var(--hi-on);mask-image:var(--hi-on)}`
  : names.filter((mdi) => MDI_TO_ICON[mdi] && hasIcon(MDI_TO_ICON[mdi])).map((mdi) =>
    `${selector} ha-icon[icon="mdi:${mdi}"]{-webkit-mask-image:var(--hi-${MDI_TO_ICON[mdi]}-on);mask-image:var(--hi-${MDI_TO_ICON[mdi]}-on)}`).join("\n");
