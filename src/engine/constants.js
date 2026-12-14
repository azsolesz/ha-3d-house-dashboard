// A 3D-motor állandói: szintek, magasságok, vágások, a ház befoglaló doboza, képpont-keretek, a segédtextúra rácsa.
import * as THREE from "three";

export const BASE_LAYERS = new Set(["day", "night", "night_teto", "night_belso", "day_zart", "day_nezet_foldszint", "day_nezet_emelet", "night_nezet_foldszint", "night_nezet_emelet"]);
export const FLOOR_LEVEL = { Szuterin: 0, "Földszint": 1, Emelet: 2, "Tető": 3 };
export const VIEW_LEVEL = { szuterin: 0, foldszint: 1, emelet: 2, kulso: 3 };
export const FLOOR_HEIGHT = { szuterin: -2.15, foldszint: 0, emelet: 3.2, kulso: 0 };
export const ORBIT_PIVOT_XZ = [0, 0], ORBIT_PIVOT_Y = { szuterin: -2.15, foldszint: 0, emelet: 3.2 };
// a Kívül nézet: a ház doboza a körpálya minden szögéből (1920-as képpont, a kulso-forgas/index.json „box”-a) – a keret ehhez igazít
export const OUTSIDE_FIT_BOX = [123, 1796, 16, 1184];
export const orbitGroup = (floor) => (floor === "kulso" ? "out" : "in");
// a döntés határa nézetenként (a kamera magassági szöge a ház közepéhez, fokban): kívülről a földközelig, a szinteknél felülről. A
// szinteknél csak körbe és felülről lehet nézni (az aljára ne lehessen benézni): legalább 30°
export const ELEVATION_LIMITS = { kulso: [2, 75], default: [30, 89] };
// a ház befoglaló doboza a szintnézetekhez (ház-JSON, m): x, z az alaprajz a kültéri lépcsőkkel, y a látszó magasság
export const HOUSE_BOUNDS = { x: [-10, 10], z: [-10, 10], y: { foldszint: [-1, 3], emelet: [-1, 6] } };
export const SUN_LAYER_SLOTS = 5, ASPECT = 1200 / 1920;
// ---- a 2D-s nézethez mért beállítások ----
// A lámpafény színe sima fehér (nem meleg sárga; 4000 K helyett) – a kisütött (enyhén meleg) lámpaszín helyett, azonos
// fénysűrűséggel (lineáris RGB)
export const LAMP_COLOR = [1, 1, 1];
export const isLamp = (c) => /^(switch|light)\./.test(c) && !/screen|gazkazan|konnektor/.test(c);
export const AUX_GRID = { x0: -8.6, z0: -5.2, sx: 16, sz: 10.4, w: 512, h: 336 };
export const ROOF_CUT_PLANES = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), -2.82), new THREE.Plane(new THREE.Vector3(1, 0, 0), -4.52), new THREE.Plane(new THREE.Vector3(0, -1, 0), 3.15)];
export const CUT_HEIGHT = { emelet: 5.705, foldszint: 2.755 };
export const FLOOR_DATA_NAME = { szuterin: "Szuterin", foldszint: "Földszint", emelet: "Emelet" };
export const PIXEL_BUDGET_STILL = 3.2, PIXEL_BUDGET_MOVING = 1.1;
// telefon (a képernyő rövidebb oldala 600 CSS-képpontnál kisebb): a fény- és lámpatérképek 1024 px-esek, a fénytérképek egyesével töltődnek.
// Miért: az iPhone-on a 2048-as térképekkel (~480 MB) a lap a memóriakeret szélén járt, és a háttérből visszatérve, a ház újratöltésekor az iOS
// leállította. A tablet és a gép nem változik.
export const PHONE = typeof screen !== "undefined" && Math.min(screen.width, screen.height) < 600;
// millió képpont nézetenként: nyugalomban / mozgás közben Csak a falitableten (window.fully; Teclast, Mali-G57 MP1), ahol a forgatás
// akadozott: TABLET_MOVING_SCALE: forgatás közben a 3D felbontása 0,75× (−44 % pixel; a keret a tableten csak ~0,77 millió pixel, így a
// PIXEL_BUDGET_MOVING ott sosem lépett életbe), megálláskor éles képkocka; TABLET_ORBIT_FRAME_MS: forgatás közben egyenletes ~30 kép/mp (60
// Hz-en minden 2., 120 Hz-en minden 4. képfrissítés) – az „amilyen gyorsan bírja” ütem a gyenge GPU-n egyenetlen lenne. A 0,75× és a 30
// kép/mp nem állandó, hanem a minőségőr (engine.js _gov) fokozata: a mozgás közbeni felbontás natívtól (0 = a kijelző valódi sűrűsége)
// lefelé, és a 30-as ütem, ha a teljes ütem nem megy
export const TABLET_MOVING_SCALES = [0, 1, 0.85, 0.75], TABLET_ORBIT_FRAME_MS = 1000 / 30;
export const ZOOM_RANGE = [0.75, 2.5], DEG_TO_RAD = Math.PI / 180;
