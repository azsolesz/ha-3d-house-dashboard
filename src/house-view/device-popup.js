// house-3d-view – az eszközablak. A szobaablak Eszközök szakaszának csempéjéről nyílik azoknál az eszközöknél, amelyeket a
// dashboard beállítása eszközkártyával ad meg (card.rooms.<szoba>.devices – common/helpers.js mergeRoom). Minden eszköz a saját szobájának
// ablakába kerül, és a csempére koppintva a megszokott eszközkártya-kinézet jön elő. Ezért az ablakban az eszköz house-device-card kártyája áll,
// változatlan tartalommal:
//   - az első kártya popup módban (cards/device-card.js): a csempe saját háttere nélkül, a fejléce az ablak fejléce, a sarkában a bezáró X;
//   - a többi kártya (pl. a kellékek: szűrő, toner) alatta, halk szakaszcímmel (a kártya beállításának title mezője; alapból „Kellékek”).
// A tévé továbbra is a saját TV-ablakát nyitja (tv.js), a Poros a Poros-ablakot.
// Ablak-azonosító: dev:<szoba>|<a csempe entitása>. Az ablak a szoba jelölőjéhez igazodik (mint a szobaablak), érintés nélkül bezárul
// (popup_timeout), a nyitás / zárás mozgása a többi ablakéval közös (.pop). A kártyák a valódi hass-t kapják (nem a rajzolás figyelő Proxy-ját),
// minden frissítéskor (house-view.js set hass → pushHass); hogy mikor rajzolnak újra, maguk döntik el (a saját entitásaik szerint).
// Önálló rész: a házzal a host felületen beszél (house-view.js _devPop). Nyilvános: render, pushHass.
import { escapeHtml } from "../common/data.js";

/** @typedef {import("./kits.js").BaseKit & { popups: import("./kits.js").PopupKit, rooms: () => any[], realHass: () => any }} DevicePopupHost */
export class DevicePopup {
  /** @param {DevicePopupHost} host */
  constructor(host) { this._host = host; }

  // a nyitott ablak szobája (a mostani szint szobái közül) és eszköze (a szoba eszközkártyás csempéi közül); ha nincs: null
  _target(id = this._host.popups.openId()) {
    const m = /^dev:([^|]+)\|(.+)$/.exec(id || "");
    const r = m && (this._host.rooms() || []).find((x) => x.id === m[1]);
    const x = r && (r.extras || []).find((d) => d.e === m[2] && d.dev);
    return x ? { r, x } : null;
  }

  render() {
    const H = this._host, P = H.popups, id = P.openId(), layer = P.layer(), t = this._target();
    let p = /** @type {any} */ (layer.querySelector(".pop:not(.out)"));
    const cards = (t?.x.dev.cards || []).filter((c) => c?.kind && (!c.type || c.type === "custom:house-device-card"));
    if (!t || !cards.length || !customElements.get("house-device-card")) { P.setOpen(null); P.close(p); return; }
    const real = H.realHass() || H.hass();
    let par = null;
    if (!p || p.dataset.r !== id) {
      par = P.park(p); // a szobaablakból nyitva az parkol (lapozó ablak – popups.js), különben a régi ablak bezárul
      p = /** @type {any} */ (document.createElement("div"));
      p.className = "pop rp dvp";
      p.dataset.r = id;
      if (par) P.inherit(p, par); // a szobaablak helyén (ugyanaz az oldal)
      p._deviceCards = [];
      cards.forEach((c, i) => {
        const { type, title, ...cfg } = c, el = /** @type {any} */ (document.createElement("house-device-card"));
        el.setAttribute(i ? "sub" : "popup", "");
        if (!i && par) el.setAttribute("back", ""); // a kártya fejlécében ‹ is (house-device-back)
        try { el.setConfig(cfg); } catch (e) { console.warn("house-3d-view: hibás eszközkártya", c, e); return; }
        el.hass = real;
        p._deviceCards.push(el);
        if (!i) { p.appendChild(el); return; }
        const s = document.createElement("section");
        s.className = "rs dvs";
        s.style.setProperty("--i", String(i));
        s.innerHTML = `<div class="rs-t">${escapeHtml(title || "Kellékek")}</div>`;
        s.appendChild(el);
        p.appendChild(s);
      });
      p.addEventListener("click", (ev) => ev.stopPropagation()); // a kártya maga kezeli a koppintást; a ház (jelölők, színpad) ne kapja meg
      // a kártya bezáró X-e (popup mód): az ablak bezárul
      p.addEventListener("house-device-close", (ev) => {
        ev.stopPropagation();
        if (P.openId() !== p.dataset.r) return;
        P.open(null);
      });
      p.addEventListener("house-device-back", (ev) => { ev.stopPropagation(); if (P.openId() === p.dataset.r) P.back(); });
      layer.appendChild(p);
      P.armIdleClose(p);
      p._estimatedHeight = p.scrollHeight;
      // a kártya magassága menet közben is változhat (pl. kinyíló távirányító-sor, megjelenő hibasor): az ablak a jelölőhöz igazítva marad
      new ResizeObserver(() => { if (p.isConnected && !p.classList.contains("out") && p._room) P.place(p, p._room); }).observe(p);
    }
    p._room = t.r;
    for (const el of p._deviceCards) el.hass = real;
    P.place(p, t.r);
    if (par) P.enter(p);
  }

  // a nyitott eszközablak kártyái a friss hass-t kapják (house-view.js set hass – a nézet csak a saját entitásai változásakor rajzol újra)
  pushHass(h) {
    const p = /** @type {any} */ (this._host.popups.layer()?.querySelector(".pop.dvp:not(.out)"));
    if (p) for (const el of p._deviceCards || []) el.hass = h;
  }
}
