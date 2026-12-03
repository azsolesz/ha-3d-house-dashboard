// =====================================================================================================================
// nu-anim.js – a Nappali dashboard közös animációi
//
// Egy helyen van minden újrahasználható mozgás: a kártyák innen hívják, nem írnak saját keyframe-eket.
//
// Szabályok:
//   - csak transform / opacity (WAAPI), egyszeri lefutás; nyugalomban semmi nem mozog
//   - háttér, szín, árnyék nem animál (az üvegpanel elmosása miatt minden képkockán újrafestene); a „tint” csak beállít és visszavesz
//   - prefers-reduced-motion vagy NU_ANIM.off alatt egyik függvény sem csinál semmit (a hívónak nem kell vizsgálnia)
//
// Közös kezelés: NU_ANIM.speed (1 = alap; 0.5 = kétszer gyorsabb, 2 = lassabb), NU_ANIM.off (minden animáció ki). Külön: NU_ANIM.level
// – a főoldal szintválasztója és a szintek beúszása (a speed nem hat rá). A böngésző konzoljából is állítható: houseAnimation.speed =
// 1.5 / houseAnimation.off = true (a próbákhoz).
//
// Etalon a főoldal: a közös mozgások üteme a keret és a szobaablak mozgásaié, azokon változtatni nem szabad. A keret (haz-nappali), a
// 3D kártya (haz-render-card), a havi naptár és az előrejelzés minden WAAPI-hívása az animate()-en megy át.
// =====================================================================================================================

// speed: minden animáció közös sebessége; level: a főoldal szintválasztójáé és a szintek beúszásáé – ez KÜLÖN áll (a szintválasztó sebessége le
// van választva a többitől): a speed nem hat rá, és ő sem a többire.
export const ANIMATION_SETTINGS = (window.houseAnimation = window.houseAnimation || { speed: 1, level: 1, off: false });
// a hívás sebesség-szorzója: opts.group === "level" → a szintválasztó saját sebessége, különben a közös
const rate = (o) => { const g = o.group; delete o.group; return ANIMATION_SETTINGS.off ? 0 : (g === "level" ? ANIMATION_SETTINGS.level : ANIMATION_SETTINGS.speed) || 1; };

export const EASE = {
  out: "cubic-bezier(.2,.8,.3,1)",     // megérkezés: gyors indulás, puha megállás (belépés, felpattanás)
  soft: "cubic-bezier(.45,0,.35,1)",   // átúszás: lágy indulás és megállás (lencse, fénycsík)
  spring: "cubic-bezier(.3,1.6,.5,1)", // rugó: túllendül (ikonmozdulat)
  ripple: "cubic-bezier(.2,.7,.3,1)",  // szétfutó hullám, gyűrű
};

// igaz, ha most nem szabad animálni
export const calm = () => ANIMATION_SETTINGS.off || !document.body.animate || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// minden animáció ezen megy át: csökkentett mozgásnál null, különben a WAAPI Animation (a sebesség-szorzóval)
export function play(el, keyframes, opts) {
  if (!el || calm()) return null;
  const o = typeof opts === "number" ? { duration: opts } : { ...opts }, k = rate(o);
  o.duration = (o.duration || 300) * k;
  if (o.delay) o.delay *= k;
  return el.animate(keyframes, o);
}

// A meglévő kártyák (keret, 3D kártya, havi naptár, előrejelzés) hívásai ezen mennek át: mindig Animation-t ad vissza (az onfinish /
// cancel láncok változatlanul működnek), a sebesség-szorzóval; NU_ANIM.off alatt 0 idő alatt lefut. A csökkentett mozgást a hívó a
// calm()-mal vizsgálja. el nélkül (opcionális elem) null.
export function animate(el, keyframes, opts) {
  if (!el) return null;
  const o = typeof opts === "number" ? { duration: opts } : { ...opts }, k = rate(o);
  if (typeof o.duration === "number") o.duration *= k;
  if (typeof o.delay === "number") o.delay *= k;
  return el.animate(keyframes, o);
}

// a hullám (.rpl), a szikra (.spk) és a gyűrű (.burst) rétege – a kártya <style>-jába kell; a szín a --fx változóból jön
export const FX_CSS = `.rpl { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; }
  .rpl i { position: absolute; border-radius: 50%; background: radial-gradient(circle, rgba(255,255,255,.35), rgba(255,255,255,0) 65%); }
  .spk { position: absolute; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%; z-index: 2; pointer-events: none; background: var(--fx, #e6c27a); box-shadow: 0 0 6px var(--fx, #e6c27a); }
  .burst { position: absolute; inset: 0; border-radius: inherit; border: 2px solid var(--fx, #e6c27a); pointer-events: none; }`;

// ---- koppintás ----
// az ikon mozdulata a neve szerint (az ikon neve a koppintás pillanatáé: pl. a hang gomb „volume-off” → bekapcsol)
export const playIconFx = (ic, n) => {
  const k = /plus|arrow-up|chevron-up/.test(n) ? [{ transform: "translateY(5px) scale(.8)" }, { transform: "translateY(-4px) scale(1.15)" }, { transform: "none" }]
    : /minus|arrow-down|chevron-down/.test(n) ? [{ transform: "translateY(-5px) scale(.8)" }, { transform: "translateY(4px) scale(1.15)" }, { transform: "none" }]
    : /chevron-left/.test(n) ? [{ transform: "translateX(5px) scale(.8)" }, { transform: "translateX(-4px) scale(1.15)" }, { transform: "none" }]
    : /chevron-right/.test(n) ? [{ transform: "translateX(-5px) scale(.8)" }, { transform: "translateX(4px) scale(1.15)" }, { transform: "none" }]
    : /home|import/.test(n) ? [{ transform: "translateX(-8px)", opacity: 0 }, { transform: "translateX(2px)", opacity: 1 }, { transform: "none" }]
    : /stop|pause/.test(n) ? [{ transform: "scale(1.25, .7)" }, { transform: "scale(.9, 1.1)" }, { transform: "none" }]
    : /power/.test(n) ? [{ transform: "rotate(-90deg) scale(.7)", opacity: .4 }, { transform: "none", opacity: 1 }]
    : /fullscreen-exit/.test(n) ? [{ transform: "scale(1.3)" }, { transform: "scale(.8)" }, { transform: "none" }]
    : /fullscreen/.test(n) ? [{ transform: "scale(.7)" }, { transform: "scale(1.3)" }, { transform: "none" }]
    : /volume/.test(n) ? [{ transform: "none" }, { transform: "rotate(-14deg) scale(1.15)" }, { transform: "rotate(10deg)" }, { transform: "rotate(-5deg)" }, { transform: "none" }]
    : /microphone/.test(n) ? [{ transform: "scale(.7)" }, { transform: "translateY(-3px) scale(1.2)" }, { transform: "translateY(1px)" }, { transform: "none" }]
    : /arrow-all/.test(n) ? [{ transform: "rotate(-45deg) scale(.7)" }, { transform: "rotate(10deg) scale(1.15)" }, { transform: "none" }]
    : /timeline|clock/.test(n) ? [{ transform: "rotate(-30deg) scale(.8)" }, { transform: "rotate(8deg) scale(1.12)" }, { transform: "none" }]
    : [{ transform: "scale(.7)" }, { transform: "scale(1.18)" }, { transform: "none" }];
  play(ic, k, { duration: k.length > 3 ? 560 : 420, easing: EASE.spring });
};

// root: a gombok közös őse (capture: a gombok kattintása nem kell, hogy felbuborékozzon); sel: a gombok
export const bindTapFx = (root, sel) => {
  if (!root || root._tapFx) return;
  root._tapFx = true;
  root.addEventListener("pointerdown", (ev) => {
    const b = ev.target.closest(sel);
    if (!b || b.disabled || b.classList.contains("on") && b.dataset.q || calm()) return;
    const r = b.getBoundingClientRect(), d = Math.hypot(r.width, r.height) * 2;
    const w = document.createElement("span"), i = document.createElement("i");
    w.className = "rpl";
    i.style.cssText = `left:${ev.clientX - r.left - d / 2}px;top:${ev.clientY - r.top - d / 2}px;width:${d}px;height:${d}px`;
    w.appendChild(i);
    b.appendChild(w);
    play(i, [{ transform: "scale(.05)", opacity: .5 }, { transform: "scale(1)", opacity: 0 }], { duration: 650, easing: EASE.ripple })
      .onfinish = () => w.remove();
  }, true);
  root.addEventListener("click", (ev) => {
    const b0 = ev.target.closest(sel);
    if (!b0 || b0.disabled || b0.matches("[data-mv]") || calm()) return; // a PTZ nyila nyomva tartva úszik (NU_TAP_CSS)
    // a koppintás után az ablak gyakran újrarajzolja a blokkot: egy képkocka múlva az új gombon (azonos data-* alapján) animál
    const pop = b0.parentElement?.closest(".pop, .fs, .card") || b0.getRootNode(), at = [...b0.attributes].filter((x) => x.name.startsWith("data-")).map((x) => `[${x.name}="${CSS.escape(x.value)}"]`).join("");
    const n = b0.querySelector("ha-icon")?.getAttribute("icon") || "";
    requestAnimationFrame(() => {
      const b = b0.isConnected ? b0 : at && pop?.querySelector?.(at);
      if (!b) return;
      const ic = b.querySelector("ha-icon");
      if (ic) playIconFx(ic, n);
      else play(b, [{ transform: "scale(.85)" }, { transform: "scale(1.1)" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3,1.6,.5,1)" }); // pl. HD / 4K
      // play()-t használ (a közvetlen b.animate-re a közös sebesség / kikapcsoló nem hatna)
    });
  }, true);
};

// ---- belépés ----
// alulról beúszik; index: a sorszáma a társai között (lépcsőzetes késleltetés)
export const enter = (el, index = 0, base = 120) =>
  play(el, [{ opacity: 0, transform: "translateY(14px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: base + index * 70, easing: EASE.out, fill: "backwards" });
// oldalról beúszó sor (listák)
export const slideIn = (el, index = 0, base = 0) =>
  play(el, [{ opacity: 0, transform: "translateX(-8px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: base + index * 45, easing: EASE.out, fill: "backwards" });
// sáv kinő 0-ról az értékéig (a sáv transform: scaleX(érték)-kel rajzolt)
export const growBar = (el, value, delay = 0) =>
  play(el, [{ transform: "scaleX(0)" }, { transform: `scaleX(${value})` }], { duration: 900, delay, easing: EASE.out, fill: "backwards" });
// egy másik elemből kinő / oda visszahúzódik (a Több panel mozgása, közös függvényként – pl. az időjárás-kártya riasztás-ablaka a sárga
// háromszögből). A transform-origin a forrás (src) közepe az elem saját koordinátáiban; nyitáskor felpattan, záráskor visszahúzódik és a végén hívja
// a done-t (csökkentett mozgásnál azonnal). Mozgó üvegnél a hívó tegye fel a .mv-t (elmosás nélkül) a mozgás idejére.
export function growFrom(el, src, open = true, done) {
  if (!el) { done?.(); return null; }
  if (src) { const a = el.getBoundingClientRect(), b = src.getBoundingClientRect(); el.style.transformOrigin = `${Math.round(b.left + b.width / 2 - a.left)}px ${Math.round(b.top + b.height / 2 - a.top)}px`; }
  const fx = [{ opacity: 0, transform: "scale(.18)" }, { opacity: 1, transform: "none" }];
  const an = open ? play(el, fx, { duration: 460, easing: "cubic-bezier(.22,.9,.3,1.08)" })
    : play(el, fx.slice().reverse(), { duration: 230, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" });
  if (!an) { done?.(); return null; }
  if (done) an.onfinish = () => done();
  return an;
}
// alulról felnő (görbe, diagram; transform-origin: 50% 100% kell)
export const growUp = (el, delay = 0) =>
  play(el, [{ opacity: 0, transform: "scaleY(.3)" }, { opacity: 1, transform: "none" }], { duration: 700, delay, easing: EASE.out, fill: "backwards" });
// szám felpörög a régi értékről az újra (szöveget ír: csak kis, egyszeri számokra – belépéskor)
export function countUp(el, from, to, fmt = (v) => String(Math.round(v)), ms = 700, delay = 0) {
  if (!el || calm() || !isFinite(from) || !isFinite(to) || from === to) return;
  const node = [...el.childNodes].find((n) => n.nodeType === 3) || el, t0 = performance.now() + delay * (ANIMATION_SETTINGS.speed || 1), dur = ms * (ANIMATION_SETTINGS.speed || 1), end = node.textContent;
  node.textContent = fmt(from);
  const step = (now) => {
    if (!el.isConnected) return;
    const p = Math.min(1, Math.max(0, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
    node.textContent = p >= 1 ? end : fmt(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---- állapotváltás ----
// felpattan (újonnan aktív gomb, chip) replayCss: egy elem saját CSS-belépőjének (animation-name) újrajátszása – a rejtve megtartott szobaablak
// újranyitásakor ugyanaz a kinövés, mint az első nyitáskor, az elem újraépítése nélkül. Csökkentett mozgásnál semmi (ott a CSS-belépő sincs). A
// cancel() kell: a lefutott animáció currentTime = 0 + play() után a régi kezdőidőből számolna tovább, és azonnal „lefutott” lenne
export function replayCss(el, name) {
  if (calm()) return;
  for (const a of el.getAnimations?.() || []) if (/** @type {any} */ (a).animationName === name) { a.cancel(); a.play(); }
}
export const pop = (el) => play(el, [{ transform: "scale(.82)" }, { transform: "scale(1.06)", offset: .6 }, { transform: "scale(1)" }], { duration: 360, easing: EASE.out });
// beperdül (az aktívvá vált gomb ikonja)
export const spinIn = (el) => play(el, [{ transform: "scale(.5) rotate(-25deg)" }, { transform: "none" }], { duration: 420, easing: EASE.out });
// gyűrű fut ki az elemből (a hívó elem legyen pozicionált; a szín: --fx)
export function burst(host, scale = 2.1) {
  if (!host || calm()) return;
  const r = document.createElement("span");
  r.className = "burst"; host.appendChild(r);
  play(r, [{ transform: "scale(1)", opacity: .9 }, { transform: `scale(${scale})`, opacity: 0 }], { duration: 700, easing: EASE.ripple }).onfinish = () => r.remove();
}
// szikrák egy pontból (x, y a host bal felső sarkához képest; a host legyen pozicionált; a szín: --fx) a forma a
// főoldal szintválasztójáé (22–38 px, 600–690 ms); group: "level" → a szintválasztó saját sebességével fut
export function sparks(host, x, y, n = 8, delay = 240, group) {
  if (!host || calm()) return;
  for (let i = 0; i < n; i++) {
    const k = document.createElement("i"), a = (i / n) * Math.PI * 2 + Math.random() * .5, r = 22 + Math.random() * 16;
    k.className = "spk"; k.style.left = `${x}px`; k.style.top = `${y}px`; host.appendChild(k);
    play(k, [{ transform: "translate(0, 0) scale(.4)", opacity: 0 }, { opacity: 1, offset: .15 },
      { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(1)`, opacity: .9, offset: .6 },
      { transform: `translate(${Math.cos(a) * r * 1.25}px, ${Math.sin(a) * r * 1.25 + 6}px) scale(.2)`, opacity: 0 }],
      { duration: 600 + Math.random() * 90, delay, easing: EASE.soft, fill: "backwards", group }).onfinish = () => k.remove();
  }
}
// eszköz bekapcsol: gyűrű az ikonkörből, a jel kinyílik (dev: képcsőszerűen, különben felgyúl), a csempe megrezzen
export function tileOn(tile, ico, glyph, dev = true) {
  burst(ico);
  play(glyph, dev ? [{ transform: "scale(1.4, .06)", opacity: .5 }, { transform: "scale(1.1, 1.1)", opacity: 1, offset: .6 }, { transform: "none" }]
    : [{ transform: "scale(.6)", opacity: .4 }, { transform: "scale(1.2)", opacity: 1, offset: .55 }, { transform: "none" }], { duration: 520, easing: "ease-out" });
  play(tile, [{ transform: "scale(.97)" }, { transform: "scale(1.02)", offset: .5 }, { transform: "none" }], { duration: 420, easing: "ease-out" });
}
// eszköz kikapcsol: a jel összecsukódik (dev: képcsőszerűen egy vonallá, majd ponttá), különben elhalványul és visszajön
export const tileOff = (glyph, dev = true) => play(glyph, dev
  ? [{ transform: "none" }, { transform: "scale(1.3, .06)", opacity: .9, offset: .45 }, { transform: "scale(.04, .04)", opacity: 0, offset: .7 }, { transform: "scale(.7)", opacity: 0, offset: .75 }, { transform: "none", opacity: 1 }]
  : [{ transform: "scale(1.1)", opacity: 1 }, { transform: "scale(.75)", opacity: .35, offset: .5 }, { transform: "none", opacity: 1 }], { duration: dev ? 700 : 500, easing: "ease-in-out" });
// szám begördül a változás irányába (dir > 0: nőtt → alulról)
export const roll = (el, dir) => play(el, [{ transform: `translateY(${dir > 0 ? 10 : -10}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, easing: EASE.out });
// szín rövid időre (nem animál: beállít, majd visszavesz) – pl. a célhőfok meleg / hideg színe
export function tint(el, color, ms = 600) {
  if (!el) return;
  el.style.color = color; clearTimeout(el._tint); el._tint = setTimeout(() => { el.style.color = ""; }, ms);
}

// ---- csúszó üveglencse (választó) ----
// A választó (.seg) lencséje (.ind, benne .sh fénycsík) folyadékcseppként átúszik a from. gombról a to.-ra: megnyúlik, túllendül,
// visszarugózik; fénycsík fut át rajta, az új elem jele felpattan, szikrák szállnak ki belőle. from < 0: a lencse most jelenik meg. Üteme
// gyorsabb, mint a főoldal szintválasztójáé (az 1 mp-es, a 3D kép beúszásához kötött ütem csak a szintválasztóé – haz-nappali _segInd1). A
// lencse helyét a CSS számolja (--n oszlop, --i kijelölt; lásd house-device-card .seg .ind), itt csak a mozgás van.
export function lens(seg, from, to, gap = 4) {
  const ind = seg?.querySelector(".ind"), btn = seg?.querySelectorAll("button")[to];
  if (!ind || !btn || calm()) return;
  const tx = (i, px = 0) => `translateX(calc(${i} * (100% + ${gap}px) + ${px}px))`;
  if (from < 0) play(ind, [{ transform: `${tx(to)} scale(.5)`, opacity: 0 }, { transform: `${tx(to)} scale(1.08)`, opacity: 1, offset: .6 }, { transform: tx(to) }], { duration: 420, easing: EASE.out });
  else {
    const d = to > from ? 1 : -1, n = Math.abs(to - from);
    play(ind, [{ transform: `${tx(from)} scale(1, 1)` }, { offset: .4, transform: `${tx((from + to) / 2)} scale(${1 + n}, .9)` },
      { offset: .75, transform: `${tx(to, d * 3)} scale(1, 1.02)` }, { transform: `${tx(to)} scale(1, 1)` }], { duration: 760, easing: EASE.soft });
    play(ind.querySelector(".sh"), [{ transform: `translateX(${d > 0 ? -120 : 220}%) skewX(-20deg)`, opacity: 0 }, { opacity: 1, offset: .3 },
      { transform: `translateX(${d > 0 ? 220 : -120}%) skewX(-20deg)`, opacity: 0 }], { duration: 650, delay: 90, easing: EASE.soft });
  }
  play(btn.querySelector("ha-icon") || btn.querySelector("span"), [{ transform: "scale(.6) rotate(-25deg)", opacity: .3 }, { transform: "scale(1.2) rotate(8deg)", opacity: 1, offset: .5 },
    { transform: "scale(.96) rotate(-2deg)", offset: .78 }, { transform: "none" }], { duration: 620, delay: 170, easing: EASE.soft });
  sparks(seg, btn.offsetLeft + btn.offsetWidth / 2, btn.offsetTop + btn.offsetHeight / 2);
}

// ---- általánosan használható mozgások ----
// megrázkódik: elutasított művelet, hiba (pl. a szolgáltatáshívás nem sikerült)
export const shake = (el) => play(el, [{ transform: "none" }, { transform: "translateX(-6px)" }, { transform: "translateX(5px)" }, { transform: "translateX(-4px)" },
  { transform: "translateX(3px)" }, { transform: "none" }], { duration: 380, easing: "ease-out" });
// figyelemfelhívás: egyszer megemelkedik és visszaül (pl. küszöb alatti kellék, lemerülő elem a belépés után)
export const attention = (el, delay = 0) => play(el, [{ transform: "none" }, { transform: "scale(1.035)", offset: .35 }, { transform: "scale(.99)", offset: .7 }, { transform: "none" }],
  { duration: 620, delay, easing: "ease-in-out" });
// nyugtázás: az elem összenyomódik, majd visszaugrik (sikeres művelet után, pl. „Elküldve”)
export const confirmFx = (el) => play(el, [{ transform: "scale(1)" }, { transform: "scale(.9)", offset: .3 }, { transform: "scale(1.08)", offset: .65 }, { transform: "none" }], { duration: 420, easing: EASE.out });
// lélegzik: N-szer finoman megnő (várakozás jelzése rövid ideig – nem végtelen!)
export const breathe = (el, times = 2) => play(el, [{ transform: "none", opacity: 1 }, { transform: "scale(1.06)", opacity: .75 }, { transform: "none", opacity: 1 }],
  { duration: 900, iterations: times, easing: "ease-in-out" });
// átfordul: tartalomcsere közben (hívás: flip(el, () => { új tartalom beállítása })) – a fordulat közepén cserél
export function flip(el, swap) {
  const a = play(el, [{ transform: "rotateX(0)", opacity: 1 }, { transform: "rotateX(90deg)", opacity: .2 }], { duration: 160, easing: "ease-in" });
  if (!a) { swap?.(); return; }
  a.onfinish = () => { swap?.(); play(el, [{ transform: "rotateX(-90deg)", opacity: .2 }, { transform: "none", opacity: 1 }], { duration: 220, easing: EASE.out }); };
}
// elhalványulva eltűnik, utána hívja a done-t (elem eltávolítása előtt)
export function leave(el, done) {
  const a = play(el, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(8px) scale(.97)" }], { duration: 240, easing: "ease-in", fill: "forwards" });
  if (!a) { done?.(); return; }
  a.onfinish = () => done?.();
}
