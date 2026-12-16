#!/usr/bin/env node
// =====================================================================================================================
// body-ranges-check.mjs – a src/common/body-ranges.js összevetése a mérleg-integráció (custom_components/bodymiscale) kódjával. A
// személy-ablak testösszetétel-minősítése egészségügyi jellegű adat, ezért mindig egyeznie kell az integrációval. Az integráció
// Python-forrását csonkolt HA-modulokkal tölti be (Home Assistant nem kell hozzá), és kor, nem, magasság és testsúly szerinti rácson
// összeveti: zsír- és izomtáblázat, elvárt csonttömeg, normál alapanyagcsere, BMI-címke, ideális testsúly, és hogy a testpontszám
// levonásai pontosan ott kezdődnek-e, ahol a modul határai (víz, csont, zsigeri zsír, alapanyagcsere, fehérje). Használat: node
// body-ranges-check.mjs [az integráció mappája] (alapértelmezés: /config/custom_components/bodymiscale). Eltérésnél a kilépési kód 1.
// Az integráció frissítése után érdemes lefuttatni.
// =====================================================================================================================
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

const R = await import(path.join(here, "../src/common/body-ranges.js"));

// A Python oldal: a scale.py, util.py és body_score.py betöltése csonkokkal; a rács referenciaértékei JSON-ként jönnek
// vissza.
const py = String.raw`
import sys, json, types, importlib.util, enum
INT = sys.argv[1]
ha = types.ModuleType("homeassistant"); sys.modules["homeassistant"] = ha
for name in ["homeassistant.helpers", "homeassistant.helpers.typing", "homeassistant.const", "homeassistant.core"]:
    sys.modules[name] = types.ModuleType(name)
sys.modules["homeassistant.helpers.typing"].StateType = object
pkg = types.ModuleType("bms"); pkg.__path__ = [INT]; sys.modules["bms"] = pkg
models = types.ModuleType("bms.models")
class Gender(str, enum.Enum):
    MALE = "male"; FEMALE = "female"
class Metric(str, enum.Enum):
    BMI = "bmi"; AGE = "age"; FAT_PERCENTAGE = "fat"; WEIGHT = "weight"; MUSCLE_MASS = "muscle"; SKELETAL_MUSCLE_MASS = "smm"
    WATER_PERCENTAGE = "water"; BONE_MASS = "bone"; VISCERAL_FAT = "visceral"; BMR = "bmr"; PROTEIN_PERCENTAGE = "protein"; LBM = "lbm"
models.Gender = Gender; models.Metric = Metric; sys.modules["bms.models"] = models
const = types.ModuleType("bms.const")
for k, v in dict(CONF_GENDER="gender", CONF_HEIGHT="height", CONF_IMPEDANCE_MODE="impedance_mode", CONF_SCALE="scale", IMPEDANCE_MODE_DUAL="dual_frequency").items(): setattr(const, k, v)
sys.modules["bms.const"] = const
def load(mod, rel):
    spec = importlib.util.spec_from_file_location(mod, f"{INT}/{rel}"); m = importlib.util.module_from_spec(spec); sys.modules[mod] = m; spec.loader.exec_module(m); return m
util = load("bms.util", "util.py")
mpkg = types.ModuleType("bms.metrics"); mpkg.__path__ = [INT + "/metrics"]; sys.modules["bms.metrics"] = mpkg
scale = load("bms.metrics.scale", "metrics/scale.py")
bs = load("bms.metrics.body_score", "metrics/body_score.py")
out = {"fat": {}, "muscle": {}, "bone": {}, "bmr": {}, "bmi": {}, "ideal": {}, "deduct": []}
for sex in ["male", "female"]:
    G = Gender(sex)
    for age in range(0, 106):
        out["fat"][f"{sex}|{age}"] = scale.Scale(170, G).get_fat_percentage(age)
    for h in range(120, 221):
        out["muscle"][f"{sex}|{h}"] = scale.Scale(h, G).muscle_mass
        out["ideal"][f"{sex}|{h}"] = util.get_ideal_weight({"height": h, "gender": G})
    for w in [x / 2 for x in range(60, 400)]:
        cfg = {"gender": G, "height": 170, "scale": scale.Scale(170, G)}
        # elvárt csonttömeg = az a legkisebb érték, ahol a levonás 0
        out["bone"][f"{sex}|{w}"] = next(b / 100 for b in range(50, 400) if bs._calculate_bone_deduct_score(cfg, {Metric.WEIGHT: w, Metric.BONE_MASS: b / 100}) == 0)
        for age in [18, 25, 29, 30, 35, 49, 50, 65, 99]:
            # normál alapanyagcsere = ahol a levonás 0-ra vált (kcal-pontossággal)
            f = lambda k: bs._calculate_basal_metabolism_deduct_score(cfg, {Metric.AGE: age, Metric.WEIGHT: w, Metric.BMR: k}) == 0
            lo, hi = 0, 10000  # a levonás monoton: felezéssel a legkisebb egész kcal, ahol 0
            while lo < hi:
                mid = (lo + hi) // 2
                if f(mid): hi = mid
                else: lo = mid + 1
            out["bmr"][f"{sex}|{w}|{age}"] = lo
    for wat in [x / 10 for x in range(300, 700)]:
        cfg = {"gender": G}
        out["deduct"].append(["water", sex, wat, bs._calculate_water_deduct_score(cfg, wat) == 0])
for b in [x / 10 for x in range(100, 500)]:
    out["bmi"][str(b)] = util.get_bmi_label(b)
for v in [x / 10 for x in range(0, 300)]:
    out["deduct"].append(["visceral", "", v, bs._calculate_body_visceral_deduct_score(v) == 0])
for p in [x / 10 for x in range(50, 300)]:
    out["deduct"].append(["protein", "", p, bs._calculate_protein_deduct_score(p) == 0])
print(json.dumps(out))
`;
export function compareRanges(INT) {
  const output = execFileSync("python3", ["-IB", "-c", py, INT], {
    encoding: "utf8", maxBuffer: 64 << 20, timeout: 110000,
  });
  if (!output.trim()) throw new Error("A mérleg referenciafolyamata nem adott eredményt");
  const ref = JSON.parse(output);
  let bad = 0, n = 0;
  const eq = (a, b) => Math.abs(a - b) < 1e-9;
  const check = (ok, what) => { n++; if (!ok) { bad++; if (bad <= 30) console.log("ELTÉRÉS", what); } };
  for (const [k, v] of Object.entries(ref.fat)) { const [s, a] = k.split("|"); const j = R.fatScale(+a, s); check(v.every((x, i) => eq(x, j[i])), `zsírtáblázat ${k}: py ${v} js ${j}`); }
  for (const [k, v] of Object.entries(ref.muscle)) { const [s, h] = k.split("|"); const j = R.muscleScale(+h, s); check(v.every((x, i) => eq(x, j[i])), `izomtáblázat ${k}: py ${v} js ${j}`); }
  for (const [k, v] of Object.entries(ref.bone)) { const [s, w] = k.split("|"); const j = R.expectedBone(+w, s); check(eq(v, j), `csont ${k}: py ${v} js ${j}`); }
  for (const [k, v] of Object.entries(ref.bmr)) { const [s, w, a] = k.split("|"); const j = Math.ceil(R.normalBmr(+w, +a, s)); /* a lebegőpontos szorzat pontosan úgy, ahogy a Python is kapja */ check(v === j, `alapanyagcsere ${k}: py ${v} js ${j}`); }
  const BMI = { underweight: "Sovány", normal_or_healthy_weight: "Normál", slight_overweight: "Enyhe túlsúly", overweight: "Túlsúly", moderate_obesity: "Elhízás", severe_obesity: "Súlyos elhízás", massive_obesity: "Kóros elhízás" };
  for (const [b, v] of Object.entries(ref.bmi)) check(BMI[v] === R.bmiLabel(+b).label, `BMI ${b}: py ${v} js ${R.bmiLabel(+b).label}`);
  // a modul „normál” minősítése pontosan ott kezdődjön, ahol az integráció levonása 0
  for (const [kind, sex, v, noDeduct] of ref.deduct) {
    const c = R.classify({ gender: sex || "female", age: 30, height: 170 }, { [kind === "visceral" ? "visceral_fat" : kind]: v, weight: 70 }, { calculation_mode: "xiaomi" });
    const key = kind === "visceral" ? "visceral_fat" : kind, st = c[key]?.status?.cls;
    check((st === "nm") === noDeduct, `${kind} ${sex} ${v}: integráció levonás nélkül=${noDeduct}, modul=${st}`);
  }
  if (!n) throw new Error("Üres összehasonlítás");
  return { n, bad };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { n, bad } = compareRanges(process.argv[2] || "/config/custom_components/bodymiscale");
  console.log(`${n} összevetés, ${bad} eltérés`);
  process.exitCode = bad ? 1 : 0;
}
