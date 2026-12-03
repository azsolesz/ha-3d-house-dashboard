// Szélvonalak (house-3d-view): a levegő rajza – klíma fűt / hűt, nyitott ablak / ajtó hideg, meleg és enyhe levegője.
//
// A rajz csak szélvonalakból áll: a fénycsíkok „fénysugárnak” hatottak, és a kerek pamacsok („bogyók”) sem váltak be. A vonalak kicsit vastagabbak az
// eredeti tervnél (WIDTH).
//
// A LÁTVÁNY: vékony, kanyargó, hullámzó vonalak, mint a szél az időjárás-térképeken – a két végükön elvékonyodnak, a fej felé nő a kilengésük,
// némelyik végén kis nyitott kampó (örvény). Nem fény: nincs fénylő mag, ragyogás, egy pontból sugárzó nyaláb. Kéttónusú: halvány, sötét kontúr (a
// világos padlón ez adja a kontrasztot) + világos mag (a sötét házon ez látszik). Hideg: kékesfehér, a szoba belsejében talált sávban (drafts.js
// _screenPlace); meleg: halvány borostyán, felfelé hajlik és remeg; enyhe: kevés, halvány, lassú; klíma: irányított, gyorsabb sugár (fűtés felfelé,
// hűtés lefelé hajlik); calm (a huzatnál mindig): két vonallal kevesebb, lassabb.
//
// MŰSZAKI KERETEK (a falitablet miatt, mérve: 10 mp alatt 0 festés, 0 fő szálas képkocka – az élő SVG-fonalas változat 3606, ill. 8415 festés): csak
// transform és opacity animál (CSS @keyframes, JS-hurok nincs); az alak egyszer készül el (kitöltött SVG-forma színátmenettel); nincs filter, mask,
// clip-path sem a vonalakon, sem az őseiken; légáramonként legfeljebb 6 animált elem. A vonal az elem saját tengelyeiben él (+x = a fúvás iránya); a
// „fel” irányt a --upx / --upy, a hosszt a --L adja (climate.js, drafts.js frissíti minden motor-képkockán).
//
// FIGYELEM: a vonalak sorszám-osztálya szn1…szn6 – n1…n6 NEM lehet: a .pic .n3 szabály (opacity: 0 !important) eltüntetné az n3-at, és az animációja
// a fő szálra kerülne (mérve: egyetlen vonaltól 3 mp alatt 361 fő szálas képkocka).

// a vonalak vastagság-szorzója (1 = az eredeti terv)
const WIDTH = 1.35;

// ---- a vonalak alakja (kézzel hangolt receptek)
const RECIPES = [
  { B: 92, amp: 2.2, fr: 0.85, ph: 0.3, curl: +1, R: 3.2, w: 1.9 },   // 0 hosszú, lágy S, a végén nyitott kampó
  { B: 86, amp: 1.6, fr: 1.1, ph: 1.7, curl: 0, R: 0, w: 1.6 },       // 1 közepes, enyhe hullám, elfogyó vég
  { B: 96, amp: 2.4, fr: 0.7, ph: 3.4, curl: 0, R: 0, w: 1.8 },       // 2 hosszú, nagy, lassú ív
  { B: 74, amp: 1.3, fr: 1.25, ph: 0.6, curl: -1, R: 2.5, w: 1.5 },   // 3 rövidebb, ellenkező kampó
  { B: 90, amp: 1.9, fr: 0.95, ph: 5.0, curl: 0, R: 0, w: 1.8 },      // 4 hosszú, sima
  { B: 66, amp: 1.1, fr: 0.8, ph: 2.4, curl: 0, R: 0, w: 1.4 },       // 5 rövid, halk foszlány
];
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Középvonal: hullám (a fej felé táguló kilengéssel), utána szűkülő spirál (örvény).
function centerline(r) {
  const pts = [], N = 44;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    pts.push([t * r.B, r.amp * (0.3 + 0.7 * t) * Math.sin(2 * Math.PI * r.fr * t + r.ph) - r.amp * 0.3 * Math.sin(r.ph)]);
  }
  if (r.curl) {
    let [x, y] = pts[pts.length - 1];
    const [px, py] = pts[pts.length - 2];
    let th = Math.atan2(y - py, x - px);
    const M = 24, turn = 1.3 * Math.PI, dth = turn / M;
    for (let i = 1; i <= M; i++) { const rad = r.R * 1.2 * (1 - 0.5 * (i / M)); th += r.curl * dth; x += Math.cos(th) * rad * dth; y += Math.sin(th) * rad * dth; pts.push([x, y]); }
  }
  return pts;
}
// Változó vastagságú kitöltött forma a középvonal körül: a farok 0-ra fogy, a test közepe-eleje a legvastagabb, a csúcs vékony.
function outline(pts, wmax, grow, add) {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = s[s.length - 1], L = [], R = [];
  for (let i = 0; i < pts.length; i++) {
    const u = s[i] / tot, a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    const w = (wmax * sm(0, 0.34, u) * (1 - 0.8 * sm(0.78, 1, u))) * grow + add * sm(0, 0.2, u) * (1 - sm(0.9, 1, u));
    L.push([pts[i][0] + (nx * w) / 2, pts[i][1] + (ny * w) / 2]); R.push([pts[i][0] - (nx * w) / 2, pts[i][1] - (ny * w) / 2]);
  }
  const all = L.concat(R.reverse());
  return { d: "M" + all.map((p) => p[0].toFixed(2) + " " + p[1].toFixed(2)).join("L") + "Z", pts: all };
}
// Egy vonal SVG-je: a kontúr (sötét, széles, halvány) és a mag (világos), mindkettő a faroktól a fej felé erősödő színátmenettel.
let uid = 0;
function lineSvg(ri, F, cls, extra) {
  const r = RECIPES[ri], c = centerline(r), core = outline(c, r.w * 1.2 * WIDTH, 1, 0), halo = outline(c, r.w * 1.2 * WIDTH, 1.85, 0.45 * WIDTH);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of halo.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  x0 -= 0.6; y0 -= 0.6; x1 += 0.6; y1 += 0.6;
  const bw = x1 - x0, bh = y1 - y0, id = "szg" + ++uid, xe = Math.max(...c.map((p) => p[0]));
  // A méret és a hely a --L-hez kötve (forgatáskor is arányos marad); a transform-origin a farok pontja (0, 0).
  const st = `width:calc(var(--L) * ${(F * bw / 100).toFixed(4)});aspect-ratio:${bw.toFixed(2)}/${bh.toFixed(2)};`
    + `left:calc(var(--L) * ${(F * x0 / 100).toFixed(4)});top:calc(var(--L) * ${(F * y0 / 100).toFixed(4)});`
    + `transform-origin:${((-x0 / bw) * 100).toFixed(2)}% ${((-y0 / bh) * 100).toFixed(2)}%;${extra || ""}`;
  const stops = (k) => [[0, 0], [0.28, 0.28], [0.6, 0.88], [0.86, 1], [1, 0.7]]
    .map(([o, a]) => `<stop offset="${o}" style="stop-color:var(${k});stop-opacity:${a}"/>`).join("");
  // Az animált elem egy HTML-burkoló (b), az SVG benne álló tartalom: egyszerű HTML-doboz, ezt a kompozitor biztosan viszi. (A mért fő szálas
  // képkockákat nem az SVG okozta, hanem az n3 osztálynév ütközése – lásd lent.)
  return `<b class="${cls}" style="${st}"><svg viewBox="${x0.toFixed(2)} ${y0.toFixed(2)} ${bw.toFixed(2)} ${bh.toFixed(2)}" aria-hidden="true">`
    + `<defs><linearGradient id="${id}k" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${xe.toFixed(1)}" y2="0">${stops("--szk")}</linearGradient>`
    + `<linearGradient id="${id}c" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${xe.toFixed(1)}" y2="0">${stops("--szc")}</linearGradient></defs>`
    + `<path d="${halo.d}" fill="url(#${id}k)"/><path d="${core.d}" fill="url(#${id}c)"/></svg></b>`;
}

// ---------------------------------------------------------------- elemek légáram-típusonként
// FIGYELEM: a sorszám-osztály szn1…szn6 (nem n1…n6!) – az alkalmazás .pic .n3 szabálya (opacity: 0 !important) eltüntette az n3-at, és az !important
// miatt az animációja a fő szálra került (mérve: 3 mp alatt 361 fő szálas képkocka egyetlen vonaltól). Minden vonal: recept, hossz-szorzó (F · L px),
// oldalhelyzet (--z: −1…1), késleltetés (--dl: a ciklus hányadában), tempó-szorzó (--tm).
const AIR_SET = [[2, .7, -.55, 0, 1], [1, .62, -.2, -.36, .94], [4, .68, .15, -.7, 1.06], [0, .64, .5, -.18, .97], [5, .5, -.9, -.52, 1.1], [3, .52, .85, -.86, .9]];
const DRAFT_SET = [[0, .58, -.8, 0, 1], [2, .62, -.3, -.55, 1.08], [1, .54, .15, -.3, .92], [4, .58, .55, -.8, 1.04], [3, .48, .9, -.15, .96], [5, .44, -.55, -.66, 1.12]];
const set = (list, cls) => list.map(([ri, F, z, dl, tm], i) => lineSvg(ri, F, `${cls} szn${i + 1}`, `--z:${z};--dl:${dl};--tm:${tm};`)).join("");
export const windLinesHtml = (kind) => `<div class="szw">${set(kind === "air" ? AIR_SET : DRAFT_SET, "szl")}</div>`;

// ---- stílus és mozgás (a styles.js fűzi a kártya stíluslapjába)
export const WIND_LINES_CSS = `
  /* a vonalak tartója: nulla méretű pont a forrásnál (klíma: a kifúvó, huzat: a nyílás) */
  .air .szw, .drf .szw { position: absolute; left: 0; top: 50%; width: 0; height: 0; }
  .air .szw { --hh: var(--c, 45px); } .drf .szw { --hh: var(--h, 60px); }
  /* SZÍNEK – mag (--szc) és kontúr (--szk) */
  .air .szw { --szc: #ffdcaa; --szk: rgba(118,64,14,.28); }
  .air.cool .szw { --szc: #e4f4ff; --szk: rgba(24,62,118,.28); }
  .drf .szw { --szc: #f6f5f1; --szk: rgba(64,64,64,.2); }
  .drf.warm .szw { --szc: #ffe3b6; --szk: rgba(120,68,18,.26); }
  .drf.cold .szw { --szc: #ecf7ff; --szk: rgba(28,64,112,.3); }
  .szl { position: absolute; display: block; overflow: visible; opacity: 0; will-change: transform, opacity; pointer-events: none; }
  .szl > svg { display: block; width: 100%; height: 100%; overflow: visible; }
  /* MOZGÁS – a vonal a farkánál fogva (transform-origin) indul a forrásnál, előrehalad, a kilengése (--z) legyezőszerűen nő; a meleg a „fel”
     (--upx, --upy) felé hajlik, a hideg ellenkezőleg; közben megnyúlik (scaleX) és elhalványul. Pályapontok: a (indul), b (közép), c (vége). */
  .szl { --o1: .9; --o2: .65; --s0: .5; --s2: 1.12; --fan: 7deg; --bend: 0deg; --drift: 0px; --sp0: .16; --sp1: .45; --sp2: .7;
    --xa: -.04; --xb: .3; --xc: .66; --wv: 0px;
    --x0: calc(var(--L) * var(--xa)); --y0: calc(var(--hh) * var(--z) * var(--sp0));
    --x1: calc(var(--L) * var(--xb) + var(--upx, 0) * var(--drift) * .35); --y1: calc(var(--hh) * var(--z) * var(--sp1) + var(--upy, 0) * var(--drift) * .35 + var(--wv));
    --x2: calc(var(--L) * var(--xc) + var(--upx, 0) * var(--drift)); --y2: calc(var(--hh) * var(--z) * var(--sp2) + var(--upy, 0) * var(--drift));
    --r0: calc(var(--z) * var(--fan) * .6); --r1: calc(var(--z) * var(--fan) + var(--upy, 0) * var(--bend) * .4); --r2: calc(var(--z) * var(--fan) * 1.2 + var(--upy, 0) * var(--bend)); }
  @keyframes szf {
    0% { transform: translate(var(--x0), var(--y0)) rotate(var(--r0)) scaleX(var(--s0)); opacity: 0; }
    16% { opacity: var(--o1); }
    45% { transform: translate(var(--x1), var(--y1)) rotate(var(--r1)) scaleX(1); }
    74% { opacity: var(--o2); }
    100% { transform: translate(var(--x2), var(--y2)) rotate(var(--r2)) scaleX(var(--s2)); opacity: 0; } }
  /* meleg: a pálya közben finoman remeg (két kis oldalkitérés), mint a hőség */
  @keyframes szw {
    0% { transform: translate(var(--x0), var(--y0)) rotate(var(--r0)) scaleX(var(--s0)); opacity: 0; }
    16% { opacity: var(--o1); }
    30% { transform: translate(calc(var(--x0) * .45 + var(--x1) * .55), calc(var(--y0) * .45 + var(--y1) * .55 - 1.6px)) rotate(calc(var(--r1) - 2deg)) scaleX(.85); }
    52% { transform: translate(var(--x1), calc(var(--y1) + 1.6px)) rotate(calc(var(--r1) + 2deg)) scaleX(1); }
    74% { opacity: var(--o2); transform: translate(calc(var(--x1) * .4 + var(--x2) * .6), calc(var(--y1) * .4 + var(--y2) * .6 - 1.2px)) rotate(calc(var(--r1) * .4 + var(--r2) * .6 - 1.5deg)) scaleX(1.05); }
    100% { transform: translate(var(--x2), var(--y2)) rotate(var(--r2)) scaleX(var(--s2)); opacity: 0; } }
  .air.on .szl, .drf.on .szl { animation: szf calc(var(--szT) * var(--tm) * var(--spm, 1)) cubic-bezier(.33, .08, .5, 1) infinite;
    animation-delay: calc(var(--szT) * var(--tm) * var(--spm, 1) * var(--dl)); }
  /* KLÍMA: irányított sugár – keskeny indulás, hosszú, gyors út; fűtés felfelé hajlik, hűtés lefelé süllyed */
  .air .szw { --szT: 3.4s; } .air.cool .szw { --szT: 3s; }
  .air .szl { --sp0: .07; --sp1: .18; --sp2: .3; --xb: .4; --xc: .92; --fan: 2.5deg; --bend: 13deg; --drift: calc(var(--hh) * .36); --o1: .95; --o2: .72; --s2: 1.15; }
  .air.cool .szl { --bend: -12deg; --drift: calc(var(--hh) * -.32); }
  /* HUZAT: lustább, szabálytalanabb; meleg felfelé száll és remeg, enyhe alig van */
  .drf .szw { --szT: 7.2s; } .drf.warm .szw { --szT: 5.6s; }
  .drf .szl { --sp0: .14; --sp1: .3; --sp2: .45; --xc: .52; --o1: .7; --o2: .48; --fan: 5deg; }
  .drf.warm .szl { --sp0: .16; --sp1: .38; --sp2: .58; --xc: .62; --fan: 7deg; --bend: 20deg; --drift: calc(var(--hh) * .5); --o1: .92; --o2: .62; }
  .drf.on.warm .szl { animation-name: szw; }
  .drf.cold .szl { --sp0: .3; --sp1: .55; --sp2: .8; --xa: 0; --xb: .25; --xc: .42; --fan: 3deg; --o1: .95; --o2: .7; --s2: 1.05; }
  /* a sáv a ház belsejében talált hely (drafts.js _screenPlace): a vonalak a sávon belül maradnak – nincs süllyedés, kis legyező; hely nélkül rejtve */
  .drf.nosp .szw { display: none; }
  .drf.mild .szl.szn5, .drf.mild .szl.szn6 { display: none; }
  /* CALM: két vonallal kevesebb; a lassítás a --spm (styles.js.drf.on.calm) */
  .drf.calm .szl.szn5, .drf.calm .szl.szn6 { display: none; }
  /* CSÖKKENTETT MOZGÁS: álló kép – a vonalak a pályájuk közepén */
  @media (prefers-reduced-motion: reduce) {
    .air.on .szl, .drf.on .szl { animation: none; opacity: .6; transform: translate(var(--x1), var(--y1)) rotate(var(--r1)); } }`;
