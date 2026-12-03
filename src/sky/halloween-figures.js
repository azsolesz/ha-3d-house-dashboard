// house-sky – a Halloween-téma figurái (rajzok és mozgások). Külön fájl: az égbolt csak Halloween témánál, az első figura előtt tölti be
// (sky.js _fxPlay – import()), az őszi és a téli témában le sem töltődik. A kód jövő októberre megmarad.
// ---- figurák ----
export const FIGURE_SVGS = {
  ghost: `<svg viewBox="0 0 120 140" width="120" height="140"><path d="M60 8C28 8 12 34 12 66v62l14-12 14 14 14-14 14 14 14-14 14 14 12-12V66C108 34 92 8 60 8Z" fill="#f4f0ff" fill-opacity=".93"/>
    <ellipse cx="44" cy="62" rx="7" ry="10" fill="#2a1838"/><ellipse cx="76" cy="62" rx="7" ry="10" fill="#2a1838"/><ellipse cx="60" cy="90" rx="8" ry="11" fill="#2a1838"/>
    <ellipse cx="34" cy="80" rx="6" ry="3" fill="#ffb3c8" opacity=".5"/><ellipse cx="86" cy="80" rx="6" ry="3" fill="#ffb3c8" opacity=".5"/></svg>`,
  witch: `<svg viewBox="-14 -16 128 78" width="192" height="117"><g fill="#170a20">
    <path d="M44 22c-10 2-20 8-30 16 8-2 14 0 20-2-4 4-8 8-12 10l24-4Z"/><path d="M4 44l96-7 .5 3-96 7Z"/>
    <path d="M10 44-8 32l4 9-8 3 8 3-6 9 18-8Z"/><path d="M8 42h4v6H8Z" fill="#3a2244"/>
    <path d="M40 44c-2-8 2-20 10-24 6-2 10 2 10 10l-2 14Z"/><path d="M38 44c2 6 10 10 18 8l4-8Z"/>
    <path d="M54 48l12 6h6l-1 3h-9l-10-5Z"/><path d="M56 26c6 4 12 8 16 12l-2 3c-6-4-12-7-16-10Z"/>
    <circle cx="58" cy="14" r="5.5"/><path d="M63 12.5l6 2.5-6 1.5Z"/><path d="M53 12c-7 2-11 6-15 12 6-4 10-5 14-6Zm1 4c-5 3-8 7-10 12 5-4 8-6 11-8Z"/>
    <path d="M45 9.5 73 6l.4 2.4-28 3.6Z"/><path d="M51 8.6 69 6.6C63 2 59-4 56-11c-2 6-4 12-5 19.6Z"/><path d="M56-11c-4-3-8-2-11 2 4-2 7-2 11 0Z"/></g>
    <path d="M51.5 8.2 68.6 6.4l.2 1.6-17 2Z" fill="#6b2f86"/></svg>`,
  spider: `<svg viewBox="-22 -8 44 38" width="88" height="76"><g stroke="#150a1a" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-4 6Q-10-4-16-2L-20 4M-5 9Q-13 2-18 6L-21 13M-5 12Q-13 12-17 17L-19 24M-4 15Q-10 19-13 24L-14 30"/>
    <path d="M4 6Q10-4 16-2L20 4M5 9Q13 2 18 6L21 13M5 12Q13 12 17 17L19 24M4 15Q10 19 13 24L14 30"/></g>
    <ellipse cy="17" rx="8.5" ry="10" fill="#150a1a"/><path d="M-2.6 12.5h5.2l-2 4.2 2 4.2h-5.2l2-4.2Z" fill="#c2263a" opacity=".9"/>
    <ellipse cy="4.5" rx="5.6" ry="5" fill="#150a1a"/><path d="M-1.6 8.6l.4 2.4M1.6 8.6l-.4 2.4" stroke="#150a1a" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="-2" cy="3" r="1.1" fill="#ff5a3c"/><circle cx="2" cy="3" r="1.1" fill="#ff5a3c"/><circle cx="-3.7" cy="4.7" r=".7" fill="#ff5a3c"/><circle cx="3.7" cy="4.7" r=".7" fill="#ff5a3c"/></svg>`,
  cat: `<svg viewBox="0 0 90 70" width="95" height="74"><g fill="#160c1c"><path d="M14 31 8 2l25 13ZM76 31l6-29-25 13Z"/>
    <path d="M45 12c-17 0-29 8-33 20-2 8 0 18 4 24l-2 14h62l-2-14c4-6 6-16 4-24-4-12-16-20-33-20Z"/></g>
    <path d="M14 23 11 8l13 8ZM76 23l3-15-13 8Z" fill="#3a2244" opacity=".85"/>
    <circle cx="30" cy="38" r="13" fill="#d4f25a" opacity=".22"/><circle cx="60" cy="38" r="13" fill="#d4f25a" opacity=".22"/>
    <g class="eye"><ellipse cx="30" cy="38" rx="8" ry="7" fill="#d4f25a"/><ellipse cx="60" cy="38" rx="8" ry="7" fill="#d4f25a"/>
    <ellipse cx="30" cy="38" rx="2" ry="6" fill="#0d0710"/><ellipse cx="60" cy="38" rx="2" ry="6" fill="#0d0710"/><circle cx="32.5" cy="35" r="1.4" fill="#fff" opacity=".8"/><circle cx="62.5" cy="35" r="1.4" fill="#fff" opacity=".8"/></g>
    <path d="M42 47h6l-3 3Z" fill="#c27a9a"/><path d="M45 50q-2.5 3-6 1.5M45 50q2.5 3 6 1.5" stroke="#6a4a7a" stroke-width="1.1" fill="none" stroke-linecap="round"/>
    <g stroke="#e8dff0" stroke-width=".8" opacity=".35"><path d="M36 50 16 47M36 53 17 56M54 50l20-3M54 53l19 3"/></g>
    <g fill="#1f1228"><ellipse cx="24" cy="64" rx="10" ry="6"/><ellipse cx="66" cy="64" rx="10" ry="6"/></g>
    <path d="M20 61v4M24 60v5M28 61v4M62 61v4M66 60v5M70 61v4" stroke="#3a2748" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  // új figurák: denevér (rajban), holló, csontváz, bagoly, zombikéz, koponya – mind sötét sziluett / holdfény-szegély, csak transform / opacity animálódik
  bat: `<svg viewBox="0 0 64 32" width="100" height="50"><g fill="#120818">
    <g class="wl" style="transform-origin:27px 15px"><path d="M27 15C22 6 14 2 2 4c3 4 4 7 3 11 4-1 7 0 9 3 3-2 6-2 9 0Z"/></g>
    <g class="wr" style="transform-origin:37px 15px"><path d="M37 15c5-9 13-13 25-11-3 4-4 7-3 11-4-1-7 0-9 3-3-2-6-2-9 0Z"/></g>
    <ellipse cx="32" cy="16" rx="6" ry="8"/><path d="M27 9l1-6 4 4h0l4-4 1 6Z"/></g>
    <circle cx="30" cy="13" r="1.1" fill="#ff6a4a"/><circle cx="34" cy="13" r="1.1" fill="#ff6a4a"/></svg>`,
  // holló: repülő póz (.rf: áramvonalas test, vastag csőr, ék alakú farok, ujjas szárnyvég – a szárny a vállból csap, scaleY-nal fordul át a
  // test alá) és ülő póz (.rs: felegyenesedett, behúzott szárny, láb) – a run() vált köztük leszálláskor / felszálláskor
  raven: `<svg viewBox="0 0 130 80" width="110" height="68" overflow="visible">
    <g class="rf"><g class="wg2" style="transform-origin:60px 37px"><path fill="#2a1a33" d="M53 37C56 28 62 19 71 12c4-3 8-5 12-6l-1 5 6-3-2 5 6-2-3 5 6-1-5 5c-7 7-14 13-20 19Z"/></g>
    <g fill="#0e0712"><path d="M26 33c8-3 20-2 32 0 14 2 27 3 39 5v7c-12 2-25 3-39 3-12 0-24-2-31-4Z"/><ellipse cx="27" cy="38" rx="9" ry="7"/>
    <path d="M19 35c-5 0-10 2-14 4.5 5 1 10 1.5 15 2.5Z"/><path d="M95 38l19-2c6 1 10 4 12 6-2 2-6 5-12 6l-19-3Z"/>
    <g class="wg" style="transform-origin:58px 37px"><path d="M50 37C52 27 58 17 68 9c4-3 8-5 12-6l-1 5 6-3-2 5 6-2-3 5 6-1-5 5c-7 7-15 14-21 21Z"/></g></g>
    <circle cx="24.5" cy="36" r="1.3" fill="#f4e8ff"/></g>
    <g class="rs" style="opacity:0"><g fill="#0e0712"><path d="M74 42l26 15-4 6-28-13Z"/>
    <path d="M40 20c-6 8-6 20 0 28 6 6 16 7 24 4 8-3 14-8 16-14-2-8-10-16-20-20-8-3-16-2-20 2Z"/><ellipse cx="40" cy="15" rx="8.5" ry="7.5"/>
    <path d="M33 12c-5 0-10 2-14 4.5 5 1 9 1.5 15 2.5Z"/></g>
    <path fill="#21152b" d="M50 22c12 0 24 8 30 18l4 8c-8 2-18-2-26-8-4-6-7-12-8-18Z"/>
    <path d="M52 52l-1 5M58 52v5M47 57h8M54 57h8" stroke="#0e0712" stroke-width="2.2" stroke-linecap="round" fill="none"/>
    <circle cx="37.5" cy="13" r="1.3" fill="#f4e8ff"/></g></svg>`,
  skeleton: `<svg viewBox="0 0 110 150" width="110" height="150"><g fill="#ece6f3" fill-opacity=".93">
    <path d="M55 6C38 6 27 18 27 34c0 10 5 17 12 21v7h32v-7c7-4 12-11 12-21C83 18 72 6 55 6Z"/>
    <path d="M42 63h26v5c0 3-2 4-4 4H46c-2 0-4-1-4-4Z"/><rect x="51" y="74" width="8" height="5" rx="2"/>
    <path d="M40 128c0-6 8-8 15-6 7-2 15 0 15 6s-8 10-15 8c-7 2-15-2-15-8Z"/></g>
    <g stroke="#ece6f3" stroke-opacity=".93" stroke-linecap="round" fill="none"><path d="M55 80v42" stroke-width="5"/>
    <path d="M55 87c-10 0-17 3-18 9M55 87c10 0 17 3 18 9M55 96c-9 0-15 3-16 8M55 96c9 0 15 3 16 8M55 105c-8 0-13 2-14 7M55 105c8 0 13 2 14 7M55 114c-6 0-10 2-11 5M55 114c6 0 10 2 11 5" stroke-width="4"/>
    <path d="M37 86 30 106l-5 18M47 136v14M63 136v14" stroke-width="5.5"/><path d="M25 124l-3 6M25 124l1 7M25 124l4 5" stroke-width="2.4"/></g>
    <circle cx="30" cy="106" r="3.4" fill="#ece6f3"/>
    <g class="arm" style="transform-origin:73px 87px"><g stroke="#ece6f3" stroke-opacity=".93" stroke-linecap="round" fill="none"><path d="M73 87 84 66l8-24" stroke-width="5.5"/>
      <path d="M93 38l-4-9M94 37l0-10M96 38l4-8M97 40l7-4" stroke-width="2.6"/></g><circle cx="84" cy="66" r="3.4" fill="#ece6f3"/><circle cx="93" cy="39" r="4" fill="#ece6f3"/></g>
    <g fill="#2a1838"><ellipse cx="44" cy="35" rx="7" ry="8"/><ellipse cx="66" cy="35" rx="7" ry="8"/><path d="M52 44l3 8 3-8Z"/></g>
    <g stroke="#2a1838" stroke-width="1.3"><path d="M46 58v6M50 58v6M55 58v6M60 58v6M64 58v6"/></g>
    <circle cx="44" cy="36" r="2.2" fill="#b89cff"/><circle cx="66" cy="36" r="2.2" fill="#b89cff"/></svg>`,
  owl: `<svg viewBox="0 0 80 100" width="76" height="95"><path d="M40 30c-18 0-28 16-28 34 0 20 12 32 28 32s28-12 28-32c0-18-10-34-28-34Z" fill="#1a0f24"/>
    <path d="M14 52c-6 12-4 30 6 40 2-14 2-28-2-40ZM66 52c6 12 4 30-6 40-2-14-2-28 2-40Z" fill="#241530"/>
    <ellipse cx="40" cy="74" rx="16" ry="18" fill="#2c1c3a"/>
    <path d="M31 66l3 3 3-3M43 66l3 3 3-3M37 73l3 3 3-3M30 80l3 3 3-3M44 80l3 3 3-3M37 87l3 3 3-3" stroke="#4a3460" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <path d="M2 97h76" stroke="#2a1a1a" stroke-width="5" stroke-linecap="round"/>
    <path d="M30 92l1.5 4M33 92v4.5M36 92l-1.5 4M44 92l1.5 4M47 92v4.5M50 92l-1.5 4" stroke="#e8a15a" stroke-width="1.6" stroke-linecap="round"/>
    <g class="head" style="transform-origin:40px 40px"><path d="M40 14c-16 0-26 10-26 24 0 12 10 20 26 20s26-8 26-20c0-14-10-24-26-24Z" fill="#241530"/>
      <path d="M18 24 12 5l16 13ZM62 24l6-19-16 13Z" fill="#241530"/>
      <circle cx="29" cy="38" r="11" fill="#34224a"/><circle cx="51" cy="38" r="11" fill="#34224a"/>
      <circle cx="29" cy="38" r="10" fill="#ffd25a" opacity=".22"/><circle cx="51" cy="38" r="10" fill="#ffd25a" opacity=".22"/>
      <g class="eye" style="transform-origin:40px 38px"><circle cx="29" cy="38" r="7" fill="#ffd25a"/><circle cx="51" cy="38" r="7" fill="#ffd25a"/>
        <circle cx="29" cy="38" r="3.4" fill="#140a1a"/><circle cx="51" cy="38" r="3.4" fill="#140a1a"/><circle cx="31" cy="36" r="1.3" fill="#fff" opacity=".85"/><circle cx="53" cy="36" r="1.3" fill="#fff" opacity=".85"/></g>
      <path d="M37 45l3 7 3-7Z" fill="#e8a15a"/></g></svg>`,
  hand: `<svg viewBox="0 0 70 110" width="70" height="110"><g fill="#7a9a55">
    <path d="M20 110V80c-2-12 0-22 4-30h28c4 8 4 20 0 30v30Z"/>
    <g class="f" style="transform-origin:26px 50px"><path d="M22 52c-1-12-1-22 1-32 1-4 7-4 8 0 1 10 0 22 0 32Z"/><path d="M23.6 21c1-3 5-3 6 0l-.4 3h-5.2Z" fill="#3f5e28"/><path d="M23 37h7" stroke="#55743a" stroke-width="1.2"/></g>
    <g class="f" style="transform-origin:36px 50px"><path d="M31 52c0-14 1-28 2-40 1-4 7-4 8 0 1 12 0 26-1 40Z"/><path d="M33.4 13c1-3 6-3 7 0l-.4 3h-6.2Z" fill="#3f5e28"/><path d="M32 33h8" stroke="#55743a" stroke-width="1.2"/></g>
    <g class="f" style="transform-origin:45px 50px"><path d="M40 52c0-12 1-24 2-34 1-4 6-4 7 0 1 10 0 22-1 34Z"/><path d="M42.3 19c1-3 5-3 6 0l-.3 3h-5.4Z" fill="#3f5e28"/><path d="M41 36h7" stroke="#55743a" stroke-width="1.2"/></g>
    <g class="f" style="transform-origin:52px 54px"><path d="M48 54c0-8 1-16 2-24 1-3 5-3 6 0 1 8-1 18-3 26Z"/><path d="M50.3 30.5c1-2.5 4-2.5 5 0l-.3 2.5h-4.4Z" fill="#3f5e28"/></g>
    <g class="f" style="transform-origin:22px 70px"><path d="M22 74c-6-4-12-10-16-16-2-3 1-7 4-5 5 4 10 8 15 11Z"/></g></g>
    <path d="M26 66h20M25 78h22" stroke="#55743a" stroke-width="1.4" opacity=".7"/>
    <path d="M16 110V88l4 4 4-5 5 4 4-4 5 5 4-4 5 3 3-4 4 4v17Z" fill="#4a3a52"/></svg>`,
  skull: `<svg viewBox="0 0 70 84" width="66" height="79"><path d="M35 4C18 4 7 16 7 32c0 10 5 18 12 23v14h32V55c7-5 12-13 12-23C63 16 52 4 35 4Z" fill="#efe9f6" fill-opacity=".94"/>
    <rect x="24" y="66" width="22" height="14" rx="3" fill="#e1d9ea"/>
    <g stroke="#2a1838" stroke-width="1.4"><path d="M27 56v12M32 56v12M37 56v12M42 56v12M27 70v10M32 70v10M37 70v10M42 70v10"/></g>
    <g fill="#2a1838"><ellipse cx="24" cy="34" rx="8" ry="9"/><ellipse cx="46" cy="34" rx="8" ry="9"/><path d="M32 43l3 9 3-9Z"/></g>
    <g class="ey"><circle cx="24" cy="35" r="3" fill="#b89cff"/><circle cx="46" cy="35" r="3" fill="#b89cff"/></g></svg>`,
};
// pálya: a figura helye (a kép %-ában) és animációja; dark: true → csak alkonyattól hajnalig (jelenleg egyiknél sincs, mind mindig jöhet) Zónák (falitablet, 1024 × 1638): bal sáv
// (x < 14 %, a fák előtt) – szellem, denevérraj, csontváz, bagoly, koponya; az óra mellett és alatt – boszorkány, holló;
//   jobb szélső kis tök (x ≈ 92 %, teteje ≈ 89 %) – macska, zombikéz; bal szélső kis tök (x ≈ 6 %, teteje ≈ 87 %) – koponya. Az infóoszlop (jobb felső negyed) mögé egyik sem megy.
export const FIGURES = {
  ghost: { run(fx, W, H) {
    const right = Math.random() < .5, y = H * (right ? .58 + Math.random() * .08 : .5 + Math.random() * .1);
    const el = fx.add("ghost", right ? `right:0;top:${y}px` : `left:0;top:${y}px`);
    el.style.filter = "drop-shadow(0 0 14px rgba(220,210,255,.55))";
    // azonos szerkezetű transzformációk (translateX rotate translateY), hogy elemenként interpolálódjanak
    const s = right ? 1 : -1, k = (x, r, y) => ({ transform: `translateX(${s * x}%) rotate(${-s * r}deg) translateY(${y}px)` });
    // 15 mp alatt halad át, majd 18 mp-ig tovább lebeg kint (két hullámzás)
    return el.animate([k(100, 0, 0), { ...k(34, 12, 0), offset: .1 }, { ...k(34, 9, -8), offset: .3 }, { ...k(34, 13, 6), offset: .5 }, { ...k(34, 9, -6), offset: .7 },
      { ...k(34, 10, 0), offset: .9 }, k(100, 0, 0)], { duration: 18000, easing: "ease-in-out" });
  } },
  witch: { run(fx, W, H) {
    // balról be, ívben a ház fölött felfelé ki – az infóoszlop (jobb oldal) mögé nem megy
    const el = fx.add("witch", "left:0;top:0"), y0 = H * (.2 + Math.random() * .04);
    el.style.filter = "drop-shadow(0 0 2px rgba(235,228,255,.95)) drop-shadow(0 0 16px rgba(195,175,255,.55))"; // holdfény-szegély (sötét égen is jól látszik)
    const pt = (x, y, r) => ({ transform: `translate(${x}px, ${y}px) rotate(${r}deg)` });
    return el.animate([pt(-200, y0, 4), pt(W * .2, y0 - H * .04, -2), pt(W * .4, y0 - H * .08, -8), pt(W * .55, y0 - H * .15, -16), pt(W * .62, -160, -24)],
      { duration: 24000, easing: "linear" }); // 24 mp alatt, lassan repül át
  } },
  spider: { run(fx, W, H) {
    const x = W * (.5 + Math.random() * .1) - 24 /* kétszeres méret (88 × 76), nagyobb*/, d = H * (.1 + Math.random() * .05);
    const el = fx.add("spider", `left:${x}px;top:0;width:88px;height:${d + 76}px;transform-origin:44px 0`);
    el.innerHTML = `<i style="position:absolute;left:43.5px;top:0;width:1px;height:${d + 16}px;background:rgba(235,230,245,.55);transform-origin:top;transform:scaleY(0)"></i>` +
      `<b style="position:absolute;left:0;top:0;display:block;transform:translateY(-76px)">${FIGURE_SVGS.spider}</b>`;
    const th = el.firstChild, sp = el.lastChild, T = 18000; // 16 mp alatt jön elő, 18 mp-ig tovább lóg lent
    sp.style.filter = "drop-shadow(0 0 2px rgba(225,215,255,.8))";
    th.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)", offset: .15 }, { transform: "scaleY(1)", offset: .82 }, { transform: "scaleY(0)" }], { duration: T, easing: "ease-in-out" });
    sp.animate([{ transform: "translateY(-76px)" }, { transform: `translateY(${d}px)`, offset: .15 }, { transform: `translateY(${d}px)`, offset: .82 }, { transform: "translateY(-76px)" }], { duration: T, easing: "ease-in-out" });
    return el.animate([{ transform: "rotate(0)" }, { transform: "rotate(0)", offset: .15 }, { transform: "rotate(-5deg)", offset: .3 }, { transform: "rotate(4deg)", offset: .45 },
      { transform: "rotate(-3deg)", offset: .6 }, { transform: "rotate(2deg)", offset: .72 }, { transform: "rotate(0)", offset: .82 }, { transform: "rotate(0)" }], { duration: T, easing: "ease-in-out" });
  } },
  cat: { run(fx, W, H) {
    // a jobb szélső kis tök mögül (közepe a kép 92%-án, teteje ~89%-án – a dokk fölött; a többi tököt a ház jelölői takarják):
    // a doboz alja a tök tetejénél vág, így mögüle bukkan elő méret: 95 px – a kis tök (~145 px) szélességének kb. 65%-a, hogy
    // arányos legyen
    const x = W * .922 - 47.5, top = H * .892 - 82;
    const box = fx.add("", `left:${x}px;top:${top}px;width:95px;height:82px;clip-path:inset(-40px -40px 0 -40px)`); // csak alul vág (a tök teteje), a fénykör oldalt és fent kilóghat
    box.innerHTML = `<b style="display:block;margin-top:8px;transform:translateY(100%)">${FIGURE_SVGS.cat}</b>`;
    const c = box.firstChild, eyes = c.querySelector(".eye");
    c.style.filter = "drop-shadow(0 0 2px rgba(235,228,255,.9)) drop-shadow(0 0 12px rgba(195,175,255,.5))"; // holdfény-szegély
    eyes.style.transformOrigin = "45px 38px"; // a viewBox koordinátáiban (a méretezéstől független)
    // 15 mp alatt jön elő, 18 mp-ig tovább kukucskál (háromszor pislog)
    const T = 18000, blink = (o) => [{ transform: "scaleY(1)", offset: o }, { transform: "scaleY(.1)", offset: o + .015 }, { transform: "scaleY(1)", offset: o + .03 }];
    eyes.animate([{ transform: "scaleY(1)" }, ...blink(.25), ...blink(.5), ...blink(.72), { transform: "scaleY(1)" }], { duration: T });
    c.animate([{ transform: "translateY(100%)" }, { transform: "translateY(8%)", offset: .1 }, { transform: "translateY(3%)", offset: .3 }, { transform: "translateY(8%)", offset: .5 },
      { transform: "translateY(3%)", offset: .7 }, { transform: "translateY(8%)", offset: .9 }, { transform: "translateY(100%)" }], { duration: T, easing: "ease-in-out" });
    return box.animate([{ opacity: 1 }, { opacity: 1 }], { duration: T });
  } },
  // ---- új figurák ----
  bats: { run(fx, W, H) {
    // denevérraj (4 db): a bal sáv aljáról csapkodva fel, az óra alatt balra ki (a ház fölé, az infóoszlop felé nem megy)
    const box = fx.add("", `left:0;top:0;width:${W * .2}px;height:180px`), T = 18000;
    const P = [[0, 0, 1], [76, 54, .8], [150, 16, .9], [96, 120, .7]]; // eltolás és méret rajtagonként (a bal sáv ~130 px; ami kilóg, a ház mögé kerül)
    box.innerHTML = P.map(([x, y, s]) => `<b style="position:absolute;left:${x}px;top:${y}px;display:block;transform:scale(${s})">${FIGURE_SVGS.bat}</b>`).join("");
    box.style.filter = "drop-shadow(0 0 3px rgba(225,215,255,.9)) drop-shadow(0 0 10px rgba(195,175,255,.4))";
    [...box.children].forEach((b, i) => {
      const flap = 260 + i * 40, d = -i * 90;
      b.querySelector(".wl").animate([{ transform: "rotate(28deg)" }, { transform: "rotate(-26deg)" }, { transform: "rotate(28deg)" }], { duration: flap, iterations: Infinity, delay: d, easing: "ease-in-out" });
      b.querySelector(".wr").animate([{ transform: "rotate(-28deg)" }, { transform: "rotate(26deg)" }, { transform: "rotate(-28deg)" }], { duration: flap, iterations: Infinity, delay: d, easing: "ease-in-out" });
      // enyhe egyéni hullámzás, hogy ne egy tömbként mozogjanak
      const s = P[i][2];
      b.animate([{ transform: `scale(${s}) translateY(0)` }, { transform: `scale(${s}) translateY(${-6 - i * 3}px)` }, { transform: `scale(${s}) translateY(0)` }], { duration: 1100 + i * 230, iterations: Infinity, easing: "ease-in-out" });
    });
    const pt = (x, y) => ({ transform: `translate(${x}px, ${y}px)` });
    return box.animate([pt(-W * .2, H * .78), { ...pt(-W * .04, H * .62), offset: .2 }, { ...pt(-W * .01, H * .45), offset: .45 }, { ...pt(-W * .04, H * .3), offset: .7 },
      { ...pt(W * .03, H * .17), offset: .88 }, pt(-W * .24, H * .1)], { duration: T, easing: "ease-in-out" });
  } },
  raven: { run(fx, W, H) {
    // holló: az óra és az infóoszlop közti sávban fentről siklik be, leszáll a tetőgerincre (Belül nézet: x ≈ 43 %, y ≈ 16 %; a háttér a ház mögött
    // van, így a gerinc mögül látszik ki – mintha rajta ülne), ~6 mp-ig megül, aztán az óra alatt, a bal tetőlejtő fölött kirepül
    const el = fx.add("raven", "left:0;top:0"), T = 18000, w = el.querySelector(".wg"), w2 = el.querySelector(".wg2"), rf = el.querySelector(".rf"), rs = el.querySelector(".rs");
    el.style.filter = "drop-shadow(0 0 2px rgba(235,228,255,.9)) drop-shadow(0 0 12px rgba(195,175,255,.45))";
    // szárnycsapás: fent → (rövidülve) → a test alatt; a túlsó szárny kisebb kitéréssel
    const flap = (d, it) => { w.animate([{ transform: "scaleY(1)" }, { transform: "scaleY(-.85)" }, { transform: "scaleY(1)" }], { duration: 560, iterations: it, delay: d, easing: "ease-in-out" });
      w2.animate([{ transform: "scaleY(.9)" }, { transform: "scaleY(-.6)" }, { transform: "scaleY(.9)" }], { duration: 560, iterations: it, delay: d, easing: "ease-in-out" }); };
    flap(0, 9); // érkezés (~5 mp)
    // leszálláskor (5 mp) az ülő pózra vált, felszálláskor (T × .62) vissza (a később indított animáció felülírja a
    // korábbit)
    const swap = (a, b, d) => { a.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: d, fill: "forwards" }); b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: d, fill: "forwards" }); };
    swap(rf, rs, 4960); swap(rs, rf, T * .62);
    flap(T * .62, Infinity); // felszállás
    const rx = W * .427 - 52 + (Math.random() - .5) * 16, ry = H * .1715 - 48, /* a gerinc a mostani elrendezésben 17,15 %-on; az ülő póz talpa a doboz 48. képpontján*/ x0 = W * (.58 + Math.random() * .06);
    const pt = (x, y, r) => ({ transform: `translate(${x}px, ${y}px) rotate(${r}deg)` });
    return el.animate([pt(x0, -90, 14), { ...pt(x0 - W * .07, H * .05, 8), offset: .14 }, { ...pt(rx, ry, 0), offset: .28 }, { ...pt(rx, ry + 4, 0), offset: .31 },
      { ...pt(rx, ry, 0), offset: .4 }, { ...pt(rx, ry - 3, 0), offset: .44 }, { ...pt(rx, ry, 0), offset: .48 }, { ...pt(rx, ry, 0), offset: .62 }, { ...pt(rx - 10, ry - 16, -4), offset: .66 },
      { ...pt(W * .22, ry - H * .02, -8), offset: .82 }, pt(-150, ry + H * .02, -10)], { duration: T, easing: "linear" });
  } },
  skeleton: { run(fx, W, H) {
    // csontváz: a bal szélen bekukucskál (a szellem sávja fölött), integet, visszahúzódik
    const el = fx.add("skeleton", `left:0;top:${H * (.36 + Math.random() * .06)}px`), T = 18000, arm = el.querySelector(".arm");
    el.style.filter = "drop-shadow(0 0 3px rgba(235,228,255,.9)) drop-shadow(0 0 14px rgba(195,175,255,.5))";
    arm.animate([{ transform: "rotate(0)" }, { transform: "rotate(0)", offset: .18 }, { transform: "rotate(-28deg)", offset: .3 }, { transform: "rotate(14deg)", offset: .4 },
      { transform: "rotate(-28deg)", offset: .5 }, { transform: "rotate(14deg)", offset: .6 }, { transform: "rotate(-24deg)", offset: .7 }, { transform: "rotate(0)", offset: .82 }, { transform: "rotate(0)" }],
      { duration: T, easing: "ease-in-out" });
    const k = (x, r) => ({ transform: `translateX(${x}%) rotate(${r}deg)` });
    return el.animate([k(-100, 0), { ...k(-28, 6), offset: .12 }, { ...k(-22, 4), offset: .3 }, { ...k(-26, 7), offset: .5 }, { ...k(-22, 4), offset: .7 }, { ...k(-28, 6), offset: .86 }, k(-100, 0)],
      { duration: T, easing: "ease-in-out" });
  } },
  owl: { run(fx, W, H) {
    // bagoly: a bal sáv fáinál (a szellem alatt) előtűnik, pislog, forgatja a fejét, aztán balra fel elrepül
    const el = fx.add("owl", `left:${W * .02}px;top:${H * (.66 + Math.random() * .05)}px;opacity:0`), T = 18000;
    const head = el.querySelector(".head"), eye = el.querySelector(".eye");
    el.style.filter = "drop-shadow(0 0 2px rgba(235,228,255,.9)) drop-shadow(0 0 12px rgba(195,175,255,.45))";
    const blink = (o) => [{ transform: "scaleY(1)", offset: o }, { transform: "scaleY(.08)", offset: o + .012 }, { transform: "scaleY(1)", offset: o + .024 }];
    eye.animate([{ transform: "scaleY(1)" }, ...blink(.2), ...blink(.42), ...blink(.47), ...blink(.68), { transform: "scaleY(1)" }], { duration: T });
    head.animate([{ transform: "rotate(0)" }, { transform: "rotate(0)", offset: .25 }, { transform: "rotate(-14deg)", offset: .32 }, { transform: "rotate(-14deg)", offset: .5 },
      { transform: "rotate(12deg)", offset: .58 }, { transform: "rotate(12deg)", offset: .72 }, { transform: "rotate(0)", offset: .8 }, { transform: "rotate(0)" }], { duration: T, easing: "ease-in-out" });
    const k = (x, y, s, o) => ({ transform: `translate(${x}px, ${y}px) scale(${s})`, opacity: o });
    return el.animate([k(0, 0, 1, 0), { ...k(0, 0, 1, 1), offset: .08 }, { ...k(0, 0, 1, 1), offset: .84 }, { ...k(-30, -H * .08, .9, 1), offset: .9 }, k(-200, -H * .3, .7, 0)],
      { duration: T, easing: "ease-in-out" });
  } },
  hand: { run(fx, W, H) {
    // zombikéz: a jobb szélső kis tök mögül (ahol a macska) nyúlik fel, az ujjai mocorognak, aztán visszasüllyed
    const x = W * .915 - 35 + (Math.random() - .5) * 30, top = H * .892 - 110;
    const box = fx.add("", `left:${x}px;top:${top}px;width:70px;height:110px;clip-path:inset(-40px -40px 0 -40px)`);
    box.innerHTML = `<b style="display:block;transform:translateY(100%)">${FIGURE_SVGS.hand}</b>`;
    const h = box.firstChild, T = 18000;
    h.style.filter = "drop-shadow(0 0 2px rgba(220,255,200,.8)) drop-shadow(0 0 12px rgba(150,230,120,.4))";
    h.querySelectorAll(".f").forEach((f, i) => {
      const a = i === 4 ? 10 : 16;
      f.animate([{ transform: "rotate(0)" }, { transform: `rotate(${-a}deg)` }, { transform: "rotate(0)" }, { transform: `rotate(${a * .5}deg)` }, { transform: "rotate(0)" }],
        { duration: 1300 + i * 170, iterations: Infinity, delay: i * 120, easing: "ease-in-out" });
    });
    // legfeljebb ~70 px látszik belőle (ujjak + tenyér): a ház alapja (y ≈ 85 %) fölé nem nyúlik
    h.animate([{ transform: "translateY(100%)" }, { transform: "translateY(42%)", offset: .14 }, { transform: "translateY(36%)", offset: .3 }, { transform: "translateY(44%)", offset: .5 },
      { transform: "translateY(34%)", offset: .66 }, { transform: "translateY(42%)", offset: .84 }, { transform: "translateY(100%)" }], { duration: T, easing: "ease-in-out" });
    return box.animate([{ opacity: 1 }, { opacity: 1 }], { duration: T });
  } },
  skull: { run(fx, W, H) {
    // koponya: a bal szélső kis tök mögül (közepe ~6 %, teteje ~87 %) bukkan elő, majd a bal sávon lebegve felúszik és elhalványul
    const x = W * .063 - 33, top = H * .872 - 79;
    const box = fx.add("", `left:${x}px;top:${top}px;width:66px;height:79px;clip-path:inset(-${H}px -60px 0 -60px)`); // alul a tök tetejénél vág, fölfelé szabad
    box.innerHTML = `<b style="display:block;transform:translateY(100%)">${FIGURE_SVGS.skull}</b>`;
    const s = box.firstChild, T = 18000;
    s.style.filter = "drop-shadow(0 0 3px rgba(235,228,255,.9)) drop-shadow(0 0 16px rgba(184,156,255,.55))";
    s.querySelector(".ey").animate([{ opacity: 1 }, { opacity: .2 }, { opacity: 1 }], { duration: 1400, iterations: Infinity, easing: "ease-in-out" }); // lüktető szem
    const k = (x, y, r, o) => ({ transform: `translate(${x}px, ${y}%) rotate(${r}deg)`, opacity: o });
    return s.animate([k(0, 100, 0, 1), { ...k(0, 10, 0, 1), offset: .12 }, { ...k(0, 4, -4, 1), offset: .22 }, { ...k(14, -120, 6, 1), offset: .38 }, { ...k(-10, -260, -6, 1), offset: .54 },
      { ...k(16, -400, 5, .9), offset: .7 }, { ...k(-8, -540, -4, .6), offset: .86 }, k(6, -660, 0, 0)], { duration: T, easing: "ease-in-out" });
  } },
};
