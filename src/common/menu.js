import { escapeHtml } from "./core/format.js"; // közvetlenül, nem a data.js gyűjtőn át: az a szobapanelbe a ház fölösleges kódját is behúzná
import { DESIGN_TOKENS_CSS } from "./design.js";

// =====================================================================================================================
// menu.js – a dashboard saját lenyíló listája.
// openMenu(gomb, [[érték, felirat], ...], mostani, (érték) => ...): üveg lista a gomb alatt (ha ott nem fér el: fölötte).
// A böngésző <select> listája a tableten nem illett a dizájnhoz – új választóhoz mindig ezt használd.
// =====================================================================================================================
// A document.body-ra kerül (a csempék üvegpaneljei és a görgetett oldal levágnák), a gomb alá vagy – ha ott nem fér el – fölé nyílik.
// Felugró üveg (a közös --d-* változók a :host-on – a lista a body-ra nyílik, ahol a kártya változói nincsenek), 46 px magas sorok, a kijelölés
// semleges (fehér lencse és pipa; az arany csak hangsúly); kívülre koppintva, Esc-re vagy görgetésre bezárul.
// o.solid: élő elmosás nélkül, telt háttérrel – a gyenge fali panelnek (room-panel: ott nincs backdrop-filter)
let menuHost = null;
export function closeMenu() { menuHost?._close?.(); }
export function openMenu(anchor, opts, cur, onPick, o = {}) {
  closeMenu();
  const host = /** @type {any} */ ((menuHost = document.createElement("div"))), root = host.attachShadow({ mode: "open" });
  const r = anchor.getBoundingClientRect(), vh = window.innerHeight, vw = window.innerWidth;
  const need = Math.min(opts.length * 46 + 12, 340), below = vh - r.bottom - 12, up = below < need && r.top - 12 > below;
  const maxH = Math.max(120, Math.min(340, (up ? r.top : below) - 8)), w = Math.max(r.width, 190), left = Math.max(8, Math.min(vw - w - 8, r.left));
  root.innerHTML = `<style>
    :host { position: fixed; inset: 0; z-index: 2147483000; ${DESIGN_TOKENS_CSS} font-family: var(--house-font, "Inter", Roboto, system-ui, sans-serif); }
    .m { position: fixed; left: ${left}px; min-width: ${w}px; max-width: min(360px, calc(100vw - 16px)); ${up ? `bottom: ${vh - r.top + 6}px` : `top: ${r.bottom + 6}px`}; max-height: ${maxH}px; overflow-y: auto; scrollbar-width: none; padding: 6px; box-sizing: border-box;
      border-radius: var(--d-r-panel); ${o.solid ? "background: linear-gradient(180deg, rgb(26,30,38), rgb(16,19,25));"
        : "background: var(--d-pop-bg); -webkit-backdrop-filter: var(--d-blur); backdrop-filter: var(--d-blur);"}
      border: 1px solid var(--d-line); box-shadow: var(--d-hl), 0 10px 30px rgba(0,0,0,.45);
      transform-origin: 50% ${up ? "100%" : "0%"}; animation: in .16s cubic-bezier(.2,.8,.3,1); }
    .m::-webkit-scrollbar { display: none; }
    @keyframes in { from { opacity: 0; transform: scale(.94) translateY(${up ? "6px" : "-6px"}); } }
    button { animation: row .22s cubic-bezier(.2,.8,.3,1) backwards; animation-delay: calc(40ms + var(--i) * 22ms); }
    @keyframes row { from { opacity: 0; transform: translateY(-5px); } }
    button { display: flex; align-items: center; gap: 10px; width: 100%; height: 46px; padding: 0 14px; border: 0; border-radius: 22px; background: none; color: var(--d-t2);
      font: inherit; font-size: 15px; font-weight: 500; text-align: left; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: background .15s; }
    button span { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    button:active { background: var(--d-pressed); }
    button.on { color: #fff; background: var(--d-sel-bg); box-shadow: var(--d-sel-sh); }
    button.on::after { content: ""; flex: none; width: 6px; height: 11px; margin: -3px 4px 0 0; border-right: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(45deg); }
    @media (prefers-reduced-motion: reduce) { .m, button { animation: none; } }
  </style><div class="m" role="listbox">${opts.map(([v, l], i) => `<button role="option" data-i="${i}" style="--i:${i}" class="${v === cur ? "on" : ""}"><span>${escapeHtml(l)}</span></button>`).join("")}</div>`;
  const onKey = (ev) => { if (ev.key === "Escape") host._close(); };
  const onScroll = (ev) => { if (!ev.composedPath().includes(host)) host._close(); };
  host._close = () => {
    if (menuHost === host) menuHost = null;
    anchor.classList.remove("open");
    removeEventListener("keydown", onKey, true); removeEventListener("scroll", onScroll, true); removeEventListener("resize", host._close);
    host.remove();
  };
  host.addEventListener("click", (ev) => {
    const b = ev.composedPath().find((/** @type {any} */ n) => n.dataset?.i != null);
    host._close();
    if (b) onPick(opts[+b.dataset.i][0]);
  });
  addEventListener("keydown", onKey, true); addEventListener("scroll", onScroll, true); addEventListener("resize", host._close);
  anchor.classList.add("open");
  // Felugró ablakban (browser_mod / HA: modális <dialog> a böngésző legfelső rétegében) a body-ra tett lista az ablak MÖGÉ kerülne, és
  // koppintani sem lehetne rá (az ablakon kívül minden tétlen). Ilyenkor a lista a gomb saját árnyék-DOM-jába kerül (így az ablak része),
  // és popoverként a legfelső rétegbe (így a kártya üvegpanelje nem vágja le, és nem tolja el).
  let dlg = null;
  for (let n = anchor; n && !dlg; n = n.assignedSlot || n.parentNode || n.host) if (n.localName === "dialog" && n.open && n.matches(":modal")) dlg = n;
  const home = dlg && host.showPopover ? anchor.getRootNode() : null;
  if (home && home !== document) {
    host.setAttribute("popover", "manual");
    host.style.cssText = "width: auto; height: auto; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: none; overflow: visible; color: inherit;";
    home.appendChild(host);
    try { host.showPopover(); } catch (e) { host.removeAttribute("popover"); document.body.appendChild(host); }
  } else document.body.appendChild(host);
  const m = /** @type {HTMLElement} */ (root.querySelector(".m"));
  const over = m.getBoundingClientRect().right - (vw - 8); // a szöveghez szélesedő lista ne lógjon ki jobbra
  if (over > 0) m.style.left = `${Math.max(8, left - over)}px`;
  root.querySelector(".on")?.scrollIntoView({ block: "nearest" });
}

