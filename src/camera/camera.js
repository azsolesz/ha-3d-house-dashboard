// =====================================================================================================================
// house-camera – saját élőkép-elem a Frigate go2rtc-jéhez, az advanced-camera-card helyett a kamera-ablakban, a teljes
// képernyőn és a személyészlelés értesítésében. A go2rtc saját kliensére épül (video-rtc.js, néhány „helyi javítás”-sal): WebRTC / MSE /
// HLS / MJPEG, a legjobbat választja. Hang: a Reolink kamerák AAC hangot adnak, azt a WebRTC nem viszi, az MSE igen – ezért alapból
// „video,audio” a kért média; a Frigate go2rtc-jében minden kamerához van Opus-átkódolt forrás (`ffmpeg:<kamera>#audio=opus`),
// ezért a WebRTC a kamera hangját is viszi, és a kliens a WebRTC-t választja (fél mp alatt indul, kis késés); MSE csak tartalék. A hang némítva indul,
// a Hang gomb azonnal kapcsolja. Mikrofon (visszabeszélés): „Beszéd” alatt az elem egy külön, csak küldő WebRTC-kapcsolatot nyit ugyanarra a
// streamre (a kép nem kapcsolódik újra); a go2rtc akkor fogadja, ha a kamera forrásának van backchannelje – ha nincs, a house-camera-talk esemény
// ok: false-szal jön, és a felület kiírja. A mikrofonhoz HTTPS (biztonságos cím) és a böngésző mikrofon-engedélye kell.
// Útvonal: a Frigate-integráció proxyja, aláírt úttal (auth/sign_path, 6 óra, lejárat előtt újraírva):
//   /api/frigate/<példány>/go2rtc/ws/api/ws?src=<stream>   (Frigate 0.18: a proxy a /live/mse/api/ws-re megy tovább)
// Teszthez (HA nélkül) közvetlen go2rtc: url = "ws://<go2rtc>/api/ws?src=<stream>".
// Események: house-camera-ready { w, h, mode } (első képkocka), house-camera-mode { mode }, house-camera-talk { ok, reason }, house-camera-error { reason }.
// =====================================================================================================================
import { VideoRTC } from "./video-rtc.js";
import { hasWebSocket, defineElement, signPath } from "../common/ha-compat.js";

// Alapból CSAK WebRTC (kapucsengő); a kamera-ablak / teljes képernyő mode = "mse"-vel indul (~0,5–1 mp-cel
// hamarabb van kép), és a Beszéd gombra szakadás nélkül WebRTC-re vált (toWebRTC – kis késés a beszélgetéshez); a személyészlelés értesítése
// mode = "mse". Ha az MSE-t a böngésző nem tudja (pl. H.265): azonnal WebRTC. Ha 2 figyelő-próbára (~16 mp) sincs kép: tartalék (NUCAM_FALLBACK)
const DEFAULT_MODES = "webrtc";
const FALLBACK_MODES = "webrtc,mse,hls,mjpeg";

// holtsávos lejátszási sebesség MSE-n. A video-rtc minden hozzáfűzéskor `playbackRate = előre pufferelt másodpercek` (≈1 s cél),
// így a szállítás apró ingadozása látható gyorsulás / lassulás volt (fej nélküli Chromiumban mérve: 0,5–1,5×, a kaputelefon HD-képén
// 30 megtorpanás/perc; ezzel a szabállyal 0,5/perc és 0,95–1,00×). Szabály: 1,0, amíg 0,5–1,6 s van előre; fölötte 1,05 (3 s fölött 1,25),
// alatta 0,95 (0,25 s alatt 0,9); a gyorsítás / lassítás az 1 s-os célnál áll vissza 1,0-ra. A video-rtc.js oninit-je a videóelem
// playbackRate-beállítóját fogja el, amely a video-rtc-től a puffer hosszát kapja (más nem állítja: WebRTC-n és HLS-en nincs ilyen hívás).
export const playbackRateForBuffer = (gap, cur) => {
  if (gap > 3) return 1.25;
  if (gap > 1.6) return 1.05;
  if (gap < 0.25) return 0.9;
  if (gap < 0.5) return 0.95;
  if ((cur > 1 && gap > 1) || (cur < 1 && gap < 1)) return cur;
  return 1;
};
const NATIVE_PLAYBACK_RATE = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "playbackRate");

export class HouseCamera extends VideoRTC {
  constructor() {
    super();
    this.instance = "frigate";
    this.stream = "";
    this._url = "";
    this._sound = false;
    this._talk = false;
    this.media = "video,audio"; // kép + hang; a Frigate go2rtc-jében Opus-forrás van (ffmpeg:<kamera>#audio=opus), így a WebRTC viszi a hangot is – azonnal indul
    this.mode = DEFAULT_MODES;
    this.fit = "contain"; // a kép illesztése (object-fit); a szobára vetített szobakamera „cover”: a szoba körvonalára vágott kép kitöltse a szobát
    // a video-rtc a document-re tesz egy soha el nem távolított visibilitychange-figyelőt (minden példány örökre a memóriában
    // maradt: videó, 2 MiB MSE-puffer, AudioContext). Itt kikapcsoljuk, és saját, levehető figyelővel pótoljuk (connected/disconnectedCallback).
    this.visibilityCheck = false;
    this._onVisibility = () => { if (document.hidden) super.disconnectedCallback(); else if (this.isConnected) { super.connectedCallback(); this._start(); } };
  }

  set hass(h) { this._hass = h; this._start(); }
  get hass() { return this._hass; }
  // közvetlen go2rtc (teszt): beállítva azonnal kapcsolódik
  set url(v) { this._url = v || ""; this._start(); }
  get url() { return this._url; }

  // hang (a kamera hangja): a videóelem némítása – azonnali (a hang a WebRTC-n mindig jön, Opus)
  set sound(v) {
    this._sound = !!v;
    if (this.video) { this.video.muted = !this._sound; if (this._sound) this.play(); }
  }

  // újrakapcsolódás más médiával: mint a video-rtc ondisconnect-je, de a videó forrását hiba nélkül üríti (a src = "" error-eseményt dob, amire a
  // kliens a – már új – websocketet zárná le), és megvárja a régi websocket close-eseményét, mielőtt az újat nyitja
  _reconnect() {
    clearTimeout(this.reconnectTID); this.reconnectTID = 0;
    clearTimeout(this.disconnectTID); this.disconnectTID = 0;
    this.wsState = WebSocket.CLOSED;
    this.pcState = WebSocket.CLOSED;
    if (this.pc) { this.pc.getSenders().forEach((x) => x.track?.stop()); this.pc.close(); this.pc = null; }
    if (this.video) { this.video.srcObject = null; this.video.removeAttribute("src"); this.video.load(); }
    this.mseCodecs = "";
    this._emit("house-camera-mode", { mode: null });
    const old = this.ws;
    if (old && old.readyState !== WebSocket.CLOSED) { this.ws = null; old.addEventListener("close", () => this.onconnect(), { once: true }); old.close(); }
    else { this.ws = null; this.onconnect(); }
  }
  // ha a böngésző a hangos automatikus lejátszást letiltotta, a videó némítva megy – a gomb ezt mutassa (a kért beállítás, a _sound marad:
  // az első koppintás már felhasználói művelet (user gesture), azzal megszólal)
  get sound() { return this._sound && !this.video?.muted; }
  play() {
    const v = this.video;
    if (!v) return;
    v.play().catch(() => {
      if (v.muted) return;
      v.muted = true;
      this._emit("house-camera-mode", { mode: this.liveMode }); // a gombsor frissül (bindCamCtl sync)
      v.play().catch((e) => console.warn(e));
    });
  }
  get talk() { return this._talk; }
  // a kapcsolódás végleg sikertelennek látszik (a figyelő 3. próbája, ill. hibás aláírás) – a felirat ezt mutatja a következő
  // valódi képkockáig (az újrakapcsolódás house-camera-mode eseménye nem írja vissza azonnal „kapcsolódás…”-ra); a próbálkozás közben folytatódik
  get failed() { return !!this._failed; }
  // melyik módon jön a kép (a felirathoz): webrtc | mse | hls | mjpeg | null
  get liveMode() {
    if (!this.video) return null;
    if (this.pcState === WebSocket.OPEN) return "webrtc";
    if (this.mseCodecs) return "mse";
    if (this.video.src.startsWith("data:application/vnd.apple")) return "hls";
    if (this.video.poster) return "mjpeg";
    return null;
  }

  connectedCallback() {
    this.style.display = "block"; // (a konstruktorban nem lehet attribútumot állítani)
    document.removeEventListener("visibilitychange", this._onVisibility); document.addEventListener("visibilitychange", this._onVisibility);
    super.connectedCallback();
    this._start();
  }

  // kapcsolódás: közvetlen url, vagy aláírt proxy-út a HA-n át
  _start() {
    if (this.wsURL || this._signing) return;
    if (this._signErrAt && Date.now() - this._signErrAt < 15000) return; // hibás aláírás után 15 mp visszatartás (ne kérjen minden hass-frissítésre)
    if (this._url) { if (this.isConnected) this.src = this._url; return; }
    if (!this.stream || !hasWebSocket(this._hass) || !this.isConnected) return;
    this._sign();
  }

  _sign() {
    this._signing = true;
    const path = `/api/frigate/${this.instance}/go2rtc/ws/api/ws?src=${encodeURIComponent(this.stream)}`;
    return signPath(this._hass, path, 6 * 3600)
      .then((signed) => { this._signedAt = Date.now(); this._signing = false; this.src = signed; })
      .catch((e) => {
        this._signing = false; this._signErrAt = Date.now(); this._failed = true; this._emit("house-camera-error", { reason: String(e?.message || e) });
        // az 5 óránkénti újra-aláírás hibájánál (tipikusan HA-újraindításkor) 15 mp múlva újra – különben a websocket nélkül maradt
        // elem (pl. a Kívül nézet kameracsempéje) a leválasztásáig „nem sikerült kapcsolódni” maradt (nincs onclose-ciklus, nincs figyelő)
        if (this.wsURL) { clearTimeout(this._resignTimer); this._resignTimer = setTimeout(() => { this._resignTimer = 0; if (this.isConnected) this.onconnect(); }, 15000); }
      });
  }

  // újrakapcsolódásnál a lejáró aláírás helyett új (a video-rtc a wsURL-t használná újra)
  onconnect() {
    if (!this._url && this._signedAt && Date.now() - this._signedAt > 5 * 3600e3 && hasWebSocket(this._hass) && !this._signing) {
      this._sign();
      return true;
    }
    const r = super.onconnect();
    if (r && !this._watchdogTimer) this._watch(); // a már futó figyelő marad: gyorsan bezáródó websocketnél különben sosem járna le
    return r;
  }

  // a websocket bezárult, mielőtt a WebRTC felállt volna (pl. az MSE videóhibája zárja be, mielőtt a – kaputelefonnál, hátsó
  // kameránál ~1,2 mp-es – válasz megjön): a félkész pc-t eldobjuk, különben a video-rtc onconnect-je (this.pc miatt) soha nem kapcsolódik
  // újra, és a kép örökre fekete marad
  onclose() {
    if (this.wsState !== WebSocket.CLOSED && this.pc && this.pcState !== WebSocket.OPEN) {
      this.pc.close(); this.pc = null; this.pcState = WebSocket.CLOSED;
    }
    // még nem jött kép (a figyelő fut): 1 mp múlva újra, nem a video-rtc 15 mp-es újrakapcsolódási korlátja szerint
    if (this._watchdogTimer) this.connectTS = Date.now() - this.RECONNECT_TIMEOUT + 1000;
    return super.onclose();
  }

  // figyelő: ha a kapcsolódás után 8 mp alatt nem jön képkocka, teljes újrakapcsolódás; a 3. sikertelen próbánál house-camera-error (a
  // felirat a következő sikeres képnél – house-camera-mode – magától visszaáll), de a próbálkozás folytatódik, amíg az elem a lapon van
  _watch() {
    clearTimeout(this._watchdogTimer);
    this._watchdogTimer = setTimeout(() => {
      this._watchdogTimer = 0;
      if (!this.isConnected || !this.wsURL) return;
      this._watchdogTries = (this._watchdogTries || 0) + 1;
      console.warn(`house-camera: ${this.stream || this._url} – ${this._watchdogTries}. próba: nem jött kép, újrakapcsolódás`);
      if (this._watchdogTries === 2 && this.mode !== FALLBACK_MODES) { this.mode = FALLBACK_MODES; console.warn("house-camera: a WebRTC nem indul – tartalék: MSE / HLS / MJPEG"); }
      if (this._watchdogTries === 3) { this._failed = true; this._emit("house-camera-error", { reason: "nem jön kép" }); }
      this._reconnect();
    }, 8000);
  }

  // MSE-ről WebRTC-re váltás szakadás nélkül (a Beszéd gomb hívja): a már nyitott websocketen WebRTC-ajánlat; az MSE-kép marad, amíg a WebRTC első
  // kockája meg nem jön – ekkor a video-rtc onpcvideo átvált, és a websocketet (vele az MSE-t) lezárja. 8 mp alatt nem jön: marad az MSE
  toWebRTC() {
    if (this.liveMode === "webrtc" || this._upgrading || !("RTCPeerConnection" in window)) return;
    this._prevMode = this.mode;
    this.mode = DEFAULT_MODES; // egy későbbi újrakapcsolódás is már WebRTC-vel
    if (this.ws?.readyState !== WebSocket.OPEN || this.pc) return; // épp kapcsolódik: már az új módban
    this._upgrading = true;
    this.onwebrtc();
    clearTimeout(this._upgradeTimer);
    this._upgradeTimer = setTimeout(() => {
      if (this._upgrading && this.pc && this.pcState !== WebSocket.OPEN) { this.pc.close(); this.pc = null; this.pcState = WebSocket.CLOSED; this.mode = this._prevMode; }
      this._upgrading = false;
    }, 8000);
  }

  // váltáskor a WebRTC nyerjen akkor is, ha az MSE pontszáma magasabb volna (pl. H.265 + AAC) – de csak ha a WebRTC képet is hoz: ha a
  // böngésző a kodeket WebRTC-n nem tudja (pl. H.265), csak hang jönne, és a kép eltűnne; ilyenkor marad az MSE (a beszéd a külön csatornán
  // ugyanúgy megy)
  onpcvideo(v2) {
    if (!this._upgrading) return super.onpcvideo(v2);
    if (!v2.srcObject?.getVideoTracks().length || !v2.videoWidth) {
      console.warn("house-camera: a WebRTC nem hoz képet (kodek) – marad az MSE");
      this._upgrading = false; clearTimeout(this._upgradeTimer);
      this.mode = this._prevMode; // újrakapcsolódáskor is MSE (WebRTC-n ennél a kodeknél nincs kép)
      // nem a video-rtc pontozására bízzuk (a dekódolhatatlan H.265 videósávot is képnek számolja): a pc-t mi zárjuk, az MSE fut tovább
      if (this.pc) { this.pc.close(); this.pc = null; }
      this.pcState = WebSocket.CLOSED;
      v2.srcObject = null;
      return;
    }
    const m = this.mseCodecs;
    this.mseCodecs = "";
    super.onpcvideo(v2);
    if (this.pcState !== WebSocket.OPEN) this.mseCodecs = m;
    this._upgrading = false; clearTimeout(this._upgradeTimer);
  }

  // csak-MSE módban, ha a go2rtc az MSE-t elutasítja (a böngésző nem tudja a kodeket, pl. 4K H.265): azonnal WebRTC ugyanazon a kapcsolaton
  onopen() {
    const r = super.onopen();
    this.onmessage.nu = (msg) => {
      if (msg.type !== "error" || !String(msg.value).startsWith("mse") || this.pc || !("RTCPeerConnection" in window)) return;
      console.warn("house-camera: az MSE nem megy (", msg.value, ") – WebRTC");
      this.mode = DEFAULT_MODES;
      this.onwebrtc();
    };
    return r;
  }

  oninit() {
    super.oninit();
    const v = this.video;
    // holtsávos sebesség (nuCamRate): a video-rtc MSE-ága a puffer hosszát írja a playbackRate-be, ebből lesz a tényleges sebesség
    if (NATIVE_PLAYBACK_RATE?.set && !Object.prototype.hasOwnProperty.call(v, "playbackRate")) {
      Object.defineProperty(v, "playbackRate", {
        configurable: true,
        get() { return NATIVE_PLAYBACK_RATE.get.call(this); },
        set(gap) { const cur = NATIVE_PLAYBACK_RATE.get.call(this), r = playbackRateForBuffer(+gap || 0, cur); if (r !== cur) NATIVE_PLAYBACK_RATE.set.call(this, r); },
      });
    }
    v.controls = false;
    v.muted = !this._sound;
    v.setAttribute("playsinline", "");
    v.style.objectFit = this.fit;
    v.style.background = "transparent";
    v.addEventListener("loadeddata", () => {
      clearTimeout(this._watchdogTimer); this._watchdogTimer = 0; this._watchdogTries = 0;
      this._failed = false; // megjött az adat – a hibafelirat helyett újra az élő mód
      const mode = this.liveMode;
      // MSE-n megjött az adat, de kép nincs benne (a böngésző a kodeket nem tudja dekódolni, pl. H.265): próba WebRTC-vel (ha az sem hoz képet, marad)
      if (mode === "mse" && !v.videoWidth && this.media.includes("video")) { console.warn("house-camera: az MSE-n nincs kép (kodek) – WebRTC próba"); this.toWebRTC(); }
      if (!this._readyFired) { this._readyFired = true; this._emit("house-camera-ready", { w: v.videoWidth, h: v.videoHeight, mode }); }
      this._emit("house-camera-mode", { mode });
    });
  }

  ondisconnect() {
    clearTimeout(this._watchdogTimer); this._watchdogTimer = 0; this._watchdogTries = 0;
    super.ondisconnect();
    const was = this._talk;
    this._talkStop(); this._talk = false; this._silentStop();
    if (was) this._emit("house-camera-talk", { ok: true, off: true, reason: "" });
  }

  // a csendes sáv és az AudioContext példányonként készült, és soha nem záródott (minden ablaknyitás egy élő audio-kontextust hagyott)
  _silentStop() {
    try { this._silent?.stop(); } catch (e) { /* nem baj */ }
    this._silent = null;
    this._audioCtx?.close().catch(() => {});
    this._audioCtx = null;
  }

  _stopMic() {
    this._mic?.getTracks().forEach((t) => t.stop());
    this._mic = null;
  }

  // beszéd: a kép és a hang a fő kapcsolaton marad, a mikrofon egy KÜLÖN, csak küldő WebRTC-kapcsolaton megy a HD streamre
  // (a go2rtc a kamera backchanneljére továbbítja). A csatorna már az ablak megnyitásakor felépül egy csendes
  // hangsávval (prepareTalk) – a go2rtc ekkor nyitja meg a kamera felé a visszabeszélést –, a Beszéd gomb csak a sávot cseréli a mikrofonra
  // (replaceTrack, újraegyeztetés nélkül), így ~0,1–0,2 mp alatt indul a cold ~1,5–3 mp helyett. A mikrofon csak a gombnál kapcsolódik be.
  _silentTrack() {
    if (this._silent?.readyState === "live") return this._silent;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = this._audioCtx ||= new AC();
    ctx.resume?.().catch(() => {});
    const dst = ctx.createMediaStreamDestination(), osc = ctx.createOscillator(), g = ctx.createGain();
    g.gain.value = 0; osc.connect(g).connect(dst); osc.start();
    this._silent = dst.stream.getAudioTracks()[0];
    return this._silent;
  }

  // a beszéd-csatorna előre felépítése (csendes sávval); az ablak hívja megnyitáskor
  prepareTalk() {
    if (this._talkPeer || this._talkPreparing) return;
    // mikrofon nélkül (nem biztonságos – http:// – címen a böngésző nem adja) a Beszéd úgysem indulhat: nincs előre felépített
    // beszéd-csatorna (kameraablakonként nem nyílik fölösleges második websocket + WebRTC-kapcsolat a go2rtc felé)
    if (!("RTCPeerConnection" in window) || !navigator.mediaDevices?.getUserMedia) return;
    const t = this._silentTrack();
    if (!t) return;
    this._talkPreparing = true;
    this._talkConnect(t, true).catch(() => { /* a Beszéd gomb majd a hideg utat próbálja */ }).finally(() => { this._talkPreparing = false; });
  }

  async setTalk(on) {
    on = !!on;
    if (on === this._talk) return;
    const call = this._talkCallId = (this._talkCallId || 0) + 1;
    const t0 = performance.now();
    if (!on) {
      this._talk = false;
      this._stopMic();
      if (this._talkSender && this._talkPeer?.connectionState === "connected") { const st = this._silentTrack(); if (st) this._talkSender.replaceTrack(st).catch(() => {}); }
      else this._talkStop();
      this._emit("house-camera-talk", { ok: true, reason: "", off: true });
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !("RTCPeerConnection" in window)) {
      this._emit("house-camera-talk", { ok: false, reason: location.protocol !== "https:" && location.hostname !== "localhost" ? "mikrofonhoz HTTPS kell (nem biztonságos cím)" : "ez a böngésző nem tud mikrofont" });
      return;
    }
    this._talk = true;
    this.toWebRTC(); // beszélgetéshez kis késés – az MSE-ről indult kép szakadás nélkül WebRTC-re vált
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      if (call !== this._talkCallId) return;
      this._talk = false;
      this._emit("house-camera-talk", { ok: false, reason: e?.name === "NotAllowedError" ? "nincs engedély a mikrofonhoz" : "nincs mikrofon" });
      return;
    }
    // közben kikapcsolták vagy újra bekapcsolták (gyors be-ki-be): ez a mikrofon már senkié – leáll, különben nyitva maradna
    if (call !== this._talkCallId || !this._talk) { stream.getTracks().forEach((t) => t.stop()); return; }
    this._stopMic();
    this._mic = stream;
    const mic = this._mic.getAudioTracks()[0];
    try {
      if (this._talkSender && this._talkPeer?.connectionState === "connected") {
        await this._talkSender.replaceTrack(mic);
        if (call !== this._talkCallId || !this._talk) return; // meleg út: a csatorna már áll
        this._emit("house-camera-talk", { ok: true, reason: "", ms: Math.round(performance.now() - t0), warm: true });
      } else {
        // a félkész előkészített csatorna lebontása a mikrofon megtartásával – a _talkStop() ne állítsa le a most megszerzett mikrofont is,
        // különben a kamera semmit nem hallana, a felület mégis „beszéd”-et mutatna (az ablak megnyitása utáni ~2 mp-ben, hiba után)
        this._talkStop(true);
        this._talkStartedAt = t0;
        await this._talkConnect(mic, false); // hideg út: az esemény a kapcsolat felépültekor jön
      }
    } catch (e) { if (call !== this._talkCallId) return; this._talkStop(); this._talk = false; this._emit("house-camera-talk", { ok: false, reason: `beszéd: ${e?.message || e}` }); }
  }

  // csak küldő WebRTC-kapcsolat a go2rtc-hez a megadott hangsávval; silent: előkészítés (az esemény csak hibánál jön)
  async _talkConnect(track, silent) {
    // a go2rtc csak olyan fogyasztót fogad, amelyik legalább egy sávot vesz is (különben „codecs not matched”): a mikrofon mellé a kamera
    // H.264 képe recvonly (nem jelenítjük meg); a beszéd mindig a HD streamre megy – a HA-proxyhoz ehhez KÜLÖN aláírt út kell
    // ha az aláírás várakozása alatt egy újabb _talkConnect indult (prepareTalk ↔ Beszéd gomb versenye), ez az ág álljon le,
    // különben felülírná a _tpc-t, és a mikrofonos kapcsolat árván nyitva maradna
    const my = this._talkGeneration = (this._talkGeneration || 0) + 1;
    const url = await this._talkUrl();
    if (my !== this._talkGeneration) return;
    const ws = new WebSocket(url);
    const pc = new RTCPeerConnection(this.pcConfig);
    this._talkSocket = ws; this._talkPeer = pc;
    const current = () => my === this._talkGeneration && pc === this._talkPeer;
    const fail = (reason) => {
      if (!current()) return;
      const active = this._talk;
      this._talkStop(); this._talk = false;
      if (active) this._emit("house-camera-talk", { ok: false, reason });
    };
    this._talkDeadline = setTimeout(() => fail("A beszédkapcsolat időtúllépés miatt leállt"), 15000);
    this._talkSender = pc.addTransceiver(track, { direction: "sendonly" }).sender;
    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addEventListener("icecandidate", (ev) => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: "webrtc/candidate", value: ev.candidate ? ev.candidate.toJSON().candidate : "" })); });
    pc.addEventListener("connectionstatechange", () => {
      if (pc !== this._talkPeer) return;
      if (pc.connectionState === "connected") {
        clearTimeout(this._talkDeadline);
        const tr = pc.getTransceivers().find((t) => t.sender === this._talkSender);
        const ok = !!tr && tr.currentDirection === "sendonly";
        if (!ok) { this._talkStop(); this._talk = false; this._emit("house-camera-talk", { ok: false, reason: "a kamera nem fogad hangot (nincs backchannel)" }); return; }
        if (!silent) this._emit("house-camera-talk", { ok: true, reason: "", ms: Math.round(performance.now() - (this._talkStartedAt || performance.now())), warm: false });
      } else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        const wasTalk = this._talk;
        this._talkStop(); this._talk = false;
        if (wasTalk) this._emit("house-camera-talk", { ok: false, reason: "a beszéd-kapcsolat megszakadt" });
      }
    });
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onclose = ws.onerror = () => rej(new Error("websocket"));
    });
    if (!current()) return;
    ws.onerror = () => fail("A beszédkapcsolat hibás");
    ws.onclose = () => { if (pc.connectionState !== "connected") fail("A beszédkapcsolat megszakadt"); };
    ws.onmessage = (ev) => {
      if (!current() || typeof ev.data !== "string") return;
      try {
        const m = JSON.parse(ev.data);
        if (m.type === "webrtc/candidate") pc.addIceCandidate({ candidate: m.value, sdpMid: "0" }).catch(() => {});
        else if (m.type === "webrtc/answer") pc.setRemoteDescription({ type: "answer", sdp: m.value }).catch(() => fail("Hibás beszédkapcsolati válasz"));
        else if (m.type === "error") fail("A kamera nem fogadta a beszédkapcsolatot");
      } catch { fail("Érvénytelen beszédkapcsolati válasz"); }
    };
    const offer = await pc.createOffer();
    if (!current()) return;
    await pc.setLocalDescription(offer);
    if (!current()) return;
    ws.send(JSON.stringify({ type: "webrtc/offer", value: offer.sdp }));
  }

  async _talkUrl() {
    const hd = this.stream.replace(/_4k$/, "");
    if (this._url) return this._url.replace(/(src=[^&]*?)_4k(&|$)/, "$1$2");
    if (!hasWebSocket(this._hass)) return this.wsURL;
    const path = `/api/frigate/${this.instance}/go2rtc/ws/api/ws?src=${encodeURIComponent(hd)}`;
    return "ws" + location.origin.substring(4) + (await signPath(this._hass, path, 900));
  }

  // keepMic: a mikrofon marad (a hideg út új csatornát épít ugyanazzal a sávval)
  _talkStop(keepMic = false) {
    clearTimeout(this._talkDeadline);
    this._talkGeneration = (this._talkGeneration || 0) + 1; // a még aláírásra váró _talkConnect ne építsen kapcsolatot a leállítás után
    if (this._talkPeer) { try { this._talkPeer.close(); } catch (e) { /* nem baj */ } this._talkPeer = null; }
    if (this._talkSocket) { try { this._talkSocket.close(); } catch (e) { /* nem baj */ } this._talkSocket = null; }
    this._talkSender = null;
    if (!keepMic) this._stopMic();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._resignTimer);
    // a mikrofon nem maradhat nyitva, ha az elem kikerül a lapról (a teljes képernyőre átmozgatás 5 mp-en belül visszateszi: addig megtartja)
    clearTimeout(this._teardownTimer);
    document.removeEventListener("visibilitychange", this._onVisibility);
    this._teardownTimer = setTimeout(() => { if (!this.isConnected) { const was = this._talk; this._talkStop(); this._talk = false; this._silentStop(); if (was) this._emit("house-camera-talk", { ok: true, off: true, reason: "" }); } }, 5000);
  }

  _emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true })); }
}

defineElement("house-camera", HouseCamera);
