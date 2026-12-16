// Csapadék rétegekből: eső, zápor, hó, havas eső a keret hátterén – képkockánkénti rajzolás nélkül.
//
// Egy teljes képernyős vászon, amely minden képkockán újrarajzolná az összes cseppet (30 kép/mp,
// a tableten 1,6 millió képpont feltöltése a videokártyára képkockánként), akadozna a tableten. Ezért minden
// mélységi réteg egy EGYSZER megrajzolt vászon, amely csak eltolással (transform) mozog, a videokártyán: a fő szálon nincs rajzolás, nincs rAF.
//
// A végtelenítés: a réteg tartalma a mozgás irányában P képpontonként ismétlődik (minden elem a (s·P, P) eltolt másolataival együtt van megrajzolva,
// s = a dőlés), a vászon egy kör alatt pontosan (s·P, P)-t csúszik, majd elölről kezdi – a váltás nem látszik. Mélység: a közeli réteg elemei
// nagyobbak, gyorsabbak, fényesebbek, a távolié apróbbak, lassabbak, halványabbak (a hó közeli pelyhei életlenek). A dőlés a szélsebességgel nő.
// A hó rétegei lassan kilengenek (külön burkoló elem, szintén csak eltolás). Csökkentett mozgásnál a rétegek állnak (álló eső / hó).
import { calm } from "./animations.js";

const REF_AREA = 1024 * 1638; // a darabszámok erre a területre (a falitablet) értendők (a ház a nagy részét takarja: a csapadék a réseiben látszik)
// t: fajta; P: ismétlődési magasság (px); v: esési sebesség (px/mp); n: látszó darab a tableten; q: a vászon felbontás-szorzója (a távoli réteg
// fele felbontással is elég – memória); eső: len (hossz), w (vastagság), a (átlátszóság); hó: r (sugár), a, sway: [kilengés px, félperiódus mp]
const KINDS = {
  // a csapadék a tarka háttéren csak sűrűn és nagyban látszik (140 apró pehely az egész
  // képernyőn kevés): a hó sűrű és nagy (≈ 700 pehely), az eső csíkjai hosszabbak és fényesebbek (≈ 420 csepp, mozgás-elmosásos, hosszú csíkokkal), a
  // zápor ennek
  // közel a duplája (a laptopos felvétel mérése szerint 140 pehely a képpontok csak 0,2–0,3 %-át fedi); a távoli réteg is 0,75-ös felbontású (0,5-nél
  // az apró elemek elmosódnak). A ház a képernyő nagy részét takarja, a csapadék a réseiben látszik
  rain: [
    { t: "rain", P: 640, v: 1150, n: 60, q: 0.8, len: [56, 92], w: 2.4, a: [0.66, 0.95] },
    { t: "rain", P: 512, v: 880, n: 140, q: 0.75, len: [32, 54], w: 1.8, a: [0.5, 0.76] },
    { t: "rain", P: 384, v: 640, n: 220, q: 0.75, len: [20, 34], w: 1.5, a: [0.42, 0.64] },
  ],
  pour: [
    { t: "rain", P: 640, v: 1320, n: 110, q: 0.8, len: [66, 108], w: 2.5, a: [0.68, 0.96] },
    { t: "rain", P: 512, v: 1020, n: 270, q: 0.75, len: [38, 62], w: 1.9, a: [0.52, 0.78] },
    { t: "rain", P: 384, v: 740, n: 420, q: 0.75, len: [22, 38], w: 1.5, a: [0.44, 0.66] },
  ],
  snow: [
    { t: "snow", P: 512, v: 62, n: 70, q: 0.8, r: [4.2, 7], a: [0.42, 0.66], soft: true, sway: [18, 3.6] },
    { t: "snow", P: 448, v: 42, n: 230, q: 0.8, r: [2.3, 3.6], a: [0.86, 1], sway: [12, 4.8] },
    { t: "snow", P: 384, v: 28, n: 400, q: 0.75, r: [1.5, 2.4], a: [0.74, 0.95], sway: [8, 6.4] },
  ],
  sleet: [
    { t: "rain", P: 512, v: 820, n: 150, q: 0.75, len: [28, 46], w: 1.7, a: [0.5, 0.76] },
    { t: "snow", P: 448, v: 135, n: 220, q: 0.8, r: [2, 3.2], a: [0.82, 1], sway: [6, 2.6] },
    { t: "rain", P: 384, v: 620, n: 180, q: 0.75, len: [18, 30], w: 1.4, a: [0.4, 0.62] },
  ],
};
const rnd = (a, b) => a + Math.random() * (b - a);

// a dőlés (vízszintes / függőleges elmozdulás aránya) a szélsebességből (km/h): eső 6°…24°, zápor +3°, hó lankásabban sodródik
const slope = (t, kind, wind) => {
  const w = Number.isFinite(wind) ? Math.max(0, Math.min(60, wind)) : 8;
  if (t === "snow") return Math.min(0.7, 0.1 + w * 0.012);
  return Math.tan(((Math.min(24, 6 + w * 0.5) + (kind === "pour" ? 3 : 0)) * Math.PI) / 180);
};

// egy réteg vászna: (W + s·P + 2·pad) × (H + P) CSS-képpont, a (s·P, P) irányban ismétlődő tartalommal
function drawLayer(L, kind, W, H, wind) {
  const s = slope(L.t, kind, wind), P = L.P, pad = (L.sway?.[0] || 0) + 8, cw = Math.ceil(W + s * P + 2 * pad), ch = H + P;
  const qd = L.q * Math.min(window.devicePixelRatio || 1, 1.5), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(cw * qd)); c.height = Math.max(1, Math.round(ch * qd));
  const g = c.getContext("2d"); g.scale(qd, qd); g.lineCap = "round";
  // a látszó darabszám a területtel arányos (legfeljebb 2,2-szeres); egy ismétlődési sávban (P magas) ennek P / H része kell – a sáv balra s·ch-val
  // szélesebb, mert a balról bedőlő elemek is innen indulnak
  const vis = L.n * Math.min(2.2, (W * H) / REF_AREA), x0 = -s * ch, n = Math.round((vis * P * (cw - x0)) / (W * H)), K = Math.ceil(ch / P);
  for (let i = 0; i < n; i++) {
    const x = rnd(x0, cw), y = rnd(0, P), a = rnd(L.a[0], L.a[1]);
    if (L.t === "rain") {
      const len = rnd(L.len[0], L.len[1]);
      for (let k = 0; k <= K; k++) {
        const X = x + k * s * P, Y = y + k * P;
        if (X < -len || X - s * len > cw) continue;
        const gr = g.createLinearGradient(X - s * len, Y - len, X, Y);
        gr.addColorStop(0, "rgba(226,236,255,0)"); gr.addColorStop(0.75, `rgba(226,236,255,${(a * 0.8).toFixed(2)})`); gr.addColorStop(1, `rgba(240,246,255,${a.toFixed(2)})`);
        g.strokeStyle = gr; g.lineWidth = L.w; g.beginPath(); g.moveTo(X - s * len, Y - len); g.lineTo(X, Y); g.stroke();
      }
    } else {
      const r = rnd(L.r[0], L.r[1]);
      for (let k = 0; k <= K; k++) {
        const X = x + k * s * P, Y = y + k * P;
        if (X < -r || X > cw + r) continue;
        const gr = g.createRadialGradient(X, Y, 0, X, Y, r);
        gr.addColorStop(0, `rgba(255,255,255,${a.toFixed(2)})`); gr.addColorStop(L.soft ? 0.45 : 0.6, `rgba(255,255,255,${(a * (L.soft ? 0.6 : 0.8)).toFixed(2)})`); gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr; g.beginPath(); g.arc(X, Y, r, 0, 6.2832); g.fill();
      }
    }
  }
  const d = P / L.v;
  c.className = "fall";
  c.style.cssText = `left:${(-s * P - pad).toFixed(1)}px;top:${-P}px;width:${cw}px;height:${ch}px;--tx:${(s * P).toFixed(2)}px;--ty:${P}px;--d:${d.toFixed(3)}s;--dl:${(-Math.random() * d).toFixed(3)}s`;
  if (!L.sway) return c;
  const sw = document.createElement("div");
  sw.className = "sw";
  sw.style.cssText = `--sa:${L.sway[0]}px;--sd:${L.sway[1]}s;--sdl:${(-Math.random() * L.sway[1] * 2).toFixed(2)}s`;
  sw.appendChild(c);
  return sw;
}

// a rétegek kezelője: ref után egy .wxl doboz; set(kind, { wind }) – kind: rain | pour | snow | sleet | null
export function createPrecipLayers(ref) {
  const box = document.createElement("div");
  box.className = "wxl";
  ref.parentNode.insertBefore(box, ref.nextSibling);
  let cur = null, opts = {}, clearT = 0, sizeT = 0, size = "";
  const build = () => {
    const W = box.clientWidth, H = box.clientHeight;
    box.textContent = "";
    if (!cur || !W || !H) return;
    size = `${W}x${H}`;
    box.classList.toggle("still", calm()); // csökkentett mozgás: álló rétegek
    for (const L of KINDS[cur] || []) box.appendChild(drawLayer(L, cur, W, H, opts.wind));
  };
  // átméretezéskor (elforgatás, ablakméret) újrarajzol – a vásznak a keret méretéhez készülnek
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => {
    if (!cur || size === `${box.clientWidth}x${box.clientHeight}`) return;
    clearTimeout(sizeT); sizeT = setTimeout(build, 300);
  }) : null;
  ro?.observe(box);
  return {
    box,
    set(kind, o = {}) {
      kind = KINDS[kind] ? kind : null;
      clearTimeout(clearT);
      if (!kind) { // elhalványul (1,5 mp), utána a vásznak felszabadulnak
        cur = null; box.classList.remove("on");
        clearT = setTimeout(() => { if (!cur) box.textContent = ""; }, 1700);
        return;
      }
      const same = cur === kind && opts.wind === o.wind && box.childElementCount;
      cur = kind; opts = o;
      if (!same) build();
      box.classList.add("on");
    },
    destroy() { clearTimeout(clearT); clearTimeout(sizeT); ro?.disconnect(); box.remove(); },
  };
}
