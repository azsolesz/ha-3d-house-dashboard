// A browser_mod ablakok nyitása: az ablak a megérintett ikonból nő ki. A keretből induló ablakok a keret saját ablakában nyílnak (dialogs.js,
// frame-dialog.js – ugyanezzel a mozgással, az itt megjegyzett érintési helyről: takeTap); ez a rész a browser_mod-on maradó ablakoknak kell (a
// saját ablak tartaléka). A házból nyíló ablakok (szobaablak, kamera, porszívó …) a megérintett ikonból nőnek ki (house-view/styles.js: .pop,
// @keyframes pop). A dokkból, a fejlécből és a Több panelből nyíló browser_mod ablakok (személy, naptár, előrejelzés, bevásárlás, beállítások …)
// is a megérintett elemből nőnek ki, nem a HA saját, középről induló párbeszédablak-mozgásával, hanem ugyanazzal a mozgással (méret .4 → 1, 340
// ms, ugyanaz a görbe, az átlátszóság a 60 %-nál telik ki).
//
// Hogyan működik: a keret elfogó fázisban megjegyzi az utolsó érintés helyét (a megérintett gomb / chip / csempe közepét, az érintés pillanatában
// mérve, mert a Több panel a választás után bezárul). A browser_mod „browser-mod-popup-opened” eseményére (ha az érintés legfeljebb 1,5 mp-e volt)
// a párbeszédablak felülete (browser-mod-popup › ha-dialog › wa-dialog › dialog[part=dialog]; HA 2026.11 / browser_mod 3.4.2) onnan nő ki. A
// mozgás idejére az üveg elmosás nélküli sötét felület (a közös szabály: mozgó üveg nem mos el, mert minden képkockán újraszámolna), a végén
// visszaáll. Érintés nélkül nyíló ablaknál (automatika, értesítés) és csökkentett mozgásnál a HA saját nyitása marad. Ha a HA vagy a browser_mod
// felépítése változik és a felület nem található, szintén a HA saját nyitása marad (hiba nélkül).
import { calm, play } from "../common/animations.js";

// a szobaablak nyitása (house-view/styles.js .pop); a keret saját ablaka (frame-dialog.js) is ezzel nő ki
export const POP_MS = 340, POP_EASE = "cubic-bezier(.2,.9,.3,1.12)";
const TAP_MAX_AGE = 1500;
export const POP_KEYFRAMES = [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, offset: .6 }, { opacity: 1, transform: "none" }];

// a megérintett elem: az esemény útjának első, gombnyi méretű eleme (a nagy dobozokat – keret, panel – átugorja)
function tapTarget(ev) {
  for (const n of ev.composedPath()) {
    if (!(n instanceof Element)) continue;
    if (n.localName === "house-dashboard-impl") break;
    const r = n.getBoundingClientRect();
    if (r.width >= 16 && r.height >= 16 && r.width <= 360 && r.height <= 240) return r;
  }
  return null;
}

// a párbeszédablak felülete (több képkockán át keresi: a browser_mod és a HA elemei egymás után rajzolnak)
async function dialogSurface(popup) {
  for (let i = 0; i < 6; i++) {
    const hd = popup?.shadowRoot?.querySelector("ha-dialog");
    const wd = hd?.shadowRoot?.querySelector("wa-dialog");
    const dl = wd?.shadowRoot?.querySelector("dialog[part~=dialog]") || wd?.shadowRoot?.querySelector("dialog");
    if (dl && dl.getBoundingClientRect().width > 0) return { hd, dl };
    await new Promise((r) => requestAnimationFrame(r));
  }
  return null;
}

// Visszatérés: { takeTap() } – az utolsó, legfeljebb 1,5 mp-es érintés helye ({ x, y }, egyszer adja ki); a keret saját ablaka
// (dialogs.js) ezzel nő ki ugyanonnan
export function installPopupGrow(host) {
  let tap = null;
  host.addEventListener("pointerdown", (ev) => {
    const r = tapTarget(ev);
    tap = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, t: performance.now() } : null;
  }, { capture: true, passive: true });
  const takeTap = () => {
    const from = tap;
    tap = null;
    return from && performance.now() - from.t <= TAP_MAX_AGE ? { x: from.x, y: from.y } : null;
  };
  const onOpen = async (ev) => {
    const from = takeTap();
    if (!from || calm()) return;
    const s = await dialogSurface(ev.detail?.popup);
    if (!s) return;
    const { hd, dl } = s, a = dl.getBoundingClientRect();
    dl.style.transformOrigin = `${Math.round(from.x - a.left)}px ${Math.round(from.y - a.top)}px`;
    hd.style.setProperty("--ha-dialog-surface-backdrop-filter", "none");
    hd.style.setProperty("--ha-dialog-surface-background", "rgba(18,22,28,.9)");
    const an = play(dl, POP_KEYFRAMES, { duration: POP_MS, easing: POP_EASE });
    const end = () => { dl.style.transformOrigin = ""; hd.style.removeProperty("--ha-dialog-surface-backdrop-filter"); hd.style.removeProperty("--ha-dialog-surface-background"); };
    if (!an) { end(); return; }
    an.addEventListener("finish", end); an.addEventListener("cancel", end);
  };
  // a browser_mod a betöltés után jelenik meg – ha még nincs, 2 mp-enként újra próbál (legfeljebb egy percig; mint a layout.js figyelője)
  let n = 0;
  const hook = () => {
    const bm = window.browser_mod;
    if (bm?.addEventListener) { bm.addEventListener("browser-mod-popup-opened", onOpen); return; }
    if (++n < 30) setTimeout(hook, 2000);
  };
  hook();
  return { takeTap };
}
