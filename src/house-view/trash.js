// A kuka a bejárati lépcső előtt (house-3d-view): világító korong, rajta ugráló rajzolt kuka csapkodó fedéllel, kilátszó
// szeméttel, a kommunális körül legyekkel; alatta a név és a „HOLNAP / MA” címke. A 3D-s ház Földszint és Kívül nézetében, a lépcső aljánál
// (common/data.js: TRASH_AT), a 3D-ből
// vetítve, mint a szobajelölők. Amíg látszik (kiviteli nap, nyugtázás nélkül), a ház jelölői között van („_bin” kulccsal): a vetítés, a forgatás közbeni
// saját réteg, a takarás (_outdoor: a ház mögött rejtve) és a felugró ablak alatti elrejtés így közös; a széthúzásban nem vesz részt (_nospread).
// Koppintásra nyugtázva (input_boolean.*_nyugtazva, mint a fejléc chipje): a fedél lecsukódik, a szemét lesüllyed, pipa és szikrák, elhalványul.
// Teljesítmény: minden folyamatos mozgás HTML-elemen, csak transform / opacity (a kompozitoré) – a korong ugrál, a fedél külön rétegben csapkod (a 2D-s
// változatban SVG-csoport volt: az minden képkockában újrafestett volna), a hullámok és a legyek futnak; csökkentett mozgásnál áll (styles.js: .bin).
// Önálló rész: a saját állapotát (elem, nyugtázások) csak ő látja; a házképpel a host felületen át beszél (house-view.js _trash).
// Nyilvános: build, render, placeLabel.
import { escapeHtml, TRASH_BINS, TRASH_AT } from "../common/data.js";

/**
 * @typedef {object} TrashHost
 * @property {() => string} floor  a nézet szintje (foldszint, kulso …)
 * @property {() => any} hass
 * @property {() => boolean} compact  kicsi szint (a .bin kisebb)
 * @property {(key: string) => any} getMarker  a jelölők közül egy (a kuka „_bin” kulccsal kerül közéjük, amíg látszik)
 * @property {(key: string, el: any) => void} setMarker  jelölő be (el) / ki (null)
 * @property {() => any[]} obstacles  a látható jelölők és kamerapöttyök (a felirat elhelyezéséhez)
 * @property {() => [number, number]} picSize  a kép mérete (px)
 * @property {(render: boolean) => void} replace  új elhelyezés a következő 3D-képkockán (render: rajzoltatás is)
 * @property {() => boolean} popupsOpen  van-e nyitott felugró ablak (ezen vagy másik szinten)
 * @property {() => void} markUnderPopups  a jelölők ablak alatti rejtésének újranézése
 * @property {(domain: string, service: string, data: object, what?: string) => any} callService
 * @property {(fn: () => void, ms: number) => any} later  késleltetett hívás (a nézet leválása törli)
 * @property {() => void} update újrarajzolás kérése
 */

// a nézetek, amelyekben a lépcső látszik
const TRASH_FLOORS = ["foldszint", "kulso"];
// A kilátszó szemét: kommunális – zsákok; szelektív – doboz, palack, doboz, újság.
const GARBAGE = {
  ordures: `<ellipse cx="34" cy="48" rx="30" ry="24" fill="#5d6a80"/><path d="M28 24 l6 -12 l6 12z" fill="#5d6a80"/><path d="M22 36 q10 -8 24 0" stroke="#aab6cc" stroke-width="3" fill="none"/>
    <ellipse cx="88" cy="44" rx="32" ry="27" fill="#75839b"/><path d="M82 17 l7 -13 l7 13z" fill="#75839b"/><path d="M72 32 q15 -9 30 0" stroke="#c3cde0" stroke-width="3" fill="none"/>
    <ellipse cx="60" cy="58" rx="24" ry="15" fill="#8a97ae"/><path d="M40 20 q4 -14 12 -4" stroke="#ffd23f" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="112" cy="28" r="6" fill="#e0894a"/>`,
  recyclables: `<rect x="6" y="20" width="44" height="46" rx="3" fill="#d9a15f" transform="rotate(-8 28 43)"/><path d="M8 26 l40 -6" stroke="#8d6538" stroke-width="3" transform="rotate(-8 28 43)"/>
    <rect x="54" y="8" width="16" height="56" rx="7" fill="#62b8ff"/><rect x="58" y="2" width="8" height="8" rx="2" fill="#2a7fd0"/><rect x="54" y="30" width="16" height="10" fill="#e6f2ff" opacity=".9"/>
    <rect x="78" y="24" width="18" height="40" rx="4" fill="#e8ecf2" transform="rotate(12 87 44)"/><rect x="78" y="34" width="18" height="12" fill="#ff4d43" transform="rotate(12 87 44)"/>
    <rect x="98" y="16" width="28" height="48" rx="2" fill="#fbf7ee" transform="rotate(10 112 40)"/><path d="M103 26h18M103 32h18M103 38h12" stroke="#9b978d" stroke-width="2" transform="rotate(10 112 40)"/>`,
};
const SPARK = `<svg viewBox="0 0 20 20"><path d="M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8Z" fill="currentColor"/></svg>`;
// Egy kuka (TRASH_BINS eleme; i: a sorszáma – a második fél ütemmel később ugrál). A rajz 100 × 114-es keretben: a szemét a test mögött (nyugtázáskor
// lesüllyed), test bordákkal, perem, kerék; a fedél külön SVG ugyanabban a keretben (a jobb, fogantyú felőli vége a peremen marad, a bal emelkedik).
const binHtml = (b, i) => `<span class="kk" style="--kc:${b.rgb};--kd:${(i * -0.35).toFixed(2)}s"><i class="kr"></i><i class="kr r2"></i><i class="kdc"></i>` +
  `<span class="kh"><svg class="kb" viewBox="0 0 100 114" aria-hidden="true">` +
  `<g class="kwaste"><svg x="24" y="17" width="52" height="28" viewBox="0 0 130 70">${GARBAGE[b.kind] || GARBAGE.ordures}</svg></g>` +
  `<path d="M22 44H78L72.5 100Q72 105 67 105H33Q28 105 27.5 100Z" fill="#c3ccd8" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>` +
  `<path d="M26 50H38L40 101H33Q30 101 29.7 98Z" fill="#fff" opacity=".35"/>` +
  `<path d="M45 56L46 96M56 56L55.5 96M66.5 56L64.5 96" stroke="#7b8797" stroke-width="3.5" stroke-linecap="round" fill="none"/>` +
  `<rect x="17" y="40" width="66" height="10" rx="5" fill="#e4eaf1" stroke="#fff" stroke-width="2"/>` +
  `<circle cx="71" cy="103" r="8.5" fill="#1b212a" stroke="#fff" stroke-width="2.5"/><circle cx="71" cy="103" r="2.5" fill="#fff"/></svg>` +
  `<svg class="klid" viewBox="0 0 100 114" aria-hidden="true"><rect x="80" y="32" width="10" height="6" rx="3" fill="${b.lid}" stroke="#fff" stroke-width="2"/>` +
  `<path d="M15 41Q15 29 27 29H73Q85 29 85 41Z" fill="${b.lid}" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>` +
  `<path d="M24 34H58" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/></svg>` +
  `${b.kind === "ordures" ? `<i class="kfly"></i><i class="kfly f2"></i>` : ""}</span>` +
  `<span class="kok"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>` +
  [1, 2, 3].map((n) => `<span class="kspk k${n}">${SPARK}</span>`).join("") + `</span>`;

export class Trash {
  /** @param {TrashHost} host */
  constructor(host) {
    this._host = host;
    this._el = null; // a kuka eleme (a Földszint és a Kívül nézetben)
    this._ackAt = {}; // nyugtázó → mikor nyugtázták itt (10 mp-ig akkor sem jön vissza, ha az állapot késik)
  }

  // A színpad felépítésekor (stage.js _renderStage; pin: a jelölők rögzítése a 3D-s ponthoz): a kuka eleme rejtve, a jelölők alatt (előre kerül a
  // rétegben: ahol átfed, a szobajelölő / kamerapötty marad felül és koppintható). Látszani a render-től kezd.
  build(ov, pin) {
    const floor = this._host.floor();
    this._el = null;
    if (!TRASH_FLOORS.includes(floor)) return;
    const el = /** @type {any} */ (document.createElement("button"));
    el.className = "bin";
    el.hidden = true;
    el.title = "Ki kell vinni a szemetet – koppintásra nyugtázva";
    el.innerHTML = `<span class="kbks"></span><span class="kl"></span>`;
    // A ház mögé kerülve rejtve: a szintnézetben a fal takarása szerint (markers.js _updateOcclusion), a Kívül nézetben – ott nincs takarás-rács – az
    // irány szerint, mint a bejárati lámpa jelölője (ÉK felé néz; common/data.js k_bejarat).
    const isOutside = floor === "kulso";
    pin(el, isOutside ? { at: TRASH_AT, n: [0.71, -0.71], fmin: 0.2 } : { at: TRASH_AT });
    el._outdoor = !isOutside;
    el._nospread = true; // nagyobb a jelölőknél: nem tolja szét őket, és őt sem tolják (markers.js _spreadMarkers)
    el.addEventListener("click", (ev) => { ev.stopPropagation(); this._ack(el); });
    ov.prepend(el);
    this._el = el;
  }

  // Állapot → kuka (render-state.js, minden rajzoláskor; az olvasott állapotokra a nézet magától újrarajzol): látszik, amíg valamelyik érzékelő
  // „Holnap” / „Ma” és nincs nyugtázva; a frissen nyugtázott 10 mp-ig akkor sem jön vissza, ha a nyugtázó állapota késik.
  render() {
    const H = this._host, el = this._el, h = H.hass();
    if (!el || !h) return;
    if (el._busy) { // nyugtázás közben (a mozdulat 1,8 mp) nem rajzol; utána magától lejár – akkor is, ha a késleltetett hívás a leválás miatt elmaradt
      if (Date.now() - el._busy < 1800) return;
      el._busy = 0; el.classList.remove("done"); el._k = null;
    }
    const now = Date.now(), acked = this._ackAt;
    const list = TRASH_BINS.filter((b) => {
      const v = h.states[b.sensor]?.state;
      return !!v && !["off", "unknown", "unavailable"].includes(v) && h.states[b.ack]?.state !== "on" && !(now - (acked[b.ack] || 0) < 10000);
    });
    const on = list.length > 0;
    if (on !== (H.getMarker("_bin") === el)) {
      // A jelölők közül kivéve az ablak alatti rejtés (.under) nem frissül – levéve; visszakerülve az első elhelyezés után újranézi (placeLabel).
      if (on) { H.setMarker("_bin", el); el._chkUnder = true; } else { H.setMarker("_bin", null); el.classList.remove("under"); }
      el.hidden = !on;
      H.replace(on); // a következő 3D-képkocka elhelyezi (és a takarását is nézi)
    }
    if (!on) return;
    const k = list.map((b) => `${b.ack}=${h.states[b.sensor].state}`).join("|");
    if (el._k === k) return;
    el._k = k;
    const when = String(h.states[list[0].sensor].state).trim();
    el._acks = list.map((b) => b.ack);
    el.style.setProperty("--kc", list[0].rgb); // a felirat kerete és címkéje az első kuka színével
    el.classList.toggle("today", /^ma$/i.test(when)); // aznap reggel: piros címke, gyorsabb hullám
    const bks = el.querySelector(".kbks");
    bks.classList.toggle("n2", list.length > 1);
    bks.innerHTML = list.map(binHtml).join("");
    el.querySelector(".kl").innerHTML = `<b>${escapeHtml(list.map((b) => b.name).join(" + "))}</b><span>${escapeHtml(when)}</span>`; // két sorban: mi, mikor
    el._bsz = null; // a kukasor és a felirat mérete újramérendő (egy vagy két kuka / név) – placeLabel
    this.placeLabel(...H.picSize());
  }

  // A felirat helye, mint a szobajelölők hőfokcímkéjéé (markers.js _placeMarkerLabels): a korong alatt, ha ott a képen belül marad és nem takar látható
  // jelölőt, kamerapöttyöt vagy hőfokcímkét; különben fölötte, jobbra, balra – az első szabad, ha nincs ilyen, a legkevésbé takaró; a mostani hely marad, ha
  // szabad (forgatás közben ne ugráljon). A korong helye nem változik. A lépcső a ház tövében van: a tableten alatta gyakran a kép széle (a dokk), Földszint
  // nézetben mellette a kaputelefon pöttye. Minden elhelyezés után (markers.js _spreadMarkers) és tartalomváltáskor fut; a felirat mérete csak a tartalom
  // változása után mérődik (képkockánként nincs elrendezés-olvasás).
  placeLabel(W, H) {
    const host = this._host, el = host.getMarker("_bin");
    if (!el || el.hidden || !(W > 0) || !(H > 0)) return;
    if (!el._bsz) {
      // A kukasor (egy vagy két korong) és a felirat mérete – csak a tartalom változása után, és csak ha látszik (a kicsi szinten rejtve: 0 – akkor
      // később, nagy nézetben); a 3D-s pont a kukasor közepe: --kx / --ky (styles.js), addig a CSS alapértéke (egy korong, 35 px).
      const bks = el.querySelector(".kbks"), lb = el.querySelector(".kl");
      if (!bks.offsetWidth) return;
      el._bsz = [bks.offsetWidth, bks.offsetHeight]; el._lsz = [lb.offsetWidth, lb.offsetHeight];
      el.style.setProperty("--kx", `${el._bsz[0] / 2}px`); el.style.setProperty("--ky", `${el._bsz[1] / 2}px`);
    }
    const k = (host.compact() ? 0.84 : 1) * (host.floor() === "kulso" ? 0.8 : 1); // a .bin scale-je (styles.js)
    const [bw, bh] = el._bsz, RX = (bw / 2) * k, RY = (bh / 2) * k, G = 6 * k, lw = el._lsz[0] * k, lh = el._lsz[1] * k, x = el._bx || 0, y = el._by || 0;
    const box = { "": [x - lw / 2, y + RY + G, x + lw / 2, y + RY + G + lh], up: [x - lw / 2, y - RY - G - lh, x + lw / 2, y - RY - G],
      rt: [x + RX + G, y - lh / 2, x + RX + G + lw, y + lh / 2], lf: [x - RX - G - lw, y - lh / 2, x - RX - G, y + lh / 2] };
    const obst = []; // a látható jelölők, kamerapöttyök (kb. 44 px) és a hőfokcímkék doboza (t._box) a kép képpontjaiban
    for (const e of host.obstacles()) {
      if (e === el || !e._pos || e.style.visibility === "hidden" || ["under", "rcon", "occ"].some((c) => e.classList.contains(c))) continue;
      const cx = (e._pos[0] / 100) * W + (e._spreadOffset?.[0] || 0) + (e._edgeOffsetX || 0), cy = (e._pos[1] / 100) * H + (e._spreadOffset?.[1] || 0), r = 22 * k;
      obst.push([cx - r, cy - r, cx + r, cy + r]);
      const t = e.querySelector(".tmp");
      if (t?._box) obst.push(t._box);
    }
    const cost = ([x0, y0, x1, y1]) => {
      let c = Math.max(0, -x0) + Math.max(0, x1 - W) + Math.max(0, -y0) + Math.max(0, y1 - (H - 4));
      if (c > 0) c += 1000; // kilógna a képből: a legrosszabb
      for (const [a0, b0, a1, b1] of obst) { const ow = Math.min(x1, a1) - Math.max(x0, a0), oh = Math.min(y1, b1) - Math.max(y0, b0); if (ow > 0 && oh > 0) c += 10 + (ow * oh) / 100; }
      return c;
    };
    const order = ["", "up", "rt", "lf"], costs = order.map((p) => cost(box[p])), cur = order.indexOf(el._lp ?? "");
    const i = costs[0] === 0 ? 0 : cur >= 0 && costs[cur] === 0 ? cur : costs.indexOf(Math.min(...costs));
    if (el._lp !== order[i]) {
      el._lp = order[i];
      for (const p of ["up", "rt", "lf"]) el.classList.toggle(p, p === order[i]);
    }
    // A jelölők közé visszakerülve: ha most nyitott ablak van, alatta-e (popups.js markUnder – a helye már a valódi).
    if (el._chkUnder) { el._chkUnder = false; if (host.popupsOpen()) host.markUnderPopups(); }
  }

  // koppintás: nyugtázás – azonnal kapcsol (input_boolean.turn_on; a kártya leválása se veszítse el), a kuka közben lecsukódik, pipa, szikrák, elhalványul
  // (styles.js: .bin.done, 1,6 mp); 1,8 mp múlva rajzol újra (a nyugtázó addigra „on”: a kuka eltűnik). A frissen nyugtázott 10 mp-ig akkor sem jön
  // vissza, ha az állapot késik; ha a kapcsolás nem sikerült (a keret buboréka jelzi), utána igen
  _ack(el) {
    const ids = el._acks || [];
    if (el._busy || !ids.length) return;
    el._busy = Date.now();
    el.classList.add("done");
    for (const id of ids) this._ackAt[id] = el._busy;
    this._host.callService("input_boolean", "turn_on", { entity_id: ids }, "Kuka");
    this._host.later(() => this._host.update(), 1850);
  }
}
