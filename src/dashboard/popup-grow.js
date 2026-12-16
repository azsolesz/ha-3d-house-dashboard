// house-dashboard-impl – a browser_mod ablakok nyitása (ikonból kinövés).
// A keretből induló ablakok a keret saját ablakában nyílnak (dialogs.js, frame-dialog.js – ugyanezzel a mozgással, az itt
// megjegyzett érintési helyről: takeTap); ez a rész a browser_mod-on maradó ablakoknak kell (a saját ablak tartaléka).
// A házból nyíló ablakok (szobaablak, kamera, porszívó …) a megérintett ikonból nőnek ki (house-view/styles.js: .pop, @keyframes pop). A dokkból,
// a fejlécből és a Több panelből nyíló browser_mod ablakok (személy, naptár, előrejelzés, bevásárlás, beállítások …) is
// a megérintett elemből nőnek ki (nem a HA saját, középről induló párbeszédablak-mozgásával), ugyanazzal a mozgással (méret .4 → 1, 340 ms,
// ugyanaz a görbe, az átlátszóság a 60 %-nál telik ki).
//
// Hogyan: a keret elfogó fázisban megjegyzi az utolsó érintés helyét (a megérintett gomb / chip / csempe közepét – az érintés pillanatában
// mérve, mert a Több panel a választás után bezárul). A browser_mod „browser-mod-popup-opened” eseményére (ha az érintés ≤ 1,5 mp-e volt)
// a párbeszédablak felülete (browser-mod-popup › ha-dialog › wa-dialog › dialog[part=dialog]; HA 2026.11 / browser_mod 3.4.2, élőben nézve)
// onnan nő ki. A mozgás idejére az üveg elmosás nélküli sötét felület (a közös szabály: mozgó üveg nem mos el – minden képkockán újraszámolna),
// a végén visszaáll. Érintés nélkül nyíló ablak (automatika, értesítés) és csökkentett mozgás: a HA saját nyitása marad. Ha a HA / browser_mod
// felépítése változik és a felület nem található: szintén a HA saját nyitása (hiba nélkül).
import { popupSurface, browserMod } from "../common/ha-compat.js";
import { calm, play } from "../common/animations.js";

// a szobaablak nyitása (house-view/styles.js .pop); a keret saját ablaka (frame-dialog.js) is ezzel nő ki
export const POP_MS = 340, POP_EASE = "cubic-bezier(.2,.9,.3,1.12)";
const TAP_MAX_AGE = 1500;
export const POP_KEYFRAMES = [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, offset: .6 }, { opacity: 1, transform: "none" }];
export const CLOSE_MS = 200; // a záró visszahúzódás ideje (a házkép ablakaié is 0,2 mp)

// A keret saját ablakainak (frame-dialog.js, chip-sheet.js) kinövése / visszahúzódása: transform + opacity a from pontból (képernyő-koordináta,
// null: középről), a mozgás idejére .mv (elmosás nélkül); a háttér csak megjelenik / elhalványul. cancelAll: záráskor a forwards-kitöltés
// levétele (a következő nyitás tiszta legyen). Egy későbbi mozgás (pl. zárás közbeni újranyitás) után a régi vége már nem nyúl az ablakhoz.
export function growDialog(dlg, scrim, from, open, done, cancelAll) {
  if (calm()) { done?.(); return; }
  if (from) {
    const a = dlg.getBoundingClientRect();
    dlg.style.transformOrigin = `${Math.round(from.x - a.left)}px ${Math.round(from.y - a.top)}px`;
  } else dlg.style.transformOrigin = "";
  dlg.classList.add("mv");
  const kf = open ? POP_KEYFRAMES : POP_KEYFRAMES.slice().reverse();
  const an = play(dlg, kf, open ? { duration: POP_MS, easing: POP_EASE } : { duration: CLOSE_MS, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" });
  play(scrim, open ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: open ? 220 : CLOSE_MS, easing: "ease-out", fill: open ? "none" : "forwards" });
  let ended = false;
  const gen = (dlg._growGen = (dlg._growGen || 0) + 1);
  const end = () => {
    if (ended) return;
    ended = true;
    if (gen !== dlg._growGen) { done?.(); return; }
    dlg.classList.remove("mv");
    dlg.style.transformOrigin = "";
    if (!open) cancelAll();
    done?.();
  };
  if (!an) { end(); return; }
  an.addEventListener("finish", end);
  an.addEventListener("cancel", end);
}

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
    const { hd, dl } = popupSurface(popup);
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
    const bm = browserMod();
    if (bm?.addEventListener) { bm.addEventListener("browser-mod-popup-opened", onOpen); return; }
    if (++n < 30) setTimeout(hook, 2000);
  };
  hook();
  return { takeTap };
}
