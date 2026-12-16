// =====================================================================================================================
// body-ranges.js – a testösszetétel értékeinek tartományai és minősítése (a személy-ablakhoz).
//
// FORRÁS: a mérleg-integráció (custom_components/bodymiscale, 2026.11.2) saját határértékei – ugyanazok, amelyekből a testpontszámot
// (body_score) és a testalkatot (body_type) számolja. Nem kitalált értékek: minden szám mellett ott a forrásfüggvény neve.
//   metrics/scale.py        Scale._FAT_SCALES, Scale._MUSCLE_SCALES (kor / nem / magasság szerint)
//   metrics/body_score.py   _calculate_*_deduct_score (víz, csont, zsigeri zsír, alapanyagcsere, fehérje, BMI)
//   util.py                 get_bmi_label (WHO), get_ideal_weight
//   metrics/impedance.py    get_body_type, get_fat_mass_to_ideal_weight
// Integráció-frissítés után a tools/body-ranges-check.mjs újrafuttatandó: az integráció kódjával veti össze ezt a modult.
//
// Fontos korlátok (a felhasználónak is látszanak a felületen):
//   - a fehérjére az integráció küszöbe (16–17 %) a „xiaomi” számítási módhoz készült; „science” módban a fehérje a zsírmentes
//     tömeg 19,5 %-a (impedance.py get_protein_percentage), így a küszöb szinte mindenkit „alacsony”-nak mutatna – ott nincs minősítés;
//   - a víznek és a csonttömegnek az integráció csak alsó határt ad (felette nincs „túl sok”);
//   - a metabolikus kor minősítése egyszerű összevetés az életkorral (nem az integráció küszöbe);
//   - ez fogyasztói mérleg becslése, nem orvosi mérés.
// =====================================================================================================================

// Scale._FAT_SCALES: (kor-tól, kor-ig, nő, férfi) → [nagyon alacsony, alacsony, normál, magas] határ
const FAT_SCALES = [
  [0, 12, [12, 21, 30, 34], [7, 16, 25, 30]],
  [12, 14, [15, 24, 33, 37], [7, 16, 25, 30]],
  [14, 16, [18, 27, 36, 40], [7, 16, 25, 30]],
  [16, 18, [20, 28, 37, 41], [7, 16, 25, 30]],
  [18, 40, [21, 28, 35, 40], [11, 17, 22, 27]],
  [40, 60, [22, 29, 36, 41], [12, 18, 23, 28]],
  [60, 101, [23, 30, 37, 42], [14, 20, 25, 30]],
];
// Scale._MUSCLE_SCALES: (min. magasság férfi / nő, nő [alacsony, normál], férfi [alacsony, normál])
const MUSCLE_SCALES = [
  [{ male: 170, female: 160 }, [36.5, 42.6], [49.4, 59.5]],
  [{ male: 160, female: 150 }, [32.9, 37.6], [44.0, 52.5]],
  [{ male: 0, female: 0 }, [29.1, 34.8], [38.5, 46.6]],
];
// body_score.py _calculate_bone_deduct_score: (min. testsúly, elvárt csonttömeg)
const BONE = { male: [[75, 2.0], [60, 1.9], [0, 1.6]], female: [[60, 1.8], [45, 1.5], [0, 1.3]] };
// body_score.py _calculate_basal_metabolism_deduct_score: kor alatt → testsúly × együttható
const BMR_COEF = { male: [[30, 21.6], [50, 20.07], [100, 19.35]], female: [[30, 21.24], [50, 19.53], [100, 18.63]] };
// util.py get_bmi_label (WHO) – a határok és a magyar címkék
const BMI_LABELS = [[18.5, "Sovány", "lo"], [25, "Normál", "nm"], [27, "Enyhe túlsúly", "hi"], [30, "Túlsúly", "hi"], [35, "Elhízás", "vh"], [40, "Súlyos elhízás", "vh"], [Infinity, "Kóros elhízás", "vh"]];
const BODY_TYPES = { obese: "elhízott", overweight: "túlsúlyos", thick_set: "zömök", lack_exercise: "kevés mozgás", balanced: "kiegyensúlyozott",
  balanced_muscular: "kiegyensúlyozott, izmos", skinny: "vékony", balanced_skinny: "kiegyensúlyozott, vékony", skinny_muscular: "vékony, izmos" };

const num = (v) => { const n = typeof v === "number" ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };
const g = (gender) => (String(gender).toLowerCase() === "female" ? "female" : "male");
const hu = (v, d = 1) => v.toLocaleString("hu-HU", { minimumFractionDigits: d, maximumFractionDigits: d });

export function fatScale(age, gender) {
  for (const [a0, a1, f, m] of FAT_SCALES) if (age >= a0 && age < a1) return g(gender) === "female" ? f : m;
  const last = FAT_SCALES.at(-1);
  return g(gender) === "female" ? last[2] : last[3];
}
export function muscleScale(height, gender) {
  const k = g(gender);
  for (const [mins, f, m] of MUSCLE_SCALES) if (height >= mins[k]) return k === "female" ? f : m;
  const last = MUSCLE_SCALES.at(-1);
  return k === "female" ? last[1] : last[2];
}
export function expectedBone(weight, gender) {
  for (const [w, b] of BONE[g(gender)]) if (weight >= w) return b;
  return BONE[g(gender)].at(-1)[1];
}
export function normalBmr(weight, age, gender) {
  for (const [a, c] of BMR_COEF[g(gender)]) if (age < a) return weight * c;
  return 20.0; // az integráció is ezt hagyja 100 év felett
}
export const waterNormal = (gender) => (g(gender) === "male" ? 55 : 45);
export function bmiLabel(bmi) { for (const [lim, label, cls] of BMI_LABELS) if (bmi < lim) return { label, cls }; return { label: "–", cls: "" }; }
export const bodyTypeLabel = (t) => BODY_TYPES[t] || null;

// sáv: zónák [-tól, -ig, osztály] egy látható tartományon (min…max); a jelölő helye %-ban
const band = (min, max, zones, value) => ({
  min, max, zones: zones.map(([a, b, cls]) => ({ from: Math.max(min, a), to: Math.min(max, b), cls })).filter((z) => z.to > z.from),
  pos: value == null ? null : Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)),
});

// A minősítés: profile = { gender, age, height }, m = a bodymiscale entitás attribútumai + a sensor-értékek (body_fat, muscle_mass …),
// mode = { calculation_mode, impedance_mode } (a config-bejegyzésből; a személy-ablak beállításában adható meg). Visszaad: kulcsonként
// { value, unit, status: { label, cls } | null, range: szöveg, band | null, note? }
export function classify(profile, m, mode = {}) {
  const sex = g(profile.gender), age = num(profile.age), height = num(profile.height), w = num(m.weight);
  const out = {};
  const put = (k, o) => { out[k] = o; };

  const fat = num(m.body_fat);
  if (fat != null && age != null) {
    const s = fatScale(age, sex), st = fat < s[0] ? ["Alacsony", "lo"] : fat < s[2] ? ["Normál", "nm"] : fat < s[3] ? ["Magas", "hi"] : ["Nagyon magas", "vh"];
    put("body_fat", { value: fat, unit: "%", status: { label: st[0], cls: st[1] }, range: `normál ${hu(s[0], 0)}–${hu(s[2], 0)} %`,
      band: band(Math.max(0, s[0] - 10), s[3] + 10, [[-Infinity, s[0], "lo"], [s[0], s[2], "nm"], [s[2], s[3], "hi"], [s[3], Infinity, "vh"]], fat) });
  }
  const mus = num(m.muscle_mass);
  if (mus != null && height != null && mode.impedance_mode !== "dual_frequency") {
    const s = muscleScale(height, sex), st = mus < s[0] ? ["Alacsony", "lo"] : mus <= s[1] ? ["Normál", "nm"] : ["Kiváló", "ex"];
    put("muscle_mass", { value: mus, unit: "kg", status: { label: st[0], cls: st[1] }, range: `normál ${hu(s[0])}–${hu(s[1])} kg`,
      band: band(s[0] - 10, s[1] + 10, [[-Infinity, s[0], "lo"], [s[0], s[1], "nm"], [s[1], Infinity, "ex"]], mus) });
  } else if (mus != null) put("muscle_mass", { value: mus, unit: "kg", status: null, range: "", band: null });
  const wat = num(m.water);
  if (wat != null) {
    const n = waterNormal(sex), ok = wat >= n;
    put("water", { value: wat, unit: "%", status: { label: ok ? "Normál" : "Alacsony", cls: ok ? "nm" : "lo" }, range: `normál ${n} % felett`,
      band: band(n - 15, n + 20, [[-Infinity, n, "lo"], [n, Infinity, "nm"]], wat) });
  }
  const pro = num(m.protein);
  if (pro != null) {
    const science = mode.calculation_mode === "science" || mode.impedance_mode === "dual_frequency";
    // „Tudományos” módban (a fehérje a zsírmentes tömeg 19,5 %-a, az integráció 16–17 %-os küszöbe nem érvényes) a csempén
    // csak az érték áll – a „nincs tartomány” felirat, az üres sáv és a magyarázó megjegyzés kimaradt (bare)
    if (science) put("protein", { value: pro, unit: "%", status: null, range: "", band: null, bare: true });
    else {
      const st = pro <= 16 ? ["Alacsony", "lo"] : pro <= 17 ? ["Kissé alacsony", "hi"] : ["Normál", "nm"]; // az integráció szerint a 16 és a 17 is még levonással jár
      put("protein", { value: pro, unit: "%", status: { label: st[0], cls: st[1] }, range: "normál 17 % felett",
        band: band(8, 25, [[-Infinity, 16, "lo"], [16, 17, "hi"], [17, Infinity, "nm"]], pro) });
    }
  }
  const vis = num(m.visceral_fat);
  if (vis != null) {
    const st = vis < 10 ? ["Normál", "nm"] : vis < 15 ? ["Magas", "hi"] : ["Nagyon magas", "vh"];
    put("visceral_fat", { value: vis, unit: "", status: { label: st[0], cls: st[1] }, range: "normál 10 alatt",
      band: band(0, 20, [[-Infinity, 10, "nm"], [10, 15, "hi"], [15, Infinity, "vh"]], vis) });
  }
  const bmi = num(m.bmi);
  if (bmi != null) {
    const l = bmiLabel(bmi);
    put("bmi", { value: bmi, unit: "", status: l, range: "normál 18,5–25",
      band: band(15, 40, [[-Infinity, 18.5, "lo"], [18.5, 25, "nm"], [25, 30, "hi"], [30, Infinity, "vh"]], bmi) });
  }
  const bone = num(m.bone_mass);
  if (bone != null && w != null) {
    const e = expectedBone(w, sex), ok = bone >= e;
    put("bone_mass", { value: bone, unit: "kg", status: { label: ok ? "Normál" : "Alacsony", cls: ok ? "nm" : "lo" }, range: `normál ${hu(e)} kg felett`,
      band: band(Math.max(0, e - 1), e + 1.5, [[-Infinity, e, "lo"], [e, Infinity, "nm"]], bone) });
  }
  const bmr = num(m.basal_metabolism);
  if (bmr != null && w != null && age != null) {
    const n = normalBmr(w, age, sex), ok = bmr >= n;
    put("basal_metabolism", { value: bmr, unit: "kcal", status: { label: ok ? "Normál" : "Alacsony", cls: ok ? "nm" : "lo" },
      range: `normál ${Math.round(n).toLocaleString("hu-HU")} kcal felett`, band: band(n - 600, n + 600, [[-Infinity, n, "lo"], [n, Infinity, "nm"]], bmr) });
  }
  const mage = num(m.metabolic_age);
  if (mage != null && age != null) {
    const ok = mage <= age;
    put("metabolic_age", { value: mage, unit: "év", status: { label: ok ? "Jó" : "Idősebb a koránál", cls: ok ? "nm" : "hi" }, range: `életkor: ${age} év`,
      band: band(Math.max(12, age - 15), age + 25, [[-Infinity, age, "nm"], [age, Infinity, "hi"]], mage) });
  }
  const score = num(m.body_score);
  if (score != null) put("body_score", { value: score, unit: "/ 100", status: null, range: "az integráció pontszáma", band: { min: 0, max: 100, zones: [], pos: score, plain: true } });
  const lbm = num(m.lean_body_mass);
  if (lbm != null) put("lean_body_mass", { value: lbm, unit: "kg", status: null, range: "zsír nélküli tömeg", band: null });
  const ideal = num(m.ideal);
  if (ideal != null && w != null) put("ideal", { value: w - ideal, unit: "kg", status: null, range: `képlet szerinti ideális: ${hu(ideal)} kg`, band: null });
  // a testzsír-tartomány felső határához képest – a bodymiscale (get_fat_mass_to_ideal_weight) két külön attribútumban adja: fat_mass_to_lose (pozitív
  // szám: ennyit kellene leadni) vagy fat_mass_to_gain (ennyivel van a felső határ alatt). Az integráció abszolút értéket ad (nem negatívat), ezért a
  // leadandó és a tartalék mennyiség külön szöveget kap
  const lose = num(m.fat_mass_to_lose), gain = num(m.fat_mass_to_gain);
  if (lose > 0) out.fat_mass_text = `A normál testzsír-tartományhoz ${hu(lose)} kg zsírt kellene leadni`;
  else if (gain != null) out.fat_mass_text = `A testzsír ${hu(gain)} kg-mal a normál tartomány felső határa alatt`;
  if (m.body_type) out.body_type_text = bodyTypeLabel(m.body_type);
  return out;
}
