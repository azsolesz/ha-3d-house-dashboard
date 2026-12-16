// Poros (Roborock S7 – roborock.vacuum.a15, xiaomi_miot) szövegei egy helyen: a módok feliratai és a hibakódok magyarul.
// Kicsi, függőség nélküli modul: a main-dashboard (data.js újraexportálja), a saját kártyák (house-device-card) és a szobapanel is ezt használja
// (a szobapanel csomagjába így nem kerül bele a data.js).

// a Poros választóinak (select.house_select_15 / mop_mode / water_level, ill. a vacuum fan_speed-je) közös feliratai: a 3D-s Poros-ablakban, az
// Eszközök oldalon és a szobapanelekben ugyanaz („Csendes / Normál / Erős / Max”, „Normál / Alapos”, „Nincs / Kevés / Közepes / Sok” –
// a dashboard-beállítás feliratai). Ha a beállítás saját feliratot ad (speeds / labels), az felülírja.
export const VAC_OPT = { Silent: "Csendes", Basic: "Normál", Strong: "Erős", "Full Speed": "Max", "Mop Only": "Mop", Custom: "Egyéni",
  Standard: "Normál", Deep: "Alapos", Off: "Nincs", Level1: "Kevés", Level2: "Közepes", Level3: "Sok" };

// a hibakód (vacuum.fault = a Roborock error_code-ja) magyarul. A kódok a Home Assistant roborock integrációjáéi (python-roborock
// RoborockErrorCode); a robot saját szövege (vacuum.status_desc) angol, hibánál általában csak „Error” – az csak tartalék.
/** @type {Record<number, string>} */
export const VAC_FAULT = {
  1: "beakadt a lézertorony (LDS)", 2: "beragadt az ütköző", 3: "a kerék nem ér le", 4: "piszkos a leesésgátló érzékelő",
  5: "beakadt a főkefe", 6: "beakadt az oldalkefe", 7: "beakadt a kerék", 8: "elakadt, nem tud kijutni", 9: "hiányzik a portartály",
  10: "nedves vagy eltömődött a szűrő", 11: "erős mágneses mezőt érzékel", 12: "lemerült az akku", 13: "töltési hiba", 14: "akkuhiba",
  15: "piszkos a falérzékelő", 16: "megbillent, tedd sík felületre", 17: "oldalkefe-hiba", 18: "ventilátorhiba",
  19: "a töltő nem kap áramot", 20: "piszkos az optikai érzékelő", 21: "beragadt a lézertorony ütközője", 22: "nem találja a töltőt",
  23: "nem talált vissza a töltőre", 24: "tiltott zónába ért", 25: "kamerahiba", 26: "falérzékelő-hiba",
  27: "beragadt a felmosóemelő", 28: "szőnyegen áll", 29: "eltömődött a szűrő", 30: "láthatatlan falba ütközött",
  31: "nem tud átmenni a szőnyegen", 32: "belső hiba", 34: "tisztítsd az ürítőállomást", 35: "ürítőállomás: feszültséghiba",
  36: "beakadhatott a mosóhenger", 37: "a mosóhenger nem engedett le", 38: "nézd meg a tisztavíztartályt", 39: "nézd meg a szennyvíztartályt",
  40: "tedd vissza a vízszűrőt", 41: "üres a tisztavíztartály", 42: "nézd meg a vízszűrőt", 43: "pozicionálógomb-hiba",
  44: "tisztítsd az állomás vízszűrőjét", 45: "beakadhatott a mosóhenger", 48: "vízellátási hiba", 49: "vízleeresztési hiba",
  51: "túlmelegedés elleni védelem", 52: "tisztítókorong-hiba", 53: "megtelt a tisztítókorong", 54: "leesett a víztartály",
  55: "nézd meg a tisztítókorongot", 56: "hanghiba", 254: "megtelt a portartály", 255: "belső hiba",
};
// a robot / az integrációk angol szövegei (HA roborock, python-miio) → kód: ha a kód nem jön, de a szöveg ismert
/** @type {Record<string, number>} */
const VAC_FAULT_EN = {
  "lidar blocked": 1, "laser distance sensor error": 1, "bumper stuck": 2, "collision sensor error": 2, "wheels suspended": 3,
  "wheels on top of void, move robot": 3, "cliff sensor error": 4, "clean hovering sensors, move robot": 4, "main brush jammed": 5,
  "clean main brush": 5, "side brush jammed": 6, "clean side brush": 6, "wheels jammed": 7, "wheel stuck": 7, "wheels stuck": 7,
  "main wheel stuck": 7, "robot trapped": 8, "device stuck, clean area": 8, "no dustbin": 9, "dust collector missing": 9,
  "filter is wet or blocked": 10, "clean filter": 10, "strong magnetic field detected": 11, "stuck in magnetic barrier": 11,
  "low battery": 12, "charging error": 13, "charging fault": 13, "battery error": 14, "battery fault": 14, "wall sensor dirty": 15,
  "wall sensors dirty, wipe them": 15, "robot tilted": 16, "place me on flat surface": 16, "side brush error": 17,
  "side brushes problem, reboot me": 17, "fan error": 18, "suction fan problem": 18, "dock not connected to power": 19,
  "unpowered charging station": 19, "optical flow sensor dirty": 20, "vertical bumper pressed": 21, "laser distance sensor blocked": 21,
  "dock locator error": 22, "clean the dock charging contacts": 22, "return to dock fail": 23, "docking station not reachable": 23,
  "no-go zone detected": 24, "no-go zone or invisible wall detected": 24, "camera error": 25, "wall sensor error": 26,
  "wall sensor is dirty": 26, "vibrarise jammed": 27, "vibrarise system is jammed": 27, "robot on carpet": 28, "roborock is on carpet": 28,
  "filter blocked": 29, "invisible wall detected": 30, "cannot cross carpet": 31, "internal error": 32, "bin full": 254,
};
// általános állapotszavak: a „Hiba” mellé nem mondanak semmit (a robot hibánál „Error”-t ír)
const GENERIC = /^(error|fault|hiba|unknown|none|no error|no faults?|ismeretlen hiba)$/i;

// a hiba oka magyarul a vacuum attribútumaiból: a hibakód fordítása; ha nincs, az ismert angol szövegé; végül a nyers szöveg (ha mond valamit).
// Ismeretlen kódnál „ismeretlen ok (kód: N)”. Semmi használható: "" (a hívó csak „Hiba”-t ír). cap: nagy kezdőbetűvel (mondat elején)
/** @param {Record<string, unknown> | null | undefined} attrs @param {boolean} [cap] */
export function vacuumFaultText(attrs, cap = false) {
  const a = attrs || {};
  const code = Math.round(Number(a["vacuum.fault"] ?? a.error_code ?? 0)) || 0;
  const raw = String(a["vacuum.status_desc"] || a.status || "").trim(), k = raw.toLowerCase().replace(/[?.!]+$/, "");
  const t = VAC_FAULT[code] || VAC_FAULT[VAC_FAULT_EN[k]] || (raw && !GENERIC.test(k) ? raw : code ? `ismeretlen ok (kód: ${code})` : "");
  return cap && t ? t[0].toUpperCase() + t.slice(1) : t;
}
