import { HouseCard } from "../common/core/card.js";
import { escapeHtml } from "../common/data.js";
import { defineElement, callWS } from "../common/ha-compat.js";
import { leave, bindTapFx, FX_CSS } from "../common/animations.js";
import { HOST_TOKENS_CSS, bindHold, holdRingCss } from "../common/glass.js";
import { adoptSharedStyles } from "../common/design.js";
import { E } from "../common/model/entities.js";
import { openBills, nextBills, daysUntil, deadlineText, shortDate, roughFt, SOON_DAYS } from "../common/domain/bills.js";
import { fmtFt } from "../common/domain/energy.js";
import { internetDown, offlineNote } from "../common/domain/internet.js";

// =====================================================================================================================
// house-bills-card – a Számlák ablak tartalma: a főoldal „Számla” chipjére koppintva nyílik (a keret saját ablaka, actions.bills).
// Ha van befizetendő számla, látszik a főoldalon, és utalás után egy gombbal lezárható (átutalással fizet, a Rezsikövető magától nem tudja,
// hogy befizette).
// Adat: a Rezsikövető (hu_rezsi) – a nyitott számlák a hu_rezsi/adatok ws-válaszából (common/domain/bills.js: ugyanaz a szabály, mint a
// Rezsikövető „Fizetendő” érzékelőjében), a háztartás „Fizetendő” érzékelőjének változásakor újra lekérve. Az MVM közös számlája (a három
// villanyóra részszámlája egy sorszámon) egy tétel.
// Soronként: szolgáltatás, összeg, határidő (3 napon belül / lejártnál színes), a sorszám (az utalás közleményébe), több fióknál a részek
// soronként a tarifájukkal (általános / H tarifa / éjszakai áram ), és a
// „Befizettem” gomb: 1 mp-ig nyomva tartva (a kerete körbefut, mint a főoldal hosszan nyomandó chipjein) a számla minden részét kifizetettnek
// jelöli mai nappal (hu_rezsi/fizetes); utána 8 mp-ig „Befizetve · Visszavonás” (a visszavonás a kézi jelölést törli), majd a sor eltűnik.
// Alul a következő várható számlák (a Rezsikövető dátuma, az összeg a legutóbbi számla alapján). Mozgás: csak a lezárt sor eltűnése (leave).
// Beállítás: { type: custom:house-bills-card, entity?: a háztartás „Fizetendő” érzékelője (alap: sensor.bills_due) }
// =====================================================================================================================
const UNDO_MS = 8000, HINT_MS = 1600;
const LEVEL_RGB = { overdue: "var(--d-crit)", soon: "var(--d-warn)", due: "var(--d-ok)" };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export class HouseBillsCard extends HouseCard {
  setConfig(c) {
    this._c = { entity: E.billsDue, ...c };
    if (!this.shadowRoot) adoptSharedStyles(this.attachShadow({ mode: "open" }));
    this.shadowRoot.innerHTML = `<style>
      :host { display: block; }
      ${HOST_TOKENS_CSS}
      ${FX_CSS}
      .w { display: flex; flex-direction: column; gap: 10px; color: var(--primary-text-color, #eef1f5); font-variant-numeric: tabular-nums; }
      .blk { border-radius: var(--d-r-block); background: var(--d-surface); padding: 12px 16px; }
      .lt { display: flex; align-items: baseline; gap: 6px; min-height: 22px; text-transform: uppercase;
        font-size: var(--d-label-size); font-weight: var(--d-label-weight); letter-spacing: var(--d-label-track); color: var(--d-t3); }
      .lt span { font-size: 13px; font-weight: 500; letter-spacing: 0; text-transform: none; color: var(--d-t2); }
      /* az ikonok mérete a --mdc-icon-size (a HA ikonja és az ikonbőr maszkja is ehhez igazodik) */
      ha-icon { display: flex; flex: none; line-height: 0; width: var(--mdc-icon-size, 24px); height: var(--mdc-icon-size, 24px); }
      button { font: inherit; color: inherit; border: 0; background: none; padding: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      /* egy számla: ikonkorong (a sürgősség színe), cím + sorszám, jobbra az összeg és a határidő */
      .it + .it { margin-top: 14px; } /* két számla között levegő (keret / vonal nélkül) */
      .bl { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding-top: 8px; }
      .ic { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 20px;
        background: rgba(var(--cc), .18); color: rgb(var(--cc)); }
      .m { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .m b { font-size: 16px; font-weight: 500; }
      .m span { font-size: 13px; color: var(--d-t2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .v { text-align: right; display: flex; flex-direction: column; gap: 2px; }
      .v b { font-size: 20px; font-weight: 400; letter-spacing: -.01em; white-space: nowrap; }
      .v span { font-size: 13px; white-space: nowrap; color: var(--d-t2); }
      .v span.hot { color: rgb(var(--cc)); font-weight: 500; }
      /* a közös számla részei: a cím alatt, a szöveg vonalában, halkan; az összegek jobbra igazítva */
      .pts { margin: 8px 0 0 52px; display: flex; flex-direction: column; gap: 4px; }
      .pt { display: flex; align-items: baseline; gap: 12px; font-size: 13px; color: var(--d-t2); }
      .pt span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .pt i { font-style: normal; color: var(--d-t3); }
      .pt em { margin-left: auto; font-style: normal; white-space: nowrap; }
      /* a „Befizettem” gomb: teljes szélességű, 44 px, hosszan nyomva (bindHold) – a kerete 1 mp alatt körbefut */
      .pay { position: relative; display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 44px; margin-top: 12px;
        border-radius: 22px; background: var(--d-raised); font-size: 15px; font-weight: 500; --mdc-icon-size: 18px;
        -webkit-touch-callout: none; user-select: none; overflow: hidden; }
      .pay.hold { background: rgba(var(--cc), .16); }
      .pay ha-icon { color: rgb(var(--cc)); }
      ${holdRingCss(".pay", "22px")}
      .done { display: flex; align-items: center; gap: 10px; height: 44px; margin-top: 12px; font-size: 15px; --mdc-icon-size: 20px; }
      .done ha-icon { color: rgb(var(--d-ok)); }
      .done .un { margin-left: auto; display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 20px;
        background: var(--d-surface); font-size: 14px; color: var(--d-t2); position: relative; overflow: hidden; --mdc-icon-size: 16px; }
      .err { margin-top: 8px; font-size: 13px; color: rgb(var(--d-crit)); }
      .ok { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 15px; color: var(--d-t2); --mdc-icon-size: 22px; }
      .ok ha-icon { color: rgb(var(--d-ok)); }
      /* a következő várható számlák: halk sorok */
      .nx { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 10px; min-height: 36px; font-size: 14px; color: var(--d-t2); --mdc-icon-size: 18px; }
      .nx ha-icon { color: var(--d-t3); }
      .nx em { font-style: normal; white-space: nowrap; }
    </style><div class="w"></div>`;
    this._data = undefined; // undefined: még nincs válasz; null: a Rezsikövető nem érhető el
    this._done = new Map(); // a most lezárt számlák (kulcs → { bill, failed? }) – a visszavonás idejére a listában maradnak
    this._errs = new Map(); // a sikertelen jelölések (kulcs → szöveg)
    this._seq = 0; this._key = null; this._st = undefined;
    bindTapFx(this.shadowRoot.querySelector(".w"), ".un");
  }

  set hass(h) {
    this._hass = h;
    // csak a Fizetendő érzékelő változásakor kér újra (a HA változáskor ad új állapot-objektumot)
    const s = h.states[this._c.entity];
    if (s === this._st) return;
    this._st = s;
    this._load();
  }

  getCardSize() { return 4; }

  // a számlák lekérése (a Fizetendő érzékelő változásakor és minden jelölés után); csak a legutolsó kérés válasza számít
  _load() {
    const seq = ++this._seq;
    callWS(this._hass, { type: "hu_rezsi/adatok" })
      .then((d) => { if (seq === this._seq) { this._data = d || null; this._render(); } })
      .catch(() => { if (seq === this._seq) { this._data = null; this._render(); } });
  }

  _render() {
    const w = this.shadowRoot?.querySelector(".w");
    if (!w || this._data === undefined) return;
    const now = Date.now(), open = this._data ? openBills(this._data, now) : [];
    const keys = new Set(open.map((b) => b.key));
    // a lezárt (már nem nyitott) számla a visszavonás idejére a helyén marad
    const rows = [...open, ...[...this._done.values()].map((x) => x.bill).filter((b) => !keys.has(b.key))]
      .sort((a, b) => a.hatarido.localeCompare(b.hatarido) || a.sorszam.localeCompare(b.sorszam));
    const due = rows.filter((b) => !this._done.has(b.key)), total = due.reduce((s, b) => s + b.amount, 0);
    const next = this._data ? nextBills(this._data) : [];
    const key = JSON.stringify([this._data === null, internetDown(this._hass), rows, [...this._done.keys()], [...this._errs], next, new Date(now).toDateString()]);
    if (key === this._key) return; // csak ha változott valami (a lista, a jelölések, a nap)
    this._key = key;
    const head = `<div class="lt">Befizetendő${due.length ? `<span>· ${due.length > 1 ? `${due.length} számla · ` : ""}${fmtFt(total)}</span>` : ""}</div>`;
    const body = this._data === null ? `<div class="ok">A Rezsikövető most nem érhető el${offlineNote(this._hass)}</div>`
      : rows.length ? rows.map((b) => this._row(b, now)).join("")
        : `<div class="ok"><ha-icon icon="mdi:check-circle-outline"></ha-icon>Nincs befizetendő számla</div>`;
    const nx = next.length ? `<div class="blk"><div class="lt">Következő várható</div>${next.map((n) =>
      `<div class="nx"><ha-icon icon="${n.icon}"></ha-icon><span>${escapeHtml(n.title)} · ${daysUntil(n.date, now) < 0 ? "hamarosan" : `${shortDate(n.date)} körül`}</span>` +
      `<em>${n.amount ? `kb. ${roughFt(n.amount)}` : ""}</em></div>`).join("")}</div>` : "";
    w.innerHTML = `<div class="blk">${head}${body}</div>${nx}`;
    for (const b of w.querySelectorAll(".pay")) {
      const k = b.dataset.pay;
      bindHold(b, 1000, () => this._pay(k), () => this._hint(b));
    }
  }

  _row(b, now) {
    const n = daysUntil(b.hatarido, now), level = b.overdue || n < 0 ? "overdue" : n <= SOON_DAYS ? "soon" : "due";
    const dl = deadlineText(b.hatarido, now), when = /^\D/.test(dl) ? `${dl} (${shortDate(b.hatarido)})` : `határidő ${dl}`;
    // több fióknál (az MVM közös villanyszámlája) a részek soronként: a tarifa (általános / H / éjszakai) és a fiók neve, jobbra az összeg
    const parts = b.parts.length > 1 ? `<div class="pts">${b.parts.map((p) => `<div class="pt"><span>${escapeHtml(p.tariff || p.name)}` +
      `${p.tariff && p.tariff !== p.name ? `<i> · ${escapeHtml(p.name)}</i>` : ""}</span><em>${fmtFt(p.amount)}</em></div>`).join("")}</div>` : "";
    const done = this._done.has(b.key), err = this._errs.get(b.key);
    return `<div class="it" data-k="${escapeHtml(b.key)}" style="--cc:${LEVEL_RGB[level]}"><div class="bl">` +
      `<span class="ic"><ha-icon icon="${b.icon}"></ha-icon></span>` +
      `<div class="m"><b>${escapeHtml(b.title)}</b><span>Sorszám: ${escapeHtml(b.sorszam)}</span></div>` +
      `<div class="v"><b>${fmtFt(b.amount)}</b><span class="${level === "due" ? "" : "hot"}">${escapeHtml(when)}</span></div></div>${parts}` +
      (done ? `<div class="done"><ha-icon icon="mdi:check"></ha-icon>Befizetve<button class="un" data-un="${escapeHtml(b.key)}"><ha-icon icon="mdi:undo-variant"></ha-icon>Visszavonás</button></div>`
        : `<button class="pay" data-pay="${escapeHtml(b.key)}"><span class="rg"></span><ha-icon icon="mdi:check"></ha-icon><span class="pl">Befizettem</span></button>`) +
      (err ? `<div class="err">${escapeHtml(err)}</div>` : "") + `</div>`;
  }

  // rövid koppintás: a gomb felirata egy pillanatra elmondja, hogy nyomva kell tartani
  _hint(btn) {
    const pl = btn.querySelector(".pl");
    if (!pl) return;
    pl.textContent = "Tartsd nyomva 1 mp-ig";
    this.later(() => { if (pl.isConnected) pl.textContent = "Befizettem"; }, HINT_MS);
  }

  _bill(key) { return (this._data ? openBills(this._data) : []).find((b) => b.key === key) || this._done.get(key)?.bill; }

  // a számla minden része kifizetett, mai nappal (a Rezsikövetőben kézi jelölés); hibánál a sor alatt üzenet, a gomb marad
  _pay(key) {
    const b = this._bill(key);
    if (!b) return;
    navigator.vibrate?.(30);
    this._errs.delete(key);
    const day = todayIso();
    Promise.all(b.parts.map((p) => callWS(this._hass, { type: "hu_rezsi/fizetes", entry_id: b.entryId, sid: p.sid, sorszam: b.sorszam, fizetve: true, datum: day })))
      .then(() => {
        this._done.set(key, { bill: b });
        this._render();
        this.later(() => this._finish(key), UNDO_MS);
      })
      .catch(() => { this._errs.set(key, "A jelölés nem sikerült – próbáld újra"); this._render(); this._load(); });
  }

  // a visszavonás ideje lejárt: a sor eltűnik (a következő lekérés már nem hozza)
  _finish(key) {
    if (!this._done.has(key)) return;
    const it = [...this.shadowRoot.querySelectorAll(".it")].find((x) => x.dataset.k === key);
    const drop = () => { this._done.delete(key); this._key = null; this._load(); };
    if (it) leave(it, drop); else drop();
  }

  // visszavonás: a kézi jelölés törlése (a számla újra a Rezsikövető saját szabálya szerint számít)
  _undo(key) {
    const d = this._done.get(key);
    if (!d) return;
    this._done.delete(key);
    Promise.all(d.bill.parts.map((p) => callWS(this._hass, { type: "hu_rezsi/fizetes", entry_id: d.bill.entryId, sid: p.sid, sorszam: d.bill.sorszam, fizetve: null })))
      .catch(() => this._errs.set(key, "A visszavonás nem sikerült – a Rezsikövetőben állítható vissza"))
      .finally(() => { this._key = null; this._load(); });
  }

  connectedCallback() {
    super.connectedCallback();
    if (this._clickBound) return;
    this._clickBound = true;
    this.shadowRoot.addEventListener("click", (ev) => {
      const u = /** @type {HTMLElement} */ (ev.target).closest?.("[data-un]");
      if (u instanceof HTMLElement) this._undo(u.dataset.un || "");
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    // az ablak bezárult: a lezárt sorok már nem kellenek, a következő megnyitás friss listát kér
    this._done.clear(); this._errs.clear(); this._key = null; this._st = undefined;
  }
}
defineElement("house-bills-card", HouseBillsCard, { name: "Számlák", description: "A befizetendő számlák (Rezsikövető) „Befizettem” gombbal" });
