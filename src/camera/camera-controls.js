// =====================================================================================================================
// camera-controls – a kamera élőképének közös vezérlői: Hang / Beszéd gombok és a hozzájuk tartozó állapotkezelés. A kamera-ablak
// (haz-render-card), a teljes képernyő és a kapucsengő-kártya (house-doorbell-card) ugyanezt használja.
// =====================================================================================================================
import { camReady } from "../common/data.js";

// megjött-e már valódi kép az élőkép-elemben. house-camera: a videó mérete ismert és van megjeleníthető kocka (MJPEG-nél a
// poszterkép) – a „betöltött” videó (readyState ≥ 2) önmagában kevés, a csak hangot hozó vagy dekódolhatatlan (H.265) adat is ilyen; más kártya
// (picture-entity – a HA élőképe vagy állóképe): a camReady vizsgálat. A pillanatkép addig marad (15 mp után sem tűnik el kép nélkül).
export const camHasFrame = (el) => (el?.tagName === "HOUSE-CAMERA" ? (el.video?.videoWidth > 0 && el.video.readyState >= 2) || el.liveMode === "mjpeg" : !!el && camReady(el));

// a mikrofon nem indítható ezen a lapon (nem biztonságos – http:// – cím, vagy a böngésző nem tudja): az ok szövege, különben null
export const talkBlockedReason = () => (navigator.mediaDevices?.getUserMedia && "RTCPeerConnection" in window ? null
  : location.protocol !== "https:" && location.hostname !== "localhost" ? "mikrofonhoz HTTPS kell (nem biztonságos cím)" : "ez a böngésző nem tud mikrofont");

export const camControlsHtml = (c, cls, labels = true) => {
  const lb = (t) => (labels ? `<span>${t}</span>` : "");
  return `<button class="${cls} snd" data-snd title="A kamera hangja"><ha-icon icon="mdi:volume-off"></ha-icon>${lb("Hang")}</button>` +
    (c.frigate && c.talk !== false ? `<button class="${cls} tlk" data-talk title="Beszéd a kamera hangszóróján"><ha-icon icon="mdi:microphone-outline"></ha-icon>${lb("Beszéd")}</button>` : "");
};

// root: a gombok tárolója; card(): a mostani élőkép-elem (minőségváltáskor új); setHs(szöveg, hiba?): állapotfelirat; evRoot: az elem
// eseményeit (house-camera-mode, -talk, -error) itt fogjuk (a gombcsoport a kép testvére, nem őse). Visszaad: sync()
export const bindCamControls = (root, card, setHs, evRoot = root, soundKey = "haz-render-card:camsound") => {
  const snd = root.querySelector("[data-snd]"), tlk = root.querySelector("[data-talk]");
  // nem house-camera élőképnél (a HA élőképe) a Hang gomb a kártya <video> elemét némítja / hangosítja
  // A videó a kártya betöltése után jelenik meg, ezért a gomb nem tilt le előre: koppintáskor keresi meg.
  const vidOf = (el, d = 0) => {
    if (!el || d > 4) return null;
    if (el.localName === "video") return el;
    if (el.video?.localName === "video") return el.video;
    for (const root of [el.shadowRoot, el]) { if (!root) continue; const v = root.querySelector?.("video"); if (v) return v; for (const c of root.querySelectorAll?.("*") || []) if (c.shadowRoot) { const x = vidOf(c, d + 1); if (x) return x; } }
    return null;
  };
  // ha a mikrofon nem indítható (nem biztonságos cím), a Beszéd gomb tiltottnak látszik (áthúzott mikrofon, halvány), de koppintható
  // marad: koppintásra pirossal kiírja az okát (a „kapcsolódás a mikrofonnal…” ne írja felül azonnal a hibát)
  const blocked = talkBlockedReason();
  const sync = () => {
    const el = card(), nu = el?.tagName === "HOUSE-CAMERA", v = !nu && el ? vidOf(el) : null, sOn = nu ? el.sound : !!v && !v.muted;
    if (snd) { snd.classList.toggle("on", sOn); snd.querySelector("ha-icon").setAttribute("icon", sOn ? "mdi:volume-high" : "mdi:volume-off"); snd.disabled = !el; }
    if (tlk) {
      tlk.classList.toggle("on", nu && el.talk);
      tlk.querySelector("ha-icon").setAttribute("icon", blocked ? "mdi:microphone-off" : nu && el.talk ? "mdi:microphone" : "mdi:microphone-outline");
      tlk.disabled = !nu;
      if (blocked) { tlk.style.opacity = ".35"; tlk.setAttribute("aria-disabled", "true"); tlk.title = `Beszéd – nem érhető el: ${blocked}`; }
    }
  };
  // a felirat a kép állapotából: élő (mód) | a kapcsolódás végleg sikertelennek látszik (piros, a következő képig) | kapcsolódás…
  const modeLbl = { webrtc: "WebRTC", mse: "MSE", hls: "HLS", mjpeg: "MJPEG" };
  const status = () => { const el = card(); return el?.liveMode ? [`élő · ${modeLbl[el.liveMode]}`, false] : el?.failed ? ["nem sikerült kapcsolódni", true] : ["kapcsolódás…", false]; };
  const live = () => status()[0];
  const showStatus = (suffix = "") => { const [t, err] = status(); setHs?.(`${t}${suffix}`, err); };
  root.addEventListener("click", (ev) => {
    const el = card();
    if (el && el.tagName !== "HOUSE-CAMERA" && ev.target.closest("[data-snd]")) {
      ev.stopPropagation();
      const v = vidOf(el);
      if (v) { v.muted = !v.muted; if (!v.muted) v.play?.()?.catch?.(() => {}); setHs?.(v.muted ? "élő" : "élő · hang be"); } else setHs?.("a kép még tölt – a hang utána kapcsolható");
      sync();
      return;
    }
    if (!el || el.tagName !== "HOUSE-CAMERA") return;
    if (ev.target.closest("[data-snd]")) {
      ev.stopPropagation();
      el.sound = !el.sound;
      try { localStorage.setItem(soundKey, el.sound ? "1" : "0"); } catch (e) { /* nem baj */ }
      sync();
    } else if (ev.target.closest("[data-talk]")) {
      ev.stopPropagation();
      const on = !el.talk;
      if (on && blocked) { // tiltott Beszéd gomb – csak a magyarázat
        console.warn("house-camera beszéd:", blocked);
        setHs?.(`beszéd nem indult: ${blocked}`, true); clearTimeout(root._errorTimer); root._errorTimer = setTimeout(() => showStatus(), 8000);
        return;
      }
      // előbb a felirat, utána a hívás – a setTalk egy azonnali hibát (pl. nincs mikrofon) szinkron jelez, ezt a
      // „kapcsolódás a mikrofonnal…” felülírná
      if (on) setHs?.("kapcsolódás a mikrofonnal…"); else showStatus();
      el.setTalk(on);
      clearTimeout(el._talkStopTimer);
      if (on) el._talkStopTimer = setTimeout(() => { if (el.talk) { el.setTalk(false); setHs?.("élő · a beszéd 2 perc után leállt"); sync(); } }, 120000); // biztonsági leállás
      sync();
    }
  });
  // a hibafelirat (house-camera-error) a következő valódi képig marad: az újrakapcsolódás képnélküli house-camera-mode eseménye
  // nem írja vissza „kapcsolódás…”-ra (status: a house-camera failed jelzője)
  evRoot.addEventListener("house-camera-mode", () => { const el = card(); showStatus(el?.talk ? " · beszéd" : ""); sync(); });
  evRoot.addEventListener("house-camera-talk", (ev) => {
    // hiba: pirossal, 8 mp-ig látszik, a konzolra is (a tableten a felirat könnyen elkerüli a figyelmet)
    if (!ev.detail.ok) { console.warn("house-camera beszéd:", ev.detail.reason); setHs?.(`beszéd nem indult: ${ev.detail.reason}`, true); clearTimeout(root._errorTimer); root._errorTimer = setTimeout(() => showStatus(), 8000); }
    else if (ev.detail.off) showStatus();
    else setHs?.(`${live()} · beszéd – a kamera hallja${ev.detail.ms != null ? ` (${ev.detail.ms} ms${ev.detail.warm ? ", előkészítve" : ""})` : ""}`);
    sync();
  });
  evRoot.addEventListener("house-camera-error", () => setHs?.("nem sikerült kapcsolódni", true));
  sync();
  return sync;
};

// koppintás-visszajelzés a gombokon (szoba-, Poros-, TV- és kameraablak, teljes képernyő, kapucsengő):
// fényhullám a gomb alakjában + az ikon a gomb értelme szerint mozdul. Csak transform / opacity (WAAPI), egyszeri; csökkentett mozgásnál semmi.
// A tárolónak a NU_TAP_CSS kell (a hullám rétege); a gomb legyen pozicionált (relative / absolute).
export const TAP_FX_CSS = `.rpl { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; }
  .rpl i { position: absolute; border-radius: 50%; background: radial-gradient(circle, rgba(255,255,255,.35), rgba(255,255,255,0) 65%); }
  /* PTZ: nyomva tartva az irány nyila az irányba úszik */
  .pb.hold[data-mv$="_fel"] ha-icon { animation: ptzNudgeUp .9s ease-in-out infinite; }
  .pb.hold[data-mv$="_le"] ha-icon { animation: ptzNudgeDown .9s ease-in-out infinite; }
  .pb.hold[data-mv$="_bal"] ha-icon { animation: ptzNudgeLeft .9s ease-in-out infinite; }
  .pb.hold[data-mv$="_jobb"] ha-icon { animation: ptzNudgeRight .9s ease-in-out infinite; }
  @keyframes ptzNudgeUp { 50% { transform: translateY(-4px); } } @keyframes ptzNudgeDown { 50% { transform: translateY(4px); } }
  @keyframes ptzNudgeLeft { 50% { transform: translateX(-4px); } } @keyframes ptzNudgeRight { 50% { transform: translateX(4px); } }
  @media (prefers-reduced-motion: reduce) { .pb.hold ha-icon { animation: none; } }`;

// a koppintás-hullám és az ikonmozdulat a közös animációs modulban él (nu-anim.js); innen a megszokott néven is elérhető
export { playIconFx, bindTapFx } from "../common/animations.js";
