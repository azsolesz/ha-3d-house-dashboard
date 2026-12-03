// Az árnyalók: a fő anyag (alapszín × fénytérképek, szobahatások, porszívó-nyom) és a jelzők (radiátor-izzás, klíma).
import { AUX_GRID } from "./constants.js";

export const MAIN_VERTEX_SHADER = `
#include <clipping_planes_pars_vertex>
varying vec2 vUv; varying vec2 vUvL; varying vec3 vW;
#ifdef COVER
attribute vec2 uv1;
#endif
void main(){
  vUv = uv;
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  #ifdef COVER
  vUvL = uv1;
  #else
  vUvL = uv;
  #endif
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`;
export const MAIN_FRAGMENT_SHADER = `
#include <clipping_planes_pars_fragment>
uniform sampler2D tAlb, tDay, tNight, tLamp, tN0, tN1, tN2, tN3, tN4, tOpen, tNB;
#ifdef A1
uniform sampler2D tNT, tVD; // az 1. atlasznak (terep, pincelejáró) is van nappali nézetrétege
#else
uniform sampler2D tVD, tVN;
#endif
uniform float sDay, sNight, uNight, sOpen, uAllOpen, uNB, sNB, sNT, sVD, sVN, uLamp, uDayMul, uNightMul; uniform vec3 uEmis; uniform float sN[5];
// szobahatások (a 2D-s szobamaszkok megfelelője) a ház alaprajzán: tFx = árnyalat (hő-/páratérkép, kijelölt, porszívó)
// tFx2 = r: kijelölt szoba, g: figyelmeztetés, b: riasztás (lüktet); kijelölt szobánál a ház többi része elsötétül
// a két szobahatás-vászon és a szobánkénti nappali szorzó egyetlen segédtextúrában (4 sáv: árnyalat, jelzők, szorzó, a padló
// elmosott szorzója) –
// a shader a 16 textúraegység határán volt
uniform sampler2D tAux; uniform float uFx, uSel, uTime, uStill; uniform vec2 uFxY;
// (animációk): a riasztás „szívdobbanása” – egy lágy dudor t0-tól len mp-ig (sin²), a ciklus többi részében 0 (uTime: a cikluson belüli idő)
float beat(float t0, float len) { float x = (uTime - t0) / len; return x > 0.0 && x < 1.0 ? pow(sin(3.14159265 * x), 2.0) : 0.0; }
const vec4 AUXB = vec4(${AUX_GRID.x0.toFixed(2)}, ${AUX_GRID.z0.toFixed(2)}, ${AUX_GRID.sx.toFixed(2)}, ${AUX_GRID.sz.toFixed(2)});
vec4 aux(vec2 fu, float k) { return texture2D(tAux, vec2(fu.x, (clamp(fu.y, 0.003, 0.997) + k) / 2.0)); }
vec3 enc(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
// a talajszint alatti rész (y < −0,92) a szint- és Kívül nézetben rejtve, kivéve a pincelejáró gödrét (lépcső, falak, pinceajtó)
uniform float uBot;
// a porszívó takarított sávja a padlón (ház-JSON x/z-ben rajzolt vászon; csak a padló magasságában, így a falak és a bútorok takarják)
uniform sampler2D tVac; uniform float uVac; uniform vec4 uVacBox; uniform vec2 uVacY;
varying vec2 vUv; varying vec2 vUvL; varying vec3 vW;
void main(){
  #include <clipping_planes_fragment>
  // (GE-1): NOPIT – a geometriával vágott hálók anyagában nincs discard (engine/cut.js, loader.js _buildFastPath)
  #ifndef NOPIT
  if (uBot > 0.5 && vW.y < -0.92) {
    if (!(vW.x > 100.0 && vW.x < 101.0 && vW.z > 100.0 && vW.z < 101.0)) discard;
    // a gödör csak a nyílásán át látszik, mintha föld venné körül (kívülről a falai külseje nem lóg ki a ház alól)
    vec3 rd = vW - cameraPosition;
    if (cameraPosition.y > -0.92 && rd.y < -1e-4) {
      vec2 g = cameraPosition.xz + rd.xz * ((-0.92 - cameraPosition.y) / rd.y);
      if (g.x < 100.0 || g.x > 101.0 || g.y < 100.0 || g.y > 101.0) discard;
    }
  }
  #endif
  vec3 alb = texture2D(tAlb, vUv).rgb;
  vec3 D = vec3(0.0), N = vec3(0.0);
  if (uNight < 1.0) {
    if (uAllOpen > 0.5) D = texture2D(tOpen, vUvL).rgb * sOpen;
    else {
      D = texture2D(tDay, vUvL).rgb * sDay;
      if (sN[0] != 0.0) D += texture2D(tN0, vUvL).rgb * sN[0];
      if (sN[1] != 0.0) D += texture2D(tN1, vUvL).rgb * sN[1];
      if (sN[2] != 0.0) D += texture2D(tN2, vUvL).rgb * sN[2];
      if (sN[3] != 0.0) D += texture2D(tN3, vUvL).rgb * sN[3];
      if (sN[4] != 0.0) D += texture2D(tN4, vUvL).rgb * sN[4];
      D = max(D, vec3(0.0));
    }
    if (sVD > 0.0) D += texture2D(tVD, vUvL).rgb * sVD;
  }
  if (uNight > 0.0) {
    N = texture2D(tNight, vUvL).rgb * sNight;
    #ifdef A1
    if (sNT > 0.0) N += texture2D(tNT, vUvL).rgb * sNT;
    #else
    if (sVN > 0.0) N += texture2D(tVN, vUvL).rgb * sVN;
    #endif
    if (uNB > 0.0) N += texture2D(tNB, vUvL).rgb * (sNB * uNB);
    N *= uNightMul;
  }
  // mint a 2D: a nappali és az éjszakai kép külön tónusleképezve, a kész kép színértékein (sRGB) keveredik (a 2D-ben
  // az éjszakai kép t átlátszósággal a nappali fölött); a borultság a nappali képet sötétíti (2D: brightness szűrő); a lámpák a kész
  // képhez adódnak (2D: plus-lighter) – lámpánként kódolva összegezve (_rebuildLamps), itt az alapszín kódolt értékével szorozva
  vec3 col = vec3(0.0);
  if (uNight < 1.0) col = enc(toneMapping(alb * D + uEmis)) * uDayMul;
  if (uNight > 0.0) col = mix(col, enc(toneMapping(alb * N + uEmis)), uNight);
  if (uLamp > 0.0) col += pow(alb, vec3(0.4545)) * max(texture2D(tLamp, vUvL).rgb, vec3(0.0));
  col = min(col, vec3(1.0));
  // a porszívó nyomvonala és a szobahatások is a kész kép színértékein keverednek, a 2D-s rétegek értékeivel
  // (eddig a lineáris fénybe: este a kijelölt szoba szürke folt lett)
  if (uVac > 0.0 && vW.y > uVacY.x && vW.y < uVacY.y) {
    vec2 fv = (vW.xz - uVacBox.xy) / uVacBox.zw;
    if (fv.x >= 0.0 && fv.y >= 0.0 && fv.x <= 1.0 && fv.y <= 1.0) { vec4 t = texture2D(tVac, fv); col = mix(col, enc(t.rgb), t.a * uVac); }
  }
  if (uFx > 0.5) {
    vec2 fu = (vW.xz - AUXB.xy) / AUXB.zw;
    bool inR = vW.y > uFxY.x && vW.y < uFxY.y && fu.x >= 0.0 && fu.y >= 0.0 && fu.x <= 1.0 && fu.y <= 1.0;
    float sel = 0.0;
    if (inR) {
      vec4 t = aux(fu, 0.0); vec3 f2 = aux(fu, 1.0).rgb;
      col = mix(col, t.rgb, t.a);
      // figyelmeztetés / riasztás: mint a 2D .rm.warn / .rm.crit lüktetése (rgba(240,198,116,.08….42), rgba(239,107,94,.12….55))
      // (animációk): szinuszhullám helyett dobbanás – sárga: egy lágy (0,9 mp), piros: kettős (0,34 + 0,44 mp), köztük nyugalmi fény
      // álló kiemelésnél (uStill) a régi álló erősség (sárga ~2/3, piros ~3/4)
      float bw = uStill > 0.5 ? 0.6 : beat(0.0, 0.9), bc = uStill > 0.5 ? 0.72 : max(beat(0.0, 0.34), 0.75 * beat(0.4, 0.5));
      col = mix(col, vec3(0.941, 0.776, 0.455), f2.g * (0.14 + 0.28 * bw));
      col = mix(col, vec3(0.937, 0.420, 0.369), f2.b * (0.2 + 0.36 * bc));
      sel = f2.r;
    }
    if (uSel > 0.5) col *= mix(0.55, 1.0, sel); // a 2D div.dim-je: rgba(0,0,0,.45) a többi részen
  }
  // a col már a kész sRGB-érték – eddig dec() + colorspace_fragment oda-vissza alakította (ugyanaz a kép, két pow-val
  // kevesebb képpontonként)
  gl_FragColor = vec4(col, 1.0);
}`;
export const INDICATOR_VERTEX_SHADER = `
#include <clipping_planes_pars_vertex>
varying vec2 vUv;
void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`;
export const INDICATOR_FRAGMENT_SHADER = `
#include <clipping_planes_pars_fragment>
uniform vec3 uColor; uniform vec2 uAlpha; uniform float uStr; varying vec2 vUv;
void main(){
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(uColor * uStr, mix(uAlpha.x, uAlpha.y, clamp(vUv.y, 0.0, 1.0)) * 0.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
