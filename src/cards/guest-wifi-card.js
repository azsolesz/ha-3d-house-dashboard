import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/data.js";
import { defineElement } from "../common/ha-compat.js";
import { slideIn } from "../common/animations.js";
import { HOST_TOKENS_CSS } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { MARQUEE_CSS, fitMarquee } from "../common/marquee.js";
import { E } from "../common/model/entities.js";

// =====================================================================================================================
// house-guest-wifi-card – a vendég wifin most csatlakozott eszközök listája a „Vendég wifi” ablakban (a main dashboard Több menüje
// → Vendég wifi), a QR-kód alatt. Ha a Vendég mód chipen nem fér ki minden név, itt látszik, kik azok. Adat:
// sensor.guest_wifi_devices (command_line szenzor, a router API-jából, 30 mp-enként) – állapota a darabszám, a clients attribútum
// [{name, mac, ip, band}]. Sor: név (ha nem fér ki, fut – common/marquee.js) + a sáv (2,4 / 5 / 6 GHz). Az új sor oldalról beúszik
// (common/animations.js slideIn). Csak akkor rajzol újra, ha a szenzor állapot-objektuma változott. Beállítás: { type:
// custom:house-guest-wifi-card, entity?: sensor.guest_wifi_devices }
// =====================================================================================================================
const BANDS = { band2_4: "2,4 GHz", band5: "5 GHz", band6: "6 GHz", wired: "vezetékes" };

export class HouseGuestWifiCard extends HouseCard {
  setConfig(c) {
    this._c = { entity: E.guestWifiDevices, ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      .blk { color: var(--primary-text-color, #eef1f5);  border: 0; background: var(--d-surface); border-radius: var(--d-r-block); padding: 12px 16px 6px; }
      .lt { display: flex; align-items: baseline; gap: 6px; height: 22px; text-transform: uppercase;
         font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      .lt span { font-size: 13px; font-weight: 500; letter-spacing: 0; text-transform: none;  color: var(--d-t2); }
      .r { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 12px; height: 40px; }
      .r .n { font-size: 15px; font-weight: 500; }
      .r em { font-style: normal; font-size: 13px; white-space: nowrap; }
      .ok { display: flex; align-items: center; height: 40px; font-size: 14px; }
      ${MARQUEE_CSS}
      /* ---- kinézet: keret nélküli halvány mező (18 px), halk szakaszcím, másodlagos szöveg a tokenekből ---- */
      ${HOST_TOKENS_CSS}
      .r em, .ok { color: var(--d-t2); }
    </style><div class="blk"></div>`;
    this._st = null; // null (nem undefined) – hiányzó szenzornál is rajzol („nem érhető el”)
    this._seen = null;
  }

  set hass(h) {
    this._hass = h;
    const s = h.states[this._c.entity];
    if (s === this._st) return;
    this._st = s;
    this._render();
  }

  getCardSize() { return 3; }

  _render() {
    const s = this._st, blk = this.shadowRoot.querySelector(".blk");
    const ok = s && !["unavailable", "unknown"].includes(s.state);
    const list = ok && Array.isArray(s.attributes.clients) ? s.attributes.clients.filter((c) => c && c.name) : [];
    blk.innerHTML = `<div class="lt">Csatlakozva${list.length ? `<span>· ${list.length}</span>` : ""}</div>` +
      (!ok ? `<div class="ok">A Deco most nem érhető el</div>`
        : list.length ? list.map((c) => `<div class="r" data-k="${escapeHtml(c.mac || c.name)}"><span class="n mqb"></span><em>${BANDS[c.band] || ""}</em></div>`).join("")
          : `<div class="ok">Most senki sincs a vendég wifin</div>`);
    const rows = [...blk.querySelectorAll(".r")];
    // a név a közös futószöveggel (kifér: áll; nem fér ki: két kör, utána „…”) – a mérés a beillesztés után
    rows.forEach((r, i) => fitMarquee(r.querySelector(".n"), list[i].name));
    this.frame(() => rows.forEach((r, i) => r.isConnected && fitMarquee(r.querySelector(".n"), list[i].name)));
    // az újonnan csatlakozott eszköz sora beúszik (a már látszók nem mozdulnak újra); az első rajzoláskor nincs beúszás – az adat azonnal látszik
    const first = this._seen === null, seen = this._seen || new Set();
    let n = 0;
    if (!first) for (const r of rows) if (!seen.has(r.dataset.k)) slideIn(r, n++);
    this._seen = new Set(rows.map((r) => r.dataset.k));
  }
}
defineElement("house-guest-wifi-card", HouseGuestWifiCard, { name: "Vendég wifi eszközök", description: "A vendég wifin most csatlakozott eszközök (Deco X50)" });
