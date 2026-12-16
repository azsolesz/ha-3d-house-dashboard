// A Rendszer oldal állapotpanelje. A mezők helye állandó, a hibás sorok a részletek elejére kerülnek.
import { escapeHtml as esc } from "../common/core/format.js";
import { bindTapFx, calm } from "../common/animations.js";
import { inboxState } from "../common/domain/inbox.js";
import { healthFeed } from "../common/health-feed.js";
import { healthReport } from "../common/domain/health.js";
import { wsDown } from "../common/ha-compat.js";

export const HEALTH_CSS = `
  .health { display:block; margin-bottom:12px; container-type:inline-size }
  .health .hd { height:auto; flex-wrap:wrap }
  .health .status { margin-left:auto; color:var(--d-t2); letter-spacing:normal; text-transform:none; font-size:13px }
  .health .tiles { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px }
  /* tíz csempe: három oszlopban az utolsó kitölti a sort, kettőben páros */
  .health button:last-child { grid-column:1/-1 }
  .health [data-level="ok"] { --tone:rgb(var(--d-ok)) }
  .health [data-level="warn"] { --tone:rgb(var(--d-warn)) }
  .health [data-level="crit"] { --tone:rgb(var(--d-crit)) }
  .health [data-level="missing"] { --tone:var(--d-t3) }
  .health button { position:relative; overflow:hidden; min-height:60px; padding:10px 12px; border:0; border-radius:var(--d-r-block);
    background:var(--d-surface); color:inherit; font:inherit; text-align:left; cursor:pointer; display:grid;
    grid-template-columns:auto minmax(0,1fr); gap:3px 10px; align-items:center; overflow-wrap:anywhere; font-size:14px }
  .health button[aria-expanded=true] { box-shadow:inset 0 0 0 1px var(--tone); background:var(--d-raised) }
  .health button:focus-visible { outline:2px solid rgb(var(--d-accent)); outline-offset:1px }
  .health button ha-icon { grid-row:span 2; --mdc-icon-size:21px; color:var(--tone) }
  .health small { color:var(--tone); font-size:12px }
  .health .detail:not(:empty) { margin-top:10px; background:var(--d-surface); border-radius:var(--d-r-block); padding:12px 14px; overflow-wrap:anywhere }
  .health .detail strong { font-size:14px; font-weight:500 }
  .health .detail p { font-size:13px; color:var(--d-t2); margin:4px 0 8px }
  .health .line { display:flex; flex-wrap:wrap; gap:4px 12px; padding:7px 0; border-top:1px solid var(--d-line); font-size:14px }
  .health .line span { margin-left:auto; color:var(--tone); text-align:right }
  @container (max-width:560px) { .health .tiles { grid-template-columns:repeat(2,minmax(0,1fr)) }
    .health button { padding:9px; gap:3px 6px; font-size:13px } .health button ha-icon { --mdc-icon-size:17px }
    .health button:last-child { grid-column:auto } }
  @container (max-width:340px) { .health button { grid-template-columns:1fr } .health button ha-icon { display:none } }
`;

const notes = {
  host: "90%-tól figyelmeztetünk. A CPU értéke az utolsó 10 másodperc terhelési mutatója.",
  internet: "Percenként két független nyilvános kiszolgáló elérését próbáljuk. Internet nélkül is működik a fűtés, a világítás, a redőnyök, " +
    "a riasztó és a kamerák. A porszívó és a légtisztító is helyben vezérelt. Nem működik Nabu, a porszívó térképe, az időjárás, a naptár, a rezsi és " +
    "a telefonos értesítés, és a gyerekszobai kamera képe is kieshet.",
  zigbee: "A központ kapcsolata és az eszközök elérhetősége. Ahol ismert az utolsó jelentkezés, 25 óra csend után jelzünk.",
  camera: "A három fő kamerakapcsolat állapota. A kép frissességéről nincs adat.",
  heat: "A központ hibajelzése, a kazánszonda érvényessége és a hat szobatermosztát elérhetősége.",
  covers: "Két percnél hosszabb mozgásjelzésnél ellenőrizd a redőnyt.",
  battery: "20% alatti töltöttség vagy legalább 20 százalékpontos esés egy napon belül.",
  backup: "Az utolsó sikeres mentés óta legfeljebb 48 óra telhet el.",
  night: "A dashboard ellenőrzésének eredménye. 26 óra után jelezzük az elmaradt futást.",
  watch: "A napi kukatörlés lefutását és négy hibajelző bekapcsolt állapotát figyeljük."
};

// Ezeknek a területeknek saját, részletes szakasza van az oldalon: a csempe oda görget, nem nyit második listát.
const SECTIONS = new Set(["host", "backup", "battery", "zigbee"]);

/** A szakasz a data-anchor jelölője alapján, a kártyák árnyék-DOM-ján át felfelé keresve. @param {Element} from @param {string} key */
function findSection(from, key) {
  for (let node = /** @type {Node | null} */ (from); node;) {
    const root = /** @type {Document | ShadowRoot} */ (node.getRootNode());
    const hit = root.querySelector(`[data-anchor="${key}"]`);
    if (hit) return hit;
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return null;
}

export class HealthPanel {
  constructor(root) {
    this.root = root;
    root.innerHTML = `<div class="hd"><ha-icon icon="mdi:server-network"></ha-icon>Rendszerállapot<span role="status" class="status"></span></div>
      <div class="tiles"></div><div class="detail" id="health-detail"></div>`;
    this.tiles = root.querySelector(".tiles");
    this.detail = root.querySelector(".detail");
    this.status = root.querySelector(".status");
    bindTapFx(this.tiles, "button");
    this.tiles.addEventListener("click", e => {
      const key = e.target.closest("button")?.dataset.key;
      if (!key) return;
      const section = SECTIONS.has(key) && findSection(this.root, key);
      if (section) {
        this.selected = null;
        this.showDetails();
        section.scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" });
        return;
      }
      this.selected = this.selected === key ? null : key;
      this.showDetails();
    });
  }

  update(h, force = false) {
    const now = Date.now(), offline = wsDown(h);
    if (!force && this.offline === offline && now - this.drawn < 1000) return;
    this.drawn = now;
    this.offline = offline;
    this.background = !!inboxState(h);
    const feed = healthFeed(h);
    if (!feed.index || offline) feed.sample(h, now);
    this.groups = offline ? [] : healthReport(h, feed, now);
    this.tiles.hidden = offline;
    if (offline) {
      this.tiles.replaceChildren();
      this.status.textContent = "Nincs kapcsolat";
      this.detail.textContent = "Az állapotok a kapcsolat helyreállásakor frissülnek.";
      return;
    }
    const issues = this.groups.reduce((n,g) => n + g.issues, 0);
    const partial = this.groups.some(g => g.rows.some(r => r.level === "missing"));
    const status = (issues ? issues + " jelzés" : "Nincs hibajelzés") + (partial ? " · hiányos adatok" : "");
    if (this.status.textContent !== status) this.status.textContent = status;
    if (!this.tiles.childElementCount) this.tiles.innerHTML = this.groups.map(g =>
      `<button type="button" data-key="${g.key}" ${SECTIONS.has(g.key) ? `title="${g.title}: részletek lent"` : `aria-controls="health-detail"`}><ha-icon icon="${g.icon}"></ha-icon><span>${g.title}</span><small></small></button>`).join("");
    this.groups.forEach((g, index) => {
      const b = this.tiles.children[index], text = g.issues ? g.issues + " jelzés" : g.level === "missing" ? "Hiányos adat" : "Rendben";
      if (b.dataset.level !== g.level) b.dataset.level = g.level;
      if (b.lastElementChild.textContent !== text) b.lastElementChild.textContent = text;
    });
    this.showDetails();
  }

  showDetails() {
    for (const b of this.tiles.children) if (b.hasAttribute("aria-controls")) b.setAttribute("aria-expanded", String(b.dataset.key === this.selected));
    const g = this.groups.find(g => g.key === this.selected);
    const local = g && ["camera","zigbee","battery","heat","covers"].includes(g.key)
      ? (this.background ? " A Home Assistant bezárt dashboard mellett is figyeli a változásokat." : " A változásokat csak a megnyitott dashboard figyeli, újratöltésig.") : "";
    const html = g ? `<strong>${g.title}</strong><p>${notes[g.key]}${local}</p>` +
      g.rows.map(r => `<div class="line" data-level="${r.level}">${esc(r.name)}<span>${esc(r.text)}</span></div>`).join("") : "";
    if (this.detail.innerHTML !== html) this.detail.innerHTML = html;
  }
}
