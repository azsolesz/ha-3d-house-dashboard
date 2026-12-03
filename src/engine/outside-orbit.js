// A Kívül nézet kamerapályája (a 2D-s körpálya – haz-orbit.js – adatai, a 3D-s motor alapkamerája). Koordináták: a ház-JSON (x, y =
// magasság, z) méterben; Blender: B(x, z, y) = (x, −z, y) (+X kelet, +Y észak). A pálya: a ház alaprajzi közepe (pivot) körül,
// állandó távolságban (D) és magasságban (H), a kamera mindig a tengelyre néz; 0° = a régi külső kamera iránya; a szög felülről nézve
// az óramutatóval ellentétesen nő. D, H és a lencseeltolás úgy van választva, hogy a ház minden szögből beférjen az 1920 × 1200-as
// képbe (≥ 16 px szegéllyel).
export const OUTSIDE_ORBIT = {
  pivot: [0, 0], // Blender x, y
  az0: 0.84094, // rad: a 0°-os kamera iránya a pivotból (Blender, +X-től az óramutatóval ellentétesen)
  D: 20.82, H: 4.97, // m: vízszintes távolság a tengelytől, kameramagasság
  pitch: 1.4732327461242676, // rot_x (kb. 5,6°-kal lefelé néz)
  lens: 33.256, sensor: 36, shift: [0, -0.03076], // mm, mm (vízszintes illesztés), lencseeltolás
};
// Blender-kamera a pályán: { loc, rot (XYZ euler, rad), lens, shift }
export function outsideOrbitCamera(deg) {
  const o = OUTSIDE_ORBIT, az = o.az0 + (deg * Math.PI) / 180;
  const loc = [o.pivot[0] + o.D * Math.cos(az), o.pivot[1] + o.D * Math.sin(az), o.H];
  return { loc, rot: [o.pitch, 0, Math.atan2(-(o.pivot[0] - loc[0]), o.pivot[1] - loc[1])], lens: o.lens, shift: [...o.shift] };
}
