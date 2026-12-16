// house-dashboard-impl – a keret koppintásai: a fekete doboz nyoma, gombok, dokk, chipek; hosszú nyomásra a kapu és a bezárható chipek;
// a nézetek house-toast eseménye, a buborék visszavonása, az oldal automatikus bezárásának újraindítása.
// Önálló rész: a saját állapota a koppintás-nyom időzítője; a kerettel a host felületen beszél (house-dashboard.js _interaction).
// A parancsküldés (call) és a HA-műveletek (action) a keret szolgáltatásai (house-dashboard.js _call / _action). Nyilvános: bind, bindChipHold, dispose.
import { flightRecorderMark } from "../common/flight-recorder.js";
import { NIGHT_EXCEPTIONS } from "../common/helpers.js";
import { gateKnown } from "../common/gate.js";
import { bindHold } from "../common/glass.js";

/**
 * @typedef {object} InteractionHost
 * @property {() => any} frame  a keret gyökéreleme
 * @property {() => string} view  a látható nézet
 * @property {() => string} openPopupsText  a nyitott szintablakok („szint:ablak”, vesszővel; üres: nincs)
 * @property {() => any} floorsBox  a szinteket tartó elem (üres helyre koppintás)
 * @property {() => void} closeFloors  minden szint ablaka bezárul
 * @property {(v: string) => void} setView
 * @property {() => any} pages  a Több panel és az oldalak (pages.js)
 * @property {() => any} map  a hő- / páratérkép (heat-map.js)
 * @property {() => any} dock  a dokk gyorsgombjai (dock-actions.js)
 * @property {() => any} alarm  a riasztó (alarm.js)
 * @property {() => any} chipSheet  a „még N” chip ablaka (chip-sheet.js)
 * @property {() => any} config
 * @property {() => any} hass
 * @property {(domain: string, service: string, data: object, what?: string) => any} call
 * @property {(a: any, entity?: string) => void} action
 * @property {(text: string, undo?: any, label?: string) => void} showToast
 * @property {(name: string) => string} icon
 * @property {() => void} invalidateChips  a chipek a következő állapotrajzkor újra kirajzolódnak
 * @property {() => any} takeUndo  a buborék visszavonó művelete (és törlése)
 */
export class Interaction {
  /** @param {InteractionHost} host */
  constructor(host) { this._host = host; this._tapTraceTimer = null; }
  // a keret leválásakor a koppintás-nyom időzítője leáll
  dispose() { clearTimeout(this._tapTraceTimer); this._tapTraceTimer = null; }

  bind() {
    const H = this._host, fr = H.frame();
    // fekete doboz – minden koppintás nyoma, és 1 mp múlva, hogy túlélte (mi nyílt meg)
    fr.addEventListener("pointerdown", (ev) => {
      const path = ev.composedPath();
      const n = path.find((x) => typeof x.className === "string" && /^(mk|cdot|pop|rp-|nseg|dock|seg|hb|chip|more|pg)/.test(x.className)) || path[0];
      const ic = n?.querySelector?.("ha-icon")?.getAttribute("icon")?.replace("mdi:", "") || "";
      flightRecorderMark("koppintás", `${H.view()} ${n?.tagName?.toLowerCase() || "?"}.${String(n?.className?.baseVal ?? n?.className ?? "").split(" ")[0]} ${ic}`);
      clearTimeout(this._tapTraceTimer);
      this._tapTraceTimer = setTimeout(() => flightRecorderMark("+1 mp", H.openPopupsText() || "nincs ablak"), 1000);
    }, { capture: true, passive: true });
    fr.addEventListener("click", (ev) => {
      const path = ev.composedPath();
      // a beágyazott HA-kártyák saját kattintásai nem a dashboardé
      if (path.some((n) => n.classList?.contains("hac") || n.classList?.contains("info") || n.classList?.contains("hdrc"))) return;
      const t = ev.target.closest("button, [data-act], [data-v]");
      // üres helyre koppintva a nyitott ablakok bezárulnak
      if (!t && path[0] && (path[0] === fr || path[0] === H.floorsBox() || path[0].classList?.contains("hdr"))) { H.closeFloors(); H.pages().toggleMore(false); return; }
      if (!t) return;
      if (t.dataset.v) { H.pages().toggleMore(false); H.setView(t.dataset.v); return; }
      if (t.dataset.m) { H.map().set(H.map().mode() === t.dataset.m ? null : t.dataset.m); return; }
      if (t.dataset.cv) { H.dock().moveCovers(t.dataset.cv); return; }
      if (t.hasAttribute("data-off")) { H.dock().lightsOff(); if (t.closest(".more")) setTimeout(() => H.pages().toggleMore(false), 350); return; }
      if (t.hasAttribute("data-alarm")) { H.pages().toggleMore(false); H.alarm().toggle(); return; }
      if (t.hasAttribute("data-more")) { H.pages().toggleMore(); return; }
      if (t.dataset.pg) { H.pages().toggleMore(false); H.pages().show(t.dataset.pg); return; }
      if (t.hasAttribute("data-pgx")) { H.pages().show(null); return; }
      if (t.dataset.tog) { H.call("homeassistant", "toggle", { entity_id: t.dataset.tog }); return; } // hibakezeléssel
      if (t.hasAttribute("data-chips")) { H.pages().toggleMore(false); H.chipSheet().open(t); return; } // a „még N” ablaka (chip-sheet.js)
      if (t.dataset.hold) return; // a hosszú nyomást a bindChipHold kezeli
      if (t.dataset.act) { // a beállítás actions.<név> művelete (bell, day, reminders, bills, shopping, wifi, music)
        const cfg = H.config().actions[t.dataset.act];
        H.pages().toggleMore(false);
        if (cfg) H.action(cfg);
      }
    });
    // Kapu: 1 mp-ig nyomva tartva nyit (rövid koppintásra csak tájékoztat) – a közös hosszú nyomás (common/glass.js bindHold). Mozgó
    // kapunál (Nyílik / Záródik) egy rövid koppintás is megállítja; megállt vagy nyugvó kapunál újra 1 mp-es nyomás kell. (Dupla koppintás
    // nem fordít vissza: a kapunyitó szkript mode: single, utána pedig már „Megállt”.)
    const gateGo = (stop) => {
      if (!gateKnown(H.hass(), H.config().gate)) return H.showToast("A kapu állapota ismeretlen. Ellenőrizd a kameraképet.");
      navigator.vibrate?.(30);
      const [d, s] = H.config().gate.script.split(".");
      H.showToast(stop ? "Kapu: megállítás elküldve" : "Kapu: parancs elküldve");
      H.call(d, s, {}, "Kapu"); // hibakezeléssel – hiba esetén a buborék (aszinkron) felülírja az alábbit
    };
    const gateMoving = () => ["Nyílik", "Záródik"].includes(H.hass()?.states[H.config().gate.state]?.state);
    bindHold(fr.querySelector(".gate"), 1000, () => gateGo(gateMoving()),
      () => { if (gateMoving()) gateGo(true); else H.showToast(gateKnown(H.hass(), H.config().gate) ? "A kapu nyitásához tartsd nyomva 1 mp-ig" : "A kapu állapota ismeretlen."); });
    this.bindChipHold(fr.querySelector(".chips"));
    fr.addEventListener("house-toast", (e) => { e.stopPropagation(); H.showToast(e.detail.text, e.detail.undo); });
    fr.querySelector(".snack button").addEventListener("click", () => { const u = H.takeUndo(); H.showToast(""); u?.(); });
    // oldal: 2 perc érintés nélkül vissza a házhoz
    const pg = fr.querySelector(".page");
    for (const t of ["pointerdown", "wheel", "scroll"]) pg.addEventListener(t, () => H.pages().armTimeout(), { passive: true, capture: true });
    const pgb = pg.querySelector(".pg-b");
    pgb.addEventListener("scroll", () => pg.classList.toggle("sc", pgb.scrollTop > 4), { passive: true });
    // nincs nézetváltás vízszintes pöccintéssel – csak a dokk szintválasztója; a „Kívül” nézetben a húzás forgat
  }

  // hosszan nyomva bezárható chipek (vendég mód, éjszakai mód): 1 mp nyomva tartás → kikapcsol, visszavonható; rövid koppintásra csak
  // tájékoztat. cs: a chipek doboza (a fejlécé, és a „még N” ablakáé – chip-sheet.js)
  bindChipHold(cs) {
    const H = this._host;
    let hT = null, hEl = null;
    const hEnd = () => { clearTimeout(hT); hT = null; hEl?.classList.remove("hold"); hEl = null; };
    cs.addEventListener("pointerdown", (ev) => {
      const c = ev.target.closest("[data-hold]");
      if (!c) return;
      hEnd();
      hEl = c;
      c.classList.add("hold");
      hT = setTimeout(() => {
        const e = c.dataset.hold, nm = c.dataset.name;
        hT = null; hEl = null; navigator.vibrate?.(30);
        c.classList.remove("hold");
        c.classList.add("done");
        const ic = c.querySelector(".ic");
        if (ic) ic.innerHTML = H.icon("mdi:check");
        setTimeout(() => {
          // az éjszakai mód chipje nem entitást kapcsol ki: ma éjjelre szünetelteti (a kivétel-lista „mind”), ill. a szünetelőt visszaállítja
          if (e.startsWith("night:")) {
            const prev = H.hass()?.states[NIGHT_EXCEPTIONS]?.state, set = (v) => H.call("input_text", "set_value", { entity_id: NIGHT_EXCEPTIONS, value: v }, "Éjszakai mód");
            const off = e === "night:off";
            set(off ? "mind" : "");
            H.showToast(off ? "Az éjszakai mód ma éjjel szünetel" : "Az éjszakai mód újra él", () => set(off ? (["unknown", "unavailable", "mind"].includes(prev) ? "" : prev || "") : "mind"));
            setTimeout(() => H.invalidateChips(), 3000);
            return;
          }
          H.call("homeassistant", "turn_off", { entity_id: e }, nm); // hibakezeléssel
          H.showToast(`${nm} kikapcsolva`, () => H.call("homeassistant", "turn_on", { entity_id: e }, nm));
          setTimeout(() => H.invalidateChips(), 3000); // ha a kapcsolás nem sikerült, a chip újra kirajzolódik
        }, 800);
      }, 1000);
    });
    cs.addEventListener("pointerup", () => { if (hT) { const nm = hEl?.dataset.name, hd = hEl?.dataset.hold; hEnd();
      H.showToast(hd === "night:off" ? "Éjszakai mód: ha ma éjjelre szüneteltetnéd, tartsd nyomva 1 mp-ig" : hd === "night:on" ? "Az éjszakai mód visszakapcsolásához tartsd nyomva 1 mp-ig" : `${nm} kikapcsolásához tartsd nyomva 1 mp-ig`); } });
    cs.addEventListener("pointerleave", hEnd);
    cs.addEventListener("pointercancel", hEnd);
    cs.addEventListener("contextmenu", (e) => { if (e.target.closest("[data-hold]")) e.preventDefault(); });
  }
}
