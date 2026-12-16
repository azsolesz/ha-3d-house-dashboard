// common/domain/vacuum.js – a robotporszívó (Poros): vetítés, szobák, állapotszövegek.

// ---- Poros (robotporszívó) a földszinti képen ----
// A robot pozíciója (x, y mm-ben, a: irány °; a xiaomi_cloud_map_extractor takarítás közben 10 mp-enként frissíti) →
// ház-JSON (m) → a földszinti renderkamera (kamerak.json) → képpont (1920 × 1200). A padló sík, ezért egy-egy magasságra ez
// egyetlen homográfia: a kártya CSS matrix3d-vel a robot síkját (és rajta a robotot, a takarított sávot) perspektívában rajzolja.
// VAC_A: robot (x, y, 1) → ház-JSON (X, Z); a 10 szoba befoglaló téglalapjából illesztve (lépték 1,000, elforgatás
// 1,7°, eltérés ~20 cm). VAC_P: a kamera vetítési mátrixa, Blender (X, −Z, magasság, 1) → képpont (homogén).
import { E } from "../model/entities.js";

export const VAC_PROJECTION = [[-104.886661, -18.945206, -35.123959, 958.746925], [1.5e-05, 82.43344, -68.111243, 644.323259], [0, -0.018672, -0.034618, 1]];
export const VAC_TO_HOUSE = [[-2.9227e-05, 0.000999573, -29.342042057], [0.000999573, 2.9227e-05, -30.346531075]];
// a robot síkjának origója (mm, robot-koordináta); a síkon 1 px = 1 cm. VAC_LV: a padló, a robot teste és teteje (m) – mindegyik
// külön perspektívát kap, ettől lesz a korongnak oldalfala
export const VAC_ORIGIN = [24000, 22000];
export const VAC_HEIGHTS = [0, 0.03, 0.06, 0.095];
// szobák: v = alaprajz robot-koordinátában (mm) – a felirat és a takarított szoba kiemelése ebből tudja, hol jár a robot
export const VAC_ROOMS = [
  { n: "Gyerekszoba", v: [[29630, 31507], [26464, 31414], [26315, 36512], [29481, 36604]] },
  { n: "Hálószoba", v: [[33907, 31632], [29630, 31507], [29481, 36604], [33757, 36729]] },
  { n: "WC", v: [[32134, 31580], [33907, 31632], [33938, 30552], [32166, 30500]] },
  { n: "Fürdő", v: [[30881, 30463], [33938, 30552], [33997, 28546], [30940, 28456]] },
  { n: "Mosókonyha", v: [[34058, 26455], [32699, 26415], [32638, 28506], [33997, 28546]] },
  { n: "Lépcsőház", v: [[28918, 28397], [28859, 30404], [30881, 30463], [30940, 28456]] },
  { n: "Nappali", v: [[25163, 26195], [25011, 31371], [28828, 31483], [28979, 26306]] },
  { n: "Étkező", v: [[32286, 26403], [32358, 23931], [29051, 23834], [28918, 28397], [32638, 28506], [32699, 26415]] },
  { n: "Konyha", v: [[29051, 23834], [25235, 23723], [25163, 26195], [28979, 26306]] },
  { n: "Előszoba", v: [[24963, 33034], [26415, 33076], [26464, 31414], [25011, 31371]] },
  { n: "Folyosó", v: [[28828, 31483], [32134, 31580], [32166, 30500], [28859, 30404]] },
];
// beállítás: vacuum: { ... } (false = ki). dock: a dokkoló helye robot-koordinátában (dokkolva itt áll); scale: a robot rajzának
// nagyítása (1 = valódi 35 cm – a falitableten túl kicsi); trail_hold: a takarított sáv ennyi percig látszik a dokkolás után;
// path_color: a térképen a nyomvonal színe (a kivonó beállítása, color_path); angle_offset: a robot irányának javítása (°), ha áll.
export const VAC_DEF = {
  floor: "foldszint", entity: E.vacuum, position: "sensor.house_sensor_17", map: "image.house_image_2",
  battery: E.vacuumBattery, name: "Poros", dock: [25390, 25621], show_docked: false, scale: 1.4, trail: true, trail_hold: 15, path_color: [147, 194, 238],
  angle_offset: 0, color: "white",
  // szobatakarítás: kártyaszoba → a robot szobaazonosítója (a dashboard térképkártyájának predefined_selections-e szerint);
  // a szoba ablakában „Takarítás” szakasz, a gomb a scriptet hívja: script.vacuum_room_script { segments: [id] }
  segments: { eloszoba: 16, gyerekszoba: 17, folyoso: 18, haloszoba: 19, furdo: 20, wc: 21, nappali: 22, konyha: 23, etkezo: 24, mosokonyha: 25 },
  segment_script: E.vacuumRoomScript,
  // a Poros-ablak adatai (mint a dashboard Poros-ablakában)
  fan: "select.house_select_15", mop: "select.house_select_16", water: "select.house_select_17",
  // a felmosó indítógombok a Mód szakasz alján (a Poros-ablak Mód része alatt)
  mop_buttons: [["button.house_button_16", "Csak felmosás", "mdi:water-outline"], ["button.house_button_17", "Porszívózás + felmosás", "mdi:robot-vacuum-variant"]],
  wear: [[E.vacuumFilterLife, "Szűrő", "mdi:air-filter"], ["sensor.house_sensor_15", "Főkefe", "mdi:brush"],
    ["sensor.house_sensor_16", "Oldalkefe", "mdi:broom"]],
  done_toast: true, // dokkoláskor „Poros végzett” buborék (a takarított szobákkal, területtel, idővel)
};
// a módok közös feliratai és a hibakódok magyarul: common/vacuum-text.js (a kártyák és a szobapanel is onnan veszi)
export { VAC_OPT, VAC_FAULT, vacuumFaultText } from "../vacuum-text.js";
// a robot síkja (cm, VAC_O-tól) → képpont (1920 × 1200) a megadott magasságon: 3×3 mátrix
export const vacHomography = (h) => {
  const [a, b] = VAC_TO_HOUSE, o = VAC_ORIGIN;
  const M = [[10 * a[0], 10 * a[1], a[0] * o[0] + a[1] * o[1] + a[2]], [-10 * b[0], -10 * b[1], -(b[0] * o[0] + b[1] * o[1] + b[2])],
    [0, 0, h], [0, 0, 1]];
  return VAC_PROJECTION.map((r) => [0, 1, 2].map((j) => r.reduce((s, p, k) => s + p * M[k][j], 0)));
};
export const applyHomography = (G, u, v) => {
  const w = G[2][0] * u + G[2][1] * v + G[2][2];
  return [(G[0][0] * u + G[0][1] * v + G[0][2]) / w, (G[1][0] * u + G[1][1] * v + G[1][2]) / w];
};
export const inPoly = ([x, y], P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++)
    if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  return c;
};
// a pont szobája (robot-koordináta); ha egyikben sincs (a fal mellett, az illesztés ~20 cm-es hibája miatt), a legközelebbi 60 cm-en belül
export const vacRoom = (p) => {
  const inside = VAC_ROOMS.find((r) => inPoly(p, r.v));
  if (inside) return inside;
  let best = null, bd = 600;
  for (const r of VAC_ROOMS)
    r.v.forEach((a, i) => {
      const b = r.v[(i + 1) % r.v.length], dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
      if (d < bd) { bd = d; best = r; }
    });
  return best;
};
// a térkép képpontja → robot-koordináta: 3 kalibrációs pontból (a kivonó calibration_points attribútuma) affin leképezés
export const vacCal = (cp) => {
  if (!Array.isArray(cp) || cp.length < 3) return null;
  const [p, q, r] = cp.map((c) => [c.map.x, c.map.y, c.vacuum.x, c.vacuum.y]);
  const det = p[0] * (q[1] - r[1]) - p[1] * (q[0] - r[0]) + (q[0] * r[1] - r[0] * q[1]);
  if (!det) return null;
  const solve = (k) => [
    (p[k] * (q[1] - r[1]) - p[1] * (q[k] - r[k]) + (q[k] * r[1] - r[k] * q[1])) / det,
    (p[0] * (q[k] - r[k]) - p[k] * (q[0] - r[0]) + (q[0] * r[k] - r[0] * q[k])) / det,
    (p[0] * (q[1] * r[k] - r[1] * q[k]) - p[1] * (q[0] * r[k] - r[0] * q[k]) + p[k] * (q[0] * r[1] - r[0] * q[1])) / det,
  ];
  return [solve(2), solve(3)]; // vx = m[0]·(mx, my, 1), vy = m[1]·(mx, my, 1)
};
export const VAC_TXT = { run: "Takarít", ret: "Hazatér", pause: "Szünetel", idle: "Áll", err: "Hiba", dock: "Töltőn" };
export const vacMode = (st) => !st || ["unavailable", "unknown"].includes(st) ? null : st === "cleaning" ? "run" : st === "returning" ? "ret"
  : st === "error" ? "err" : st === "docked" ? "dock" : st === "paused" ? "pause" : "idle";
// állapotszínek (mint a dashboard Poros gombja: takarít = zöld, hazatér = narancs, egyébként világoskék)
export const VAC_COL = { run: "140,197,154", ret: "232,161,90", pause: "240,198,116", idle: "240,198,116", err: "239,107,94", dock: "126,196,230" };
