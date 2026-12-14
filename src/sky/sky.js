// =====================================================================================================================
// house-sky.js – dinamikus Halloween háttér a nap állása szerint, önálló webkomponens: <house-sky> A sablon SVG (src, pl. /local/render/hatter_halloween_egbolt.svg) {token}-jeit a sun.sun magassága (elevation, fok)
// szerinti paletta tölti ki; a kész kép raszteres háttérként (Blob URL) kerül ki, az új 3 mp alatt áttűnik a régire. Teljesítmény: csak 1°-os napmozgásra rajzol újra (napnyugtakor kb. 4 percenként), −14° alatt és
// +20° fölött soha (a paletta ott állandó); rejtett lapon sem. A kitöltés ~0,25 ms; a fő költség a kép egyszeri raszterizálása és az áttűnés alatti üvegpanel-elmosás. Használat: const s =
// document.createElement("house-sky"); s.src = "…svg"; s.hass = hass; – a haz-nappali kártya background_sky-jából. Esemény: "house-sky-change" { url } – minden új képnél (pl. az oldalak hátteréhez). Tesztelés:
// …?egbolt=-8 → rögzített napmagasság; ?egbolt=demo → éjszakától nappalig és vissza, 1,2 mp/fok. Témák: a sablon data-nu-theme="osz" jelölése választ (nincs jelölés = halloween). Őszi téma: saját paletta (NU_OSZ), a
// kép az időjáráshoz is igazodik (WEATHER_EFFECTS; ?idojaras=cloudy), figura nincs. Téli téma: data-nu-theme="tel" (a sablont a winter_svg.py generátor készíti, paletta: WINTER_PALETTE); a témák palettái a
// THEME_PALETTES-ben vannak. Teljesítmény: ha a sablon mellett van <sablon neve>/manifest.json (a sky_images.mjs készíti), a kész WebP-képeket tölti: az SVG
//   feldolgozása 1–2 mp-re megakasztotta a fő szálat minden váltásnál (4× lassított CPU-n mérve). Sablon vagy paletta módosítása után a képeket újra le kell gyártani. Ha nincs manifest vagy kép, a sablon közvetlen feldolgozása fut.
// Figurák: 4–6 percenként egy Halloween-figura jelenik meg a kép szélén, csak dísz (nem kattintható):
//   szellem, boszorkány, pók, macska, denevérraj, holló, csontváz, bagoly, zombikéz, koponya (10 féle; egyszerre csak egy, kétszer egymás után nem ugyanaz).
//   A pályák a falitablet elrendezéséhez igazodnak: nem mennek az üvegpanelek (infóoszlop, dokk) mögé, mert ott minden képkockában
//   újra kellene számolni az elmosást; csak transform/opacity animálódik (a kompozitor végzi), utána az elem törlődik.
//   A macska és a zombikéz a jobb szélső kis tök mögül bújik elő, a koponya a bal szélsőből; mind napszaktól függetlenül jöhet.
//   Tesztelés: ?figura=demo → 12 mp-enként sorban mind; ?figura=<név> (pl. owl) → 12 mp-enként csak az.
// =====================================================================================================================
// ---- paletta: kulcspontok (napmagasság, fok) – éjszaka, kék óra, naplemente (az eredeti kép), arany óra, nappal ----
// BEGIN_NU_SKY
import { WEATHER_EFFECTS } from "../common/weather-effects.js";
import { E } from "../common/model/entities.js";
import { resolveWeatherEntity } from "../common/model/weather-entity.js";
const HALLOWEEN_PALETTE = [
  [-14, { // éjszaka: mély lila-indigó, csillagok, telihold, világító ablakok és tökarcok
    sky0: "#07050f", sky1: "#120a22", sky2: "#1c1030", sky3: "#241335", sky4: "#0d0716", glow0: "#6f4fb0", glow1: "#3c2a6e", glow2: "#22163f", glowO: .35, glowY: 760,
    cloud: "#3a2f5c", cloudO: .22, haze: "#4a3b78", hazeO: .45, starO: 1, moonO: 1, sunO: 0, sunY: 900, sunS: .5, sunGlow: "#ff9a5c", spotO: 0,
    sun0: "#ffcf9a", sun1: "#ff9a5c", sun2: "#d0503a", cas0: "#1a0e24", cas1: "#22122c", cas2: "#2a1634", winO: 1,
    h1a: "#261230", h1b: "#190b22", tomb: "#21102a", h2a: "#160a1f", h2b: "#0c0612", tree: "#0b0510", fence: "#130a1b", bat: "#06030b", batO: .9,
    g0: "#0e0714", g1: "#050208", grass: "#150a1d", stem: "#1c0e24", face0: "#fffbe0", face1: "#ffe07a", face2: "#ffab2e", fglowO: .8, poolO: .75, vigO: .7 }],
  [-6, { // kék óra / alkony: lila-bíbor ég, a horizonton még parázs, előbújó csillagok
    sky0: "#160c2e", sky1: "#33174b", sky2: "#5c255a", sky3: "#7a3356", sky4: "#22102c", glow0: "#ff9a5c", glow1: "#c8504a", glow2: "#7a2f55", glowO: .55, glowY: 700,
    cloud: "#8a4a6a", cloudO: .28, haze: "#b0607a", hazeO: .6, starO: .5, moonO: .55, sunO: .5, sunY: 760, sunS: .9, sunGlow: "#ff9a5c", spotO: .05,
    sun0: "#ffd6a0", sun1: "#ff9a5c", sun2: "#d0503a", cas0: "#36163a", cas1: "#441c42", cas2: "#562646", winO: 1,
    h1a: "#4c1d48", h1b: "#30123a", tomb: "#3c1540", h2a: "#2d1035", h2b: "#180920", tree: "#180920", fence: "#24102c", bat: "#1a0822", batO: .95,
    g0: "#1c0a22", g1: "#0c0410", grass: "#26102e", stem: "#2c1236", face0: "#fffbe0", face1: "#ffe07a", face2: "#ffab2e", fglowO: .65, poolO: .6, vigO: .6 }],
  [1, { // naplemente: az eredeti kép
    sky0: "#241032", sky1: "#4e1c44", sky2: "#8a3048", sky3: "#a8403f", sky4: "#3a1438", glow0: "#ffb35c", glow1: "#e9733b", glow2: "#b94843", glowO: 1, glowY: 540,
    cloud: "#d0674a", cloudO: .4, haze: "#f08a5a", hazeO: 1, starO: .08, moonO: 0, sunO: 1, sunY: 540, sunS: 1, sunGlow: "#ffc46b", spotO: .1,
    sun0: "#fff3c4", sun1: "#ffd27a", sun2: "#f6a04e", cas0: "#5a2147", cas1: "#6e2a4c", cas2: "#8a3a4c", winO: .85,
    h1a: "#7b2f50", h1b: "#4f1d45", tomb: "#5c2149", h2a: "#4a1a42", h2b: "#2a0f30", tree: "#2c0f33", fence: "#3a1440", bat: "#2a0d30", batO: 1,
    g0: "#2e1034", g1: "#160818", grass: "#3a1442", stem: "#4b1d52", face0: "#fffbe0", face1: "#ffe07a", face2: "#ffab2e", fglowO: .55, poolO: .55, vigO: .55 }],
  [8, { // arany óra: barackos-mályva ég, a nap feljebb és kisebb, a fények kialszanak
    sky0: "#4a3a6e", sky1: "#7c4a72", sky2: "#b8646a", sky3: "#dc8a66", sky4: "#5c3050", glow0: "#ffd08a", glow1: "#f2a060", glow2: "#c8705a", glowO: .75, glowY: 420,
    cloud: "#eaa07a", cloudO: .45, haze: "#f6b08a", hazeO: .7, starO: 0, moonO: 0, sunO: 1, sunY: 400, sunS: .62, sunGlow: "#ffd890", spotO: .06,
    sun0: "#fffbe6", sun1: "#ffe7a6", sun2: "#ffc070", cas0: "#6a3456", cas1: "#7a3e5c", cas2: "#94505c", winO: .3,
    h1a: "#7e3c5c", h1b: "#58284e", tomb: "#5e2a50", h2a: "#4c2246", h2b: "#2e1434", tree: "#2c1232", fence: "#3c1a42", bat: "#2a0d30", batO: .6,
    g0: "#2e1436", g1: "#170a1c", grass: "#3e1a46", stem: "#4c3040", face0: "#d89048", face1: "#b06a2e", face2: "#7e3c1c", fglowO: .2, poolO: .18, vigO: .45 }],
  [20, { // nappal: világos, ködös-pasztell őszi ég, fehér felhők, kis magas nap; a kastély kékesszürke a párában
    sky0: "#6e82b4", sky1: "#98a4cc", sky2: "#c6bfd6", sky3: "#e6cfc2", sky4: "#8c7fa0", glow0: "#fff4d8", glow1: "#ffe2b8", glow2: "#e8c4c0", glowO: .5, glowY: 300,
    cloud: "#f6eef0", cloudO: .78, haze: "#f2e2e2", hazeO: .55, starO: 0, moonO: 0, sunO: 1, sunY: 300, sunS: .42, sunGlow: "#fff2c0", spotO: 0,
    sun0: "#fffef8", sun1: "#fff6d6", sun2: "#ffe4a0", cas0: "#6c6084", cas1: "#7c6e90", cas2: "#9486a0", winO: 0,
    h1a: "#6e5a80", h1b: "#54446a", tomb: "#58486c", h2a: "#46385a", h2b: "#2c2440", tree: "#2a2038", fence: "#3a2e4a", bat: "#2a2038", batO: 0,
    g0: "#382c44", g1: "#201828", grass: "#3e3250", stem: "#46522e", face0: "#4a2612", face1: "#3a1c0c", face2: "#2a1208", fglowO: 0, poolO: 0, vigO: .22 }],
];
const mixColor = (a, b, t) => {
  if (typeof a === "number") return +(a + (b - a) * t).toFixed(3);
  const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const A = h(a), B = h(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
};
// őszi téma (a sablon: data-nu-theme="osz", generátor: autumn_svg.py) – éjszaka, kék óra, naplemente, arany óra, nappal; figurák nélkül
const AUTUMN_PALETTE = [
  [-14, { sky0: "#060a1a", sky1: "#0c1330", sky2: "#161f42", sky3: "#222c54", glow0: "#5a6aa8", glowO: .3, glowY: 520, sun0: "#ffd9a8", sun1: "#ff9a5c", sunO: 0, sunX: 640, sunY: 700, sunS: 1, moonO: 1, starO: 1,
    cloud: "#2a3358", cloud2: "#171d38", cl1O: .35, cl2O: 0, ovc0: "#161a28", ovc1: "#2a2f40", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0l: "#2c3a66", gl: "#161c2c", gd: "#060810", bark: "#020308", rayO: 0, lightO: 0, mt0a: "#1f2a4e", mt0s: "#141c3a", mt0b: "#1a2342", mt1a: "#151c38", mt1b: "#121830", haze: "#333f6c", hazeO: .3, hl1a: "#121830", hl1b: "#0e1326", hl2a: "#0d1122", hl2b: "#0a0d1a", g0: "#0b0f1a", g1: "#060810", path: "#1a1e2c",
    fa0: "#12131f", fa1: "#1b1826", fa2: "#261d2c", fa3: "#332532", lf0: "#080a14", lf1: "#141022", lf2: "#21182a", lf3: "#302030", lf4: "#463040", trunk: "#05060c", trunkL: "#10111c", vig: "#02030a", vigO: .6, topO: .4 }],
  [-6, { sky0: "#141a42", sky1: "#2f2c68", sky2: "#6c4880", sky3: "#c87468", glow0: "#ff9a5c", glowO: .6, glowY: 640, sun0: "#ffd9a8", sun1: "#ff9a5c", sunO: .5, sunX: 650, sunY: 440, sunS: 1, moonO: .5, starO: .5,
    cloud: "#7a4e7c", cloud2: "#3a2a58", cl1O: .45, cl2O: 0, ovc0: "#1c1c2c", ovc1: "#3a3644", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0l: "#8a5c88", gl: "#2e2232", gd: "#0c0814", bark: "#05030a", rayO: .16, lightO: .2, mt0a: "#4a3a70", mt0s: "#37295c", mt0b: "#6e4670", mt1a: "#33285a", mt1b: "#44305c", haze: "#b06a78", hazeO: .4, hl1a: "#2e2244", hl1b: "#241a38", hl2a: "#241a34", hl2b: "#1a1428", g0: "#1c1426", g1: "#0e0a16", path: "#3a2c3c",
    fa0: "#2a1a30", fa1: "#44202e", fa2: "#5c2a2c", fa3: "#74382e", lf0: "#120c1c", lf1: "#2c1426", lf2: "#4c1c26", lf3: "#6c2c28", lf4: "#90462c", trunk: "#0c0814", trunkL: "#20162a", vig: "#080414", vigO: .5, topO: .4 }],
  [1, { sky0: "#2c2a64", sky1: "#7c4a80", sky2: "#e27a5c", sky3: "#ffc270", glow0: "#ffcf80", glowO: 1, glowY: 560, sun0: "#fff3c8", sun1: "#ffb25a", sunO: 1, sunX: 640, sunY: 350, sunS: 1.05, moonO: 0, starO: .05,
    cloud: "#f09a78", cloud2: "#a85a70", cl1O: .55, cl2O: 0, ovc0: "#3e3a48", ovc1: "#6c6268", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0l: "#e09684", gl: "#8a5430", gd: "#26120e", bark: "#10070e", rayO: .5, lightO: .4, mt0a: "#8c5c8a", mt0s: "#5c3a6a", mt0b: "#c07a7c", mt1a: "#5e3c6e", mt1b: "#84506a", haze: "#ffae7a", hazeO: .6, hl1a: "#7c4a3c", hl1b: "#5c3430", hl2a: "#6a3a26", hl2b: "#482620", g0: "#4e2c1e", g1: "#26140f", path: "#a07048",
    fa0: "#7a2c20", fa1: "#ac3e1e", fa2: "#d86a20", fa3: "#f09c34", lf0: "#34121e", lf1: "#74201e", lf2: "#bc3e1c", lf3: "#ea7a20", lf4: "#ffb83c", trunk: "#1e0e14", trunkL: "#4a2a20", vig: "#180818", vigO: .4, topO: .42 }],
  [8, { sky0: "#54749c", sky1: "#8ea4c4", sky2: "#e6c8a8", sky3: "#ffdc9e", glow0: "#ffe0a0", glowO: .75, glowY: 380, sun0: "#fff8d8", sun1: "#ffd26a", sunO: 1, sunX: 610, sunY: 240, sunS: .9, moonO: 0, starO: 0,
    cloud: "#fce6ce", cloud2: "#c4a8a8", cl1O: .7, cl2O: 0, ovc0: "#5c5c64", ovc1: "#90908e", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0l: "#efdcc4", gl: "#b8863e", gd: "#50301c", bark: "#180c08", rayO: .42, lightO: .32, mt0a: "#8e9cb8", mt0s: "#6c7a94", mt0b: "#c8b4a4", mt1a: "#6e7c84", mt1b: "#9c8c6c", haze: "#ffe0b0", hazeO: .55, hl1a: "#b08440", hl1b: "#8c6430", hl2a: "#a06c2a", hl2b: "#764c22", g0: "#84562a", g1: "#44281a", path: "#c8a06c",
    fa0: "#8e3c1c", fa1: "#c4581c", fa2: "#e68a22", fa3: "#f6b83c", lf0: "#4a1a14", lf1: "#90281a", lf2: "#d24c1a", lf3: "#f08620", lf4: "#ffc440", trunk: "#2a1812", trunkL: "#583c26", vig: "#1c0e0c", vigO: .3, topO: .55 }],
  [20, { sky0: "#3c7cc4", sky1: "#74a8de", sky2: "#b4d4ec", sky3: "#e8f0ee", glow0: "#fff6dc", glowO: .5, glowY: 240, sun0: "#fffdf0", sun1: "#ffe88a", sunO: 1, sunX: 580, sunY: 135, sunS: .8, moonO: 0, starO: 0,
    cloud: "#ffffff", cloud2: "#c0d0e0", cl1O: .85, cl2O: 0, ovc0: "#6a7078", ovc1: "#a4a8aa", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0l: "#f0f5fa", gl: "#bc9648", gd: "#5e4024", bark: "#180f0a", rayO: .26, lightO: .18, mt0a: "#7e9cc2", mt0s: "#5a7aa4", mt0b: "#a8bed4", mt1a: "#6c8c94", mt1b: "#94a080", haze: "#e8f0f0", hazeO: .4, hl1a: "#b8923e", hl1b: "#94742e", hl2a: "#a87a2c", hl2b: "#7e5c24", g0: "#8c6230", g1: "#4c3220", path: "#d4b080",
    fa0: "#8c3e1a", fa1: "#c6601e", fa2: "#e29024", fa3: "#f4bc3a", lf0: "#561e12", lf1: "#9c2e16", lf2: "#da541a", lf3: "#f28c1e", lf4: "#fdc63a", trunk: "#2e1e14", trunkL: "#5e442c", vig: "#101018", vigO: .22, topO: .5 }],
];
// téli téma (a sablon: data-nu-theme="tel", generátor: winter_svg.py: vár az ormon, befagyott tó, falu, fenyők, kerítés süvöltőkkel) – ugyanaz az öt napszak, mint
// ősszel; a hó mindig fent van, pocsolya nincs; az időjárás ugyanúgy hat rá (applyWeather), figura nincs. winO: ablakfény, floodO: a vár díszkivilágítása, auO: sarki
// fény (csak derült éjjel), lsO: hosszú fák árnyéka a havon
const WINTER_PALETTE = [
  [-14, { // éjszaka: holdfényes, kékes hó, csillagok; a faház ablakai világítanak
    sky0: "#050a1c", sky1: "#0b1432", sky2: "#142246", sky3: "#1e2e58", glow0: "#5a70b0", glowO: .32, glowY: 520, sun0: "#ffd9a8", sun1: "#ff9a5c", sunO: 0, sunX: 640, sunY: 700, sunS: 1, moonO: 1, starO: 1,
    cloud: "#283458", cloud2: "#151c38", cl1O: .35, cl2O: 0, ovc0: "#141826", ovc1: "#262c3e", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0a: "#5a6a9c", mt0b: "#2c3866", mt0s: "#1e2850", mt0l: "#7a88b8", rk: "#121830", mt1a: "#2e3a68", mt1b: "#222c54", sp0: "#0c1226", haze: "#34426e", hazeO: .3,
    hl1a: "#3a4878", hl1b: "#24305a", hl2a: "#3e4c7e", hl2b: "#26325c", fa0: "#1a2040", br: "#1a1a30", sp1: "#080c18", sp2: "#0e1424", sn0: "#5a6c9e", sn1: "#2e3a6a",
    g0: "#46568a", g1: "#222c56", gl: "#5e70a8", gd: "#141c40", path: "#34407a", trunk: "#06070e", trunkL: "#141626", bark: "#020308", lf2: "#2a2030", lf3: "#3a2a34", lf4: "#4a343c",
    cab0: "#0e0a14", cab1: "#1a141e", win: "#ffb860", winO: 1, smk: "#5a6890", smkO: .25, rkl: "#1e2440", cs0: "#20263e", cs1: "#343a58", wl0: "#262a48", wl1: "#343a5c", ic0: "#2a3a64", ic1: "#16224a", au0: "#5cffb0", au1: "#9a6cff", auO: .45, floodO: .9, bf: "#3a2030", org: "#3a2424", yel: "#2e2c22", grn: "#1e2420", berry: "#4a1020", lsO: .1, rayO: 0, lightO: 0, sparkO: .18, vig: "#02030a", vigO: .55, topO: .4 }],
  [-6, { // kék óra: kék hó, a láthatáron még rózsaszín, a ház ablakai már világítanak
    sky0: "#121c46", sky1: "#283872", sky2: "#5a5c98", sky3: "#c08494", glow0: "#ff9e7a", glowO: .55, glowY: 640, sun0: "#ffd9a8", sun1: "#ff9a5c", sunO: .45, sunX: 650, sunY: 440, sunS: 1, moonO: .55, starO: .5,
    cloud: "#6a5c8c", cloud2: "#34305c", cl1O: .45, cl2O: 0, ovc0: "#1c1e30", ovc1: "#363a4e", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0a: "#9ca8d8", mt0b: "#5a6098", mt0s: "#3e4682", mt0l: "#c0b8e0", rk: "#262a48", mt1a: "#5a6496", mt1b: "#3e4678", sp0: "#1a2038", haze: "#8a88b8", hazeO: .4,
    hl1a: "#7a86bc", hl1b: "#4c5690", hl2a: "#8290c4", hl2b: "#4e5894", fa0: "#3a3c64", br: "#3a3050", sp1: "#121a2a", sp2: "#1e2a3a", sn0: "#a8b4e0", sn1: "#5e6aa4",
    g0: "#8a96cc", g1: "#4a548e", gl: "#b0a8d8", gd: "#2e3670", path: "#6a72a8", trunk: "#141420", trunkL: "#3a3448", bark: "#08080e", lf2: "#5a3a3e", lf3: "#7a4a44", lf4: "#9a6050",
    cab0: "#24182a", cab1: "#3e2a36", win: "#ffbe68", winO: 1, smk: "#9aa0c8", smkO: .3, rkl: "#3a3e5c", cs0: "#3c3e5a", cs1: "#6a6890", wl0: "#585a84", wl1: "#7c7ca8", ic0: "#8a8cbc", ic1: "#3e4c88", au0: "#5cffb0", au1: "#9a6cff", auO: .12, floodO: .8, bf: "#7a3a4a", org: "#6a3a3a", yel: "#6e6440", grn: "#3e4434", berry: "#8a1c30", lsO: .06, rayO: .12, lightO: .15, sparkO: 0, vig: "#060818", vigO: .5, topO: .42 }],
  [1, { // naplemente: alpesi izzás – rózsaszín hó a csúcsokon, lila árnyékok
    sky0: "#2c3268", sky1: "#7a5288", sky2: "#e08474", sky3: "#ffbe84", glow0: "#ffc890", glowO: 1, glowY: 560, sun0: "#fff0cc", sun1: "#ffa868", sunO: 1, sunX: 640, sunY: 350, sunS: 1.05, moonO: 0, starO: .05,
    cloud: "#f4a088", cloud2: "#a05e7c", cl1O: .55, cl2O: 0, ovc0: "#3e3a4c", ovc1: "#6a6070", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0a: "#ffcab8", mt0b: "#a888b0", mt0s: "#6c6098", mt0l: "#ffd8c4", rk: "#4a3a56", mt1a: "#b490b0", mt1b: "#7e7098", sp0: "#2e2c48", haze: "#ffb48c", hazeO: .55,
    hl1a: "#e8b8b8", hl1b: "#9a8cb0", hl2a: "#f0c0b8", hl2b: "#988cb4", fa0: "#6c5a7c", br: "#56405a", sp1: "#1c2434", sp2: "#3e3e4c", sn0: "#ffd4c0", sn1: "#8c84b8",
    g0: "#f8ccbc", g1: "#8e88b4", gl: "#ffc8a0", gd: "#5c5c94", path: "#c8a8b4", trunk: "#24181e", trunkL: "#5e4044", bark: "#120a0e", lf2: "#8a3c26", lf3: "#b45a2e", lf4: "#d88444",
    cab0: "#40261e", cab1: "#6e4232", win: "#ffc070", winO: .7, smk: "#e8c8c8", smkO: .35, rkl: "#8a6a70", cs0: "#8a6c74", cs1: "#f0b090", wl0: "#b0889a", wl1: "#f4bca4", ic0: "#f0b4a0", ic1: "#8a7cac", au0: "#5cffb0", au1: "#9a6cff", auO: 0, floodO: .25, bf: "#c84c48", org: "#c8602a", yel: "#d89a40", grn: "#6a6436", berry: "#b81c26", lsO: .22, rayO: .5, lightO: .4, sparkO: .3, vig: "#140816", vigO: .38, topO: .45 }],
  [8, { // arany óra (télen ez a nap nagy része): barackszínű napos hó, levendula árnyékok
    sky0: "#3e64a0", sky1: "#7c9cc8", sky2: "#e2cdbc", sky3: "#ffe0b4", glow0: "#ffe2aa", glowO: .65, glowY: 380, sun0: "#fff8de", sun1: "#ffd480", sunO: 1, sunX: 610, sunY: 250, sunS: .9, moonO: 0, starO: 0,
    cloud: "#fde8d4", cloud2: "#c0a8b4", cl1O: .7, cl2O: 0, ovc0: "#5c5e68", ovc1: "#92929a", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0a: "#fff0e0", mt0b: "#c8bcc8", mt0s: "#8c8cb4", mt0l: "#fff4e4", rk: "#5a5468", mt1a: "#d8cad0", mt1b: "#a8a6c0", sp0: "#3e4a5e", haze: "#ffe6cc", hazeO: .4,
    hl1a: "#f4e2d4", hl1b: "#bcb4d0", hl2a: "#f8e6d6", hl2b: "#c0b8d4", fa0: "#8a7c94", br: "#6a5466", sp1: "#22383a", sp2: "#4a5e48", sn0: "#fff2e2", sn1: "#a8acd0",
    g0: "#fbeee0", g1: "#b8b4d4", gl: "#ffe4b8", gd: "#7a80b0", path: "#dcd0d4", trunk: "#34262a", trunkL: "#7c5e50", bark: "#1a1214", lf2: "#a0542a", lf3: "#cc7a36", lf4: "#e8a050",
    cab0: "#5a3828", cab1: "#946040", win: "#ffc870", winO: .15, smk: "#f4e8e0", smkO: .35, rkl: "#9a8a88", cs0: "#a8968e", cs1: "#f0d4b4", wl0: "#d0b8a0", wl1: "#fbe2c4", ic0: "#f0dccc", ic1: "#9aaccc", au0: "#5cffb0", au1: "#9a6cff", auO: 0, floodO: 0, bf: "#e8604a", org: "#ec7a2a", yel: "#ecc040", grn: "#7a8040", berry: "#cc2228", lsO: .22, rayO: .4, lightO: .3, sparkO: .8, vig: "#1a1018", vigO: .3, topO: .55 }],
  [20, { // nappal: tiszta, hideg kék ég, alacsony, sápadt nap, ragyogó fehér hó kék árnyékokkal
    sky0: "#2f6db8", sky1: "#6ea2d8", sky2: "#b6d3ec", sky3: "#e6f0f6", glow0: "#fff8e6", glowO: .5, glowY: 240, sun0: "#fffef6", sun1: "#fff0c0", sunO: 1, sunX: 580, sunY: 150, sunS: .78, moonO: 0, starO: 0,
    cloud: "#ffffff", cloud2: "#c4d2e2", cl1O: .8, cl2O: 0, ovc0: "#6c747e", ovc1: "#a8aeb4", ovcO: 0, capO: 0, fogO: 0, snowO: 0,
    mt0a: "#f4f8fc", mt0b: "#b8cce0", mt0s: "#8ea6c8", mt0l: "#ffffff", rk: "#5a6478", mt1a: "#c8d8e8", mt1b: "#a6bcd2", sp0: "#3c5464", haze: "#eaf2f8", hazeO: .45,
    hl1a: "#e4eef6", hl1b: "#c2d4e6", hl2a: "#eef4fa", hl2b: "#c8d8ea", fa0: "#8a8ea6", br: "#6e6070", sp1: "#24443e", sp2: "#3a6052", sn0: "#ffffff", sn1: "#b4c8e0",
    g0: "#f6f9fc", g1: "#c6d6e8", gl: "#fffaf0", gd: "#7e98bc", path: "#d2dcea", trunk: "#3a2e2c", trunkL: "#7a6658", bark: "#1e1616", lf2: "#9a5a2e", lf3: "#c07a3e", lf4: "#d89a58",
    cab0: "#5a3c2a", cab1: "#8a6040", win: "#ffc870", winO: 0, smk: "#e8eef4", smkO: .35, rkl: "#8a90a0", cs0: "#9aa0ac", cs1: "#d8d4cc", wl0: "#c8bca8", wl1: "#efe6d4", ic0: "#cfe2f0", ic1: "#8eb4d4", au0: "#5cffb0", au1: "#9a6cff", auO: 0, floodO: 0, bf: "#e0564c", org: "#e8782a", yel: "#e6c43a", grn: "#74863e", berry: "#c8202a", lsO: .18, rayO: .22, lightO: .2, sparkO: 1, vig: "#0c1220", vigO: .24, topO: .6 }],
];
// időjárás (az őszi és a téli témában): c = felhőzet 0…1; a kártya weather_entity-jével egyezik A képen nincs hó (capO: 0, a hó állapotokban is az esős kép
// látszik); a sablon rétegei megvannak: télen capO és { snow: 1 }
const grayTone = (x, amt, dim) => {
  const v = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), L = v[0] * .3 + v[1] * .59 + v[2] * .11;
  return "#" + v.map((n) => Math.round(Math.max(0, Math.min(255, (n + (L - n) * amt) * dim))).toString(16).padStart(2, "0")).join("");
};
const applyWeather = (p, w) => {
  const c = w?.c || 0, q = { ...p, fogO: w?.fog || 0, snowO: w?.snow || 0, pudO: w?.wet || 0, wetO: w?.wet ? .2 : 0 };
  if (!c) return q;
  const t = c < .5 ? c * .5 : .25 + (c - .5) * 1.3; // az ég a borult színei felé
  q.sky0 = mixColor(p.sky0, p.ovc0, t); q.sky1 = mixColor(p.sky1, p.ovc0, t); q.sky2 = mixColor(p.sky2, p.ovc1, t); q.sky3 = mixColor(p.sky3, p.ovc1, t);
  for (const k in p) if (/^(mt|hl|g[01ld]$|fa|lf|trunk|bark|path|haze$|rkl?$|sp\d|sn\d|br$|cab|cs\d|wl\d|ic\d)/.test(k) && typeof p[k] === "string") q[k] = grayTone(p[k], c * .42, 1 - c * .3); // fakóbb, sötétebb táj (télen a hó, a fenyők és a faház is)
  const shine = Math.max(0, 1 - c * c * 1.2);
  q.sunO = +(p.sunO * shine).toFixed(3); q.rayO = +(p.rayO * shine * shine).toFixed(3); q.lightO = +(p.lightO * shine).toFixed(3); q.moonO = +(p.moonO * shine).toFixed(3); q.starO = +(p.starO * (1 - c)).toFixed(3); q.glowO = +(p.glowO * (1 - c * .8)).toFixed(3);
  q.cl2O = +Math.min(1, c * 2.2).toFixed(3); q.ovcO = +Math.max(0, (c - .55) / .45).toFixed(3); q.vigO = +(p.vigO + c * .08).toFixed(3); q.capO = +(p.capO * (1 - c * .5)).toFixed(3);
  if ("auO" in p) q.auO = +(p.auO * (1 - c) * (1 - c)).toFixed(3); // téli sarki fény – felhős égen nem látszik
  return q;
};
/** @param {number} el @param {any[]} [K] */
const paletteAt = (el, K = HALLOWEEN_PALETTE) => {
  if (el <= K[0][0]) return K[0][1];
  if (el >= K[K.length - 1][0]) return K[K.length - 1][1];
  const i = K.findIndex((k) => k[0] > el), [e0, p0] = K[i - 1], [e1, p1] = K[i], t = (el - e0) / (e1 - e0);
  const out = {};
  for (const k in p0) out[k] = mixColor(p0[k], p1[k], t);
  return out;
};
const THEME_PALETTES = { osz: AUTUMN_PALETTE, tel: WINTER_PALETTE }; // a sablon data-nu-theme jelölése szerint; ismeretlen / nincs = halloween
const fillSkySvg = (tpl, el, K = HALLOWEEN_PALETTE, w = null) => { const p0 = paletteAt(el, K), p = K === HALLOWEEN_PALETTE ? p0 : applyWeather(p0, w); return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in p ? p[k] : m)); };
// END_NU_SKY

// Próbaütem (ms): ha nem 0, ennyi időnként jön egy figura a 4–6 perces ütem helyett. Az újrarajzolt figurák
// ellenőrzéséhez 30000-re lehet állítani; kész állapotban 0.
const FIGURE_TEST_MS = 0;

// a nap magassága – a sun.sun elevation attribútuma, tartalékként a sensor.sun_solar_elevation (ha egy HA-frissítés az
// attribútumot elhagyná). A bundle-ben ugyanez a ha-compat.js sunInfo-ja; ez a modul önálló, ezért itt külön van.
const sunElevation = (h) => {
  const a = h?.states[E.sun]?.attributes?.elevation;
  if (typeof a === "number") return a;
  const v = parseFloat(h?.states[E.sunElevation]?.state);
  return isFinite(v) ? v : undefined;
};
class HouseSky extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>
      :host { position: absolute; inset: 0; display: block; pointer-events: none; }
      i { position: absolute; inset: 0; background: center / cover no-repeat; opacity: 0; transition: opacity 3s ease; }
      i.on { opacity: 1; }
      @media (prefers-reduced-motion: reduce) { i { transition: none; } }
      .fx { position: absolute; inset: 0; overflow: hidden; z-index: 1; }
      .fx > * { position: absolute; display: block; will-change: transform; }
      .fx svg { display: block; }
      .rp { position: absolute; z-index: 1; opacity: 0; transition: opacity 3s; pointer-events: none; }
      .rp.on { opacity: 1; }
      .rp.hold { display: none; } /* szünet (kamerakép, Több oldal): a gyűrűk animációja sem fut */
      /* pocsolyagyűrű – egy csepp = három egymásba futó gyűrű (span); csak transform / opacity animál (a kompozitor), a szín a --a átlátszósággal */
      .rq { position: absolute; transform: translate(-50%, -50%); }
      .rq span { position: absolute; inset: 0; box-sizing: border-box; border-radius: 50%; border: 2.6px solid rgba(236,243,255,var(--a,.8)); opacity: 0; will-change: transform, opacity; /* a nagyítás a vonalat is méretezi: 2,6 px → a gyűrű látható szakaszában (0,3–0,6) kb. a régi 1,1 px */
        animation: rq1 var(--life) linear var(--dl) infinite; }
      .rq span + span { border-color: rgba(236,243,255,calc(var(--a,.8) * .6)); animation-name: rq2; }
      .rq span + span + span { border-color: rgba(236,243,255,calc(var(--a,.8) * .34)); animation-name: rq3; }
      @keyframes rq1 { 0% { transform: scale(.02); opacity: 1; } 40% { opacity: .49; } 70% { opacity: .18; } 100% { transform: scale(1); opacity: 0; } }
      @keyframes rq2 { 0%, 22% { transform: scale(.02); opacity: 0; } 22.5% { opacity: .7; } 60% { opacity: .26; } 100% { transform: scale(.82); opacity: 0; } }
      @keyframes rq3 { 0%, 46% { transform: scale(.02); opacity: 0; } 46.5% { opacity: .42; } 100% { transform: scale(.57); opacity: 0; } }
    </style><div class="fx"></div>`;
  }

  weatherEntity = "auto"; // "auto": magától (common/model/weather-entity.js – a név a település miatt nem lehet a kódban)
  set src(v) { if (v !== this._src) { this._src = v; this._tpl = undefined; this._mf = null; this._tplP = null; this._k = null; this._draw(); } }
  get src() { return this._src; }
  set hass(h) { this._hass = h; this._draw(); }
  // amíg kamerakép látszik (személyészlelés ablaka, kamera- / naplóablak, teljes képernyő – a haz-nappali állítja), nincs figura: a futó
  // azonnal eltűnik (a GPU a kamerának kell), új nem indul; a következő a szokásos 4–6 perces időzítéssel jön
  set paused(v) {
    v = !!v;
    if (v === !!this._paused) return;
    this._paused = v;
    if (v) { const box = this.shadowRoot.querySelector(".fx"); box.getAnimations({ subtree: true }).forEach((a) => a.cancel()); box.replaceChildren(); }
    this._rpBox?.classList.toggle("hold", v); // a pocsolyagyűrűk szünetben rejtve vannak (az animációjuk sem fut), utána folytatódnak
  }
  get paused() { return !!this._paused; }
  get url() { return this._url; }

  connectedCallback() {
    const sp = new URLSearchParams(location.search);
    this._q = sp.get("egbolt"); // egyszer, nem minden állapotváltozásnál
    this._wxQ = sp.get("idojaras"); // tesztelés: ?idojaras=cloudy → rögzített időjárás (őszi téma)
    this._fxQ = sp.get("figura");
    // háttérben lévő lapon nem rajzol; visszatéréskor pótolja
    /** @type {any} */ (this)._onVisibility ||= () => { if (!document.hidden) this._draw(); };
    document.addEventListener("visibilitychange", /** @type {any} */ (this)._onVisibility);
    this._fxArm(this._fxQ ? 2000 : FIGURE_TEST_MS || 60000 + Math.random() * 60000); // az első figura 1–2 perc után jön
    if (this._q === "demo" && !this._demo) {
      let e = -18, d = 1;
      this._demo = setInterval(() => { e += d; if (e >= 30 || e <= -18) d = -d; this._draw(e); }, 1200);
    }
  }

  disconnectedCallback() {
    clearInterval(this._demo); this._demo = null; clearTimeout(this._fxT); document.removeEventListener("visibilitychange", /** @type {any} */ (this)._onVisibility);
    this._rpRate = 0; clearTimeout(this._rpOffT); this._rpRo?.disconnect(); this._rpRo = null; this._rpBox?.remove(); this._rpBox = null; // pocsolyagyűrűk
  }

  // ---- figurák: véletlen időközönként egy (4–6 perc; demóban 20 mp, sorban mind, vagy ?figura=<név> esetén csak az); rejtett lapon és csökkentett mozgásnál nincs ----
  _fxArm(ms) {
    clearTimeout(this._fxT);
    this._fxT = setTimeout(() => { this._fxPlay(); this._fxArm(this._fxQ ? 20000 : FIGURE_TEST_MS || 240000 + Math.random() * 120000); }, ms); // 4–6 perc
  }

  _fxPlay() {
    if (this._theme in THEME_PALETTES) return; // az őszi és a téli témában nincs figura
    // a figurák külön fájlban vannak (halloween-figures.js), és csak itt, az első figura előtt töltődnek be
    if (!this._figs) { /** @type {any} */ (this)._figsP ||= import("./halloween-figures.js").then((m) => { this._figs = m; this._fxPlay(); }, (e) => console.warn("house-sky: figurák", e)); return; }
    const { FIGURES, FIGURE_SVGS } = this._figs;
    if (this._paused || document.hidden || this._reducedMotion() || !this.isConnected) return;
    const box = this.shadowRoot.querySelector(".fx");
    if (box.childElementCount) return; // egyszerre csak egy
    const W = this.clientWidth, H = this.clientHeight;
    if (!W || !H) return;
    const el = this._q && isFinite(+this._q) ? +this._q : sunElevation(this._hass);
    const dark = typeof el === "number" ? el < 3 : false;
    const names = Object.keys(FIGURES).filter((n) => !FIGURES[n].dark || dark || this._fxQ === "demo");
    let n;
    if (this._fxQ === "demo") n = names[(this._fxI = ((this._fxI ?? -1) + 1) % names.length)];
    else if (this._fxQ && FIGURES[this._fxQ]) n = this._fxQ; // tesztelés: csak a megadott figura
    else { const pool = names.filter((x) => x !== this._fxLast); n = pool[Math.floor(Math.random() * pool.length)] || names[0]; }
    this._fxLast = n;
    const api = { add: (svg, css) => { const d = document.createElement("div"); d.style.cssText = css; if (svg) d.innerHTML = FIGURE_SVGS[svg]; box.appendChild(d); return d; } };
    try {
      const a = FIGURES[n].run(api, W, H);
      const done = () => box.replaceChildren();
      a ? (a.onfinish = a.oncancel = done) : done();
    } catch (e) { console.warn("house-sky: figura", e); box.replaceChildren(); }
  }

  // esőben a pocsolyákon élő gyűrűk (a sablon data-nu-pud jelölése alapján), a ház és a panelek alatt; kamerakép alatt (paused) és rejtett lapon áll. rate: a gyűrűk gyakorisága (zápor: 2,4). A tablet terhelése
  // miatt olcsó megoldás: néhány kis elem, amelyeket csak CSS-animáció mozgat (méret + átlátszóság – a kompozitor végzi, képkockánként nincs rajzolás). Egy elem egy csepp: három egymásba futó gyűrű; a ciklusa
  // végén (animationiteration) új helyre ugrik egy véletlen pocsolyában, így nem ismétlődik ugyanott. A darabszám a gyakoriságból (rate × a pocsolyák mérete × kb. 1,1 mp élettartam), 3–24; a gyűrű a pocsolya
  // ellipszisén belül marad (vágás helyett). Becsapódási pötty nincs.
  _reducedMotion() { return (/** @type {any} */ (this)._rmq ||= matchMedia("(prefers-reduced-motion: reduce)")).matches; }
  _rip(rate, el) {
    this._rpA = el < -4 ? .34 : el < 4 ? .55 : .8; // éjjel halványabb
    let box = this._rpBox;
    if (box && box._a !== this._rpA) { box._a = this._rpA; box.style.setProperty("--a", this._rpA); } // csak változáskor (nem minden hass-frissítéskor)
    if (rate === this._rpRate) return;
    this._rpRate = rate;
    clearTimeout(this._rpOffT);
    if (!rate) { box?.classList.remove("on"); this._rpOffT = setTimeout(() => { if (!this._rpRate) this._rpBox?.replaceChildren(); }, 3100); return; }
    const pud = this._mf?.pud ?? /data-nu-pud="([^"]*)"/.exec(this._tpl || "")?.[1] ?? "";
    if (!this._rpP || this._rpPud !== pud) {
      this._rpPud = pud;
      this._rpP = pud.split("|").filter(Boolean).map((e) => { const [x, y, rx, ry] = e.split(";")[0].split(",").map(Number); return { x, y, rx, ry, w: .5 + rx / 26 }; });
    }
    const P = this._rpP;
    if (!P.length) return;
    if (!box) {
      box = this._rpBox = document.createElement("div");
      box.className = "rp";
      box.addEventListener("animationiteration", (e) => { if (e.animationName === "rq1") this._ripPlace(e.target.parentNode); });
      this.shadowRoot.appendChild(box);
      this._rpRo = new ResizeObserver(() => this._ripFit());
      this._rpRo.observe(this);
    }
    box.style.setProperty("--a", this._rpA);
    box.classList.toggle("hold", !!this._paused);
    this._ripFit();
    const want = Math.min(24, Math.max(3, Math.round(rate * P.reduce((n, p) => n + p.w, 0) * 1.1)));
    while (box.childElementCount > want) box.lastElementChild.remove();
    while (box.childElementCount < want) {
      const d = document.createElement("div"), life = .8 + Math.random() * .6;
      d.className = "rq";
      d.innerHTML = "<span></span><span></span><span></span>";
      d.style.setProperty("--life", `${life.toFixed(2)}s`);
      d.style.setProperty("--dl", `${(-Math.random() * life).toFixed(2)}s`); // szétszórt kezdés
      this._ripPlace(d);
      box.appendChild(d);
    }
    requestAnimationFrame(() => box.classList.add("on"));
  }
  // egy csepp új helye: véletlen pocsolya (a mérete szerinti súllyal), benne véletlen pont úgy, hogy a gyűrű a pocsolya ellipszisén belül maradjon;
  // a hely és a méret a kép 1024 × 1638-as rácsában, a .rp doboz %-ában (a doboz a kép „cover” helye: _ripFit)
  _ripPlace(d) {
    const P = this._rpP;
    if (!d || !P?.length) return;
    let u = Math.random() * P.reduce((n, p) => n + p.w, 0), p = P[0];
    for (const q of P) { if ((u -= q.w) <= 0) { p = q; break; } }
    const R = Math.min(26, 7 + p.rx * .2) * (.75 + Math.random() * .5), mx = Math.max(0, p.rx - R), my = Math.max(0, p.ry - R * .27);
    const a = Math.random() * 6.283, k = Math.sqrt(Math.random());
    const x = p.x + Math.cos(a) * k * mx, y = p.y + Math.sin(a) * k * my, f = (v) => v.toFixed(3);
    Object.assign(d.style, { left: `${f((x / 1024) * 100)}%`, top: `${f((y / 1638) * 100)}%`, width: `${f(((2 * R) / 1024) * 100)}%`, height: `${f(((2 * R * .27) / 1638) * 100)}%` });
  }
  // a gyűrűk doboza = a háttérkép helye (center / cover, mint a háttér)
  _ripFit() {
    const box = this._rpBox, W = this.clientWidth, H = this.clientHeight;
    if (!box || !W || !H) return;
    const s = Math.max(W / 1024, H / 1638);
    Object.assign(box.style, { left: `${((W - 1024 * s) / 2).toFixed(1)}px`, top: `${((H - 1638 * s) / 2).toFixed(1)}px`, width: `${(1024 * s).toFixed(1)}px`, height: `${(1638 * s).toFixed(1)}px` });
  }

  // a sablon közvetlen feldolgozása: ha nincs manifest, vagy a manifestben nincs meg a kért kép
  _tplLoad() {
    const src = this._src;
    return (this._tplP ||= fetch(src, { cache: "no-cache" }).then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
      .then((t) => { if (src === this._src) { this._tpl = t; this._retryMs = 0; this._theme = /data-nu-theme="(\w+)"/.exec(t)?.[1] || "halloween"; this._k = null; this._draw(); } })
      .catch((e) => { console.warn("house-sky: sablon", e); if (src === this._src) this._retryLater(); }));
  }

  // ha a sablon sem töltődött be (pl. HA-újraindítás alatt), az újrapróba egyre ritkábban jön (30 mp → 10 perc), a manifesttől kezdve (így az ég nem marad üres az oldal újratöltéséig)
  _retryLater() {
    clearTimeout(this._retryT);
    this._retryMs = Math.min(600000, (this._retryMs || 15000) * 2);
    this._retryT = setTimeout(() => { this._tpl = undefined; this._mf = null; this._tplP = null; this._k = null; this._draw(); }, this._retryMs);
  }

  _draw(force) {
    if (!this._src) return;
    if (this._tpl === undefined) {
      this._tpl = null; // betöltés folyamatban
      const src = this._src, base = src.replace(/\.svg(\?.*)?$/, "/");
      fetch(base + "manifest.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((m) => { if (src === this._src) { this._mf = { ...m, base }; this._retryMs = 0; this._theme = m.theme; this._k = null; this._draw(); } })
        .catch(() => { if (src === this._src) this._tplLoad(); });
      return;
    }
    if (!this._tpl && !this._mf) return;
    const q = this._q;
    if (typeof force !== "number" && (q === "demo" || document.hidden)) return; // a demó maga lépteti; rejtett lapon nem rajzol
    const el = typeof force === "number" ? force : q && isFinite(+q) ? +q : sunElevation(this._hass);
    if (typeof el !== "number" || !isFinite(el)) return;
    // a szélső kulcspontokon túl a paletta nem változik: éjjel és dél körül nincs újrarajzolás 1°-os lépés: naponta
    // legfeljebb ~68 áttűnés (csak hajnalban és este); a 3 mp-es áttűnés mellett a lépcső nem látszik
    const K = THEME_PALETTES[this._theme] || HALLOWEEN_PALETTE, own = K !== HALLOWEEN_PALETTE;
    const st = own ? 2 : 1; // az őszi és a téli sablon nagyobb: 2°-onként (napszakváltáskor kb. 8 percenként)
    const k = Math.round(Math.min(K[K.length - 1][0], Math.max(K[0][0], el)) / st) * st;
    // őszi / téli téma: az időjárás-állapot váltásakor is új kép készül (ritka; csak a felhőzetet számító állapotok
    // számítanak)
    const wn = own ? this._wxQ || this._hass?.states[resolveWeatherEntity(this._hass, this.weatherEntity)]?.state : null, w = WEATHER_EFFECTS[wn] || null;
    const key = `${k}|${w ? JSON.stringify(w) : ""}`;
    this._rip(w?.wet && !this._reducedMotion() ? (wn === "pouring" ? 2.4 : 1) : 0, k);
    if (key === this._k) return;
    const file = this._mf?.files[key];
    if (!file && !this._tpl) { this._tplLoad(); return; } // a manifestben nincs meg ez a kép: a sablon betöltése után újra idejön
    this._k = key;
    const u = file ? this._mf.base + file : URL.createObjectURL(new Blob([fillSkySvg(this._tpl, k, K, w)], { type: "image/svg+xml" }));
    const r = this.shadowRoot, layer = document.createElement("i");
    layer._u = u;
    layer.style.backgroundImage = `url("${u}")`;
    r.appendChild(layer);
    // az új réteg a dekódolás után tűnik át; utána a régi rétegek törlődnek, az URL-jeik felszabadulnak
    const img = new Image();
    img.decoding = "async";
    const show = () => {
      // közben újabb kép indult – ez már nem kerül elő (a késve dekódolt régi kép így nem jelentkezik: nincs house-sky-change rossz képpel)
      if (this._k !== key) { if (u.startsWith("blob:")) URL.revokeObjectURL(u); layer.remove(); return; }
      requestAnimationFrame(() => layer.classList.add("on"));
      this._url = u;
      this.dispatchEvent(new CustomEvent("house-sky-change", { detail: { url: u, elevation: k } }));
      setTimeout(() => {
        for (const o of r.querySelectorAll("i")) if (o !== layer && o !== r.lastElementChild) { if (o._u.startsWith("blob:")) URL.revokeObjectURL(o._u); o.remove(); }
      }, 3300);
    };
    img.onload = () => { (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(show); };
    // a kész kép nem töltődött be: a sablonból rajzol, a régi kép addig marad
    img.onerror = () => { if (!file) { show(); return; } if (this._mf?.files) delete this._mf.files[key]; layer.remove(); if (this._k === key) this._k = null; this._draw(); };
    img.src = u;
  }
}
if (!customElements.get("house-sky")) customElements.define("house-sky", HouseSky);
