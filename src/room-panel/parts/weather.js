// Szobapanel – égbolt (háttérkép, nap magassága) és az időjárás oldal.
// A HouseRoomPanelView metódusai szó szerint ide költöztek; a room-panel.js fűzi vissza (common/mixins.js: applyMixins).
import { CONDITION_LABELS, weatherIconSvg, tempColor } from "../../common/weather-icons.js";
import { WEATHER_EFFECTS } from "../../common/weather-effects.js";
import { trace } from "../trace.js";
import { isUnavailable as UN } from "../../common/core/state.js";
import { escapeHtml as esc } from "../../common/core/format.js";
import { sunElevation, num, deg, setHtml } from "../shared.js";
import { E } from "../../common/model/entities.js";
import { hasWebSocket, callWS, subscribeMessage, hasSubscribe } from "../../common/ha-compat.js";

export class RoomPanelWeatherMixin {
  // ---- égbolt: a napmagasság (2°-onként) és az időjárás szerinti kép a manifestből; az éles és az elmosott együtt vált ----
  _loadSky() {
    const base = this._c.sky;
    this._mf = {};
    clearTimeout(this._skyRetry);
    // hibánál visszalépő újrapróba (30 mp → 5 perc) – nem marad sötét háttér a panel újratöltéséig
    const retry = () => { if (!this._live) return; this._skyRetryMs = Math.min(300000, (this._skyRetryMs || 15000) * 2); this._skyRetry = setTimeout(() => this._live && this._loadSky(), this._skyRetryMs); };
    fetch(`${base}manifest.json`, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((m) => { if (!m?.files) return retry(); this._mf = m; this._skyRetryMs = 0; this._sky(); this._skyPreload(); }).catch(retry);
  }
  // a nap magassága: sky_local esetén a panel órájából, különben a sun.sun-ból
  _sunEl(at) {
    const cfg = this._hass?.config;
    if (this._c.sky_local && cfg && isFinite(cfg.latitude) && isFinite(cfg.longitude)) return sunElevation(at || new Date(), cfg.latitude, cfg.longitude);
    const h = this._hass;
    return h?.states[this._c.sun]?.attributes?.elevation ?? parseFloat(h?.states[E.sunElevation]?.state);
  }
  _skyNameFor(el) {
    const f = this._mf?.files, h = this._hass;
    if (!f || !h) return null;
    const q = new URLSearchParams(location.search);
    const k = Math.round(Math.min(20, Math.max(-14, isFinite(el) ? el : 20)) / 2) * 2;
    const w = WEATHER_EFFECTS[q.get("weather") || h.states[this._c.weather]?.state] || null;
    return f[`${k}|${w ? JSON.stringify(w) : ""}`] || f[`${k}|`] || null;
  }
  // sky_local: a következő órák égboltképei előre (csak LÁTHATÓ lapon: rejtett lapon a képbetöltés áll – mérve), hogy
  // ébredéskor az új háttér ugyanabban a képkockában jelenjen meg, ne a betöltés után
  _skyPreload() {
    if (!this._c.sky_local || !this._mf?.files || document.hidden) return;
    const now = Date.now(), want = new Set();
    for (let m = 0; m <= 360; m += 10) { const n = this._skyNameFor(this._sunEl(new Date(now + m * 60000))); if (n) want.add(n); }
    const cache = (this._skyImgs ||= new Map());
    let added = 0;
    for (const n of want) {
      if (cache.has(n)) continue;
      const ims = [`${this._c.sky}${n}.webp`, `${this._c.sky}${n}_b.webp`].map((u) => { const im = new Image(); im.src = u; im.decode?.().catch(() => {}); return im; });
      cache.set(n, ims); added++;
    }
    for (const n of [...cache.keys()]) if (!want.has(n) && n !== this._skyShown) cache.delete(n);
    if (added) trace("ég", `előtöltés: ${added} új, ${cache.size} a tárban`);
  }
  _sky() {
    const h = this._hass;
    if (!this._mf?.files || !h) return;
    const q = new URLSearchParams(location.search); // próbához: ?sky=20&weather=sunny (mint a Nappali house-sky eleménél)
    const name = this._skyNameFor(q.has("sky") ? +q.get("sky") : this._sunEl());
    if (!name || name === this._skyName) return;
    this._skyName = name;
    trace("ég", `kér ${name}${this._since()}`);
    const a = `${this._c.sky}${name}.webp`, b = `${this._c.sky}${name}_b.webp`, root = this.shadowRoot.querySelector(".root");
    const pre = this._skyImgs?.get(name); // előtöltve → azonnal (ugyanabban a képkockában)
    if (pre && pre.every((im) => im.complete && im.naturalWidth)) { root.style.setProperty("--bg", `url("${a}")`); root.style.setProperty("--bgb", `url("${b}")`); this._skyShown = name; trace("ég", `kész (előtöltve) ${name}${this._since()}`); return; }
    let n = 0;
    const done = () => { if (++n < 2 || this._skyName !== name) return; root.style.setProperty("--bg", `url("${a}")`); root.style.setProperty("--bgb", `url("${b}")`); this._skyShown = name; trace("ég", `kész ${name}${this._since()}`); };
    for (const u of [a, b]) { const im = new Image(); im.onload = done; im.onerror = () => { if (this._skyName === name) this._skyName = null; }; im.src = u; }
  }

  // ---- előrejelzés (napi + órás) a HA websocketjén ----
  _subscribeWeather() {
    const h = this._hass, c = this._c;
    if (this._weatherSubs || !c.weather || !hasSubscribe(h)) return;
    this._forecast ||= { daily: [], hourly: [] }; // újracsatlakozáskor a meglévő adat marad, amíg friss nem jön
    this._weatherSubs = ["daily", "hourly"].map((t) => subscribeMessage(h, (ev) => { if (ev.forecast?.length || !this._forecast[t].length) this._forecast[t] = ev.forecast || []; this._weather(); },
      { type: "weather/subscribe_forecast", forecast_type: t, entity_id: c.weather }).catch((e) => { this._weatherError = e?.message || String(e); return null; }));
    clearTimeout(this._weatherFetchTimer); this._weatherFetchTimer = setTimeout(() => this._fetchWeather(), 4000);
  }
  // Tartalék: ami a feliratkozásból 4 mp alatt nem jött meg, azt a weather.get_forecasts szolgáltatással kérjük le (válasszal), és
  // amíg a feliratkozás néma, 15 percenként frissítjük. (A panelen az élő feliratkozás nem mindig ad adatot.)
  _fetchWeather() {
    const h = this._hass, c = this._c;
    if (!hasWebSocket(h) || !this._live) return; // _live: az átépítés idejére levett nézetnél a 15 perces ütem nem szakadhat meg
    let need = false;
    for (const t of ["daily", "hourly"]) {
      if (this._forecast[t].length && !this._weatherPolled?.[t]) continue;
      need = true; (this._weatherPolled ||= {})[t] = true;
      callWS(h, { type: "call_service", domain: "weather", service: "get_forecasts", service_data: { type: t }, target: { entity_id: c.weather }, return_response: true })
        .then((r) => { const f = /** @type {{ response?: Record<string, { forecast?: object[] } | undefined> } | null} */ (r)?.response?.[c.weather]?.forecast; if (f?.length) { this._forecast[t] = f; this._weatherError = null; this._weather(); } })
        .catch((e) => { this._weatherError = e?.message || String(e); this._forecastSig = null; this._weather(); });
    }
    if (need) { clearTimeout(this._weatherFetchTimer); this._weatherFetchTimer = setTimeout(() => this._fetchWeather(), 15 * 60000); }
  }
  _weather() {
    const sr = this.shadowRoot, c = this._c, h = this._hass, w = h?.states[c.weather];
    if (!sr || !w) return;
    // sky_local → helyben
    const fc = this._forecast || { daily: [], hourly: [] }, sun = h.states[c.sun],
      night = c.sky_local && h.config && isFinite(h.config.latitude) ? this._sunEl() < -0.833 : sun ? sun.state !== "above_horizon" : false;
    const now = new Date(), today = fc.daily.find((d) => new Date(d.datetime).getDate() === now.getDate()) || fc.daily[0];
    const hrs = fc.hourly.filter((x) => new Date(x.datetime) >= new Date(now.getTime() - 3600000)).slice(0, 8);
    // elérhetetlen / ismeretlen időjárás-entitásnál (HA-újraindulás, Időkép-kiesés) „Nem elérhető”, nem a nyers „unavailable”
    const cond = (k, n) => (UN(w) ? "Nem elérhető" : n && k === "sunny" ? CONDITION_LABELS["clear-night"] : CONDITION_LABELS[k] || k || "–");
    const out = h.states[c.outdoor_temp], t = !UN(out) && isFinite(+out.state) ? +out.state : w.attributes.temperature;
    const mm = today ? `${deg(today.templow)} / ${deg(today.temperature)}` : "";
    const key = `${w.state}|${night}`;
    // a mostani idő (ikon, hőfok, állapot, mai min / max) csak a fejlécben van; az Időjárás oldal a részleteket és az előrejelzést adja
    const wx = sr.querySelector(".wx"), ws = sr.querySelector(".wst");
    if (key !== this._weatherIconKey) { wx.querySelector(".wi").innerHTML = weatherIconSvg(w.state, night); this._weatherIconKey = key; }
    wx.querySelector(".wi").classList.toggle("un", UN(w)); // elérhetetlennél a semleges felhő-ikon halványan, mint a panel többi elérhetetlen eleme
    const wxText = `${esc(cond(w.state, night))}${mm ? `<i>${mm}</i>` : ""}`;
    wx.querySelector("b").textContent = deg(t);
    setHtml(wx.querySelector("small"), wxText);
    // ha a fejléc időjárás-felirata vagy hőfoka megváltozott (más szélesség), a dátumsor újra igazodik
    if (`${deg(t)}|${wxText}` !== this._wxText) { this._wxText = `${deg(t)}|${wxText}`; this._fitDate(); }
    if (!ws) return;
    const u = (v, unit) => `<span>${v}</span><u>${unit}</u>`;
    const pr = today?.precipitation, pp = today?.precipitation_probability;
    setHtml(ws.querySelector(".pr"), pr > 0 ? u(num(pr, pr % 1 ? 1 : 0), "mm") : pp != null ? u(Math.round(pp), "%") : pr === 0 ? u("0", "mm") : "–");
    setHtml(ws.querySelector(".wd2"), hrs.length ? u(Math.round(Math.max(0, ...hrs.map((x) => x.wind_speed || 0))), "km/h") : w.attributes.wind_speed != null ? u(Math.round(w.attributes.wind_speed), "km/h") : "–");
    setHtml(ws.querySelector(".hu"), w.attributes.humidity != null ? u(Math.round(w.attributes.humidity), "%") : "–");
    const sa = sun?.attributes || {}, nx = night ? sa.next_rising : sa.next_setting, sd = nx ? new Date(nx) : null;
    ws.querySelector(".sl").textContent = night ? "Napkelte" : "Napnyugta";
    ws.querySelector(".sn").textContent = sd && !isNaN(sd) ? `${String(sd.getHours()).padStart(2, "0")}:${String(sd.getMinutes()).padStart(2, "0")}` : "–";
    // az órás ikon napnyugta után és napkelte előtt éjszakai – a sun.sun next_setting / next_rising napon belüli ideje szerint,
    // mint a main időjárás-kártyáján (weather-card.js nightAt); nap-adat nélkül 6 / 18 óra.
    const mins = (d) => d.getHours() * 60 + d.getMinutes(), rs = Date.parse(sa.next_rising), ss = Date.parse(sa.next_setting);
    const riseM = isNaN(rs) ? 360 : mins(new Date(rs)), setM = isNaN(ss) ? 1080 : mins(new Date(ss));
    const sig = JSON.stringify([hrs.map((x) => [x.datetime, x.condition, x.temperature, x.precipitation_probability]), fc.daily.slice(0, 4).map((d) => [d.datetime, d.condition, d.temperature, d.templow, d.precipitation]), riseM, setM]);
    if (sig === this._forecastSig) return;
    this._forecastSig = sig;
    sr.querySelector(".wh").innerHTML = hrs.map((x) => { const d = new Date(x.datetime), n = mins(d) < riseM || mins(d) >= setM, p = x.precipitation_probability;
      return `<div><span>${String(d.getHours()).padStart(2, "0")}</span><span class="wi">${weatherIconSvg(x.condition, n)}</span><b>${deg(x.temperature)}</b><small>${p >= 20 ? `${Math.round(p)} %` : ""}</small></div>`; }).join("") || `<span class="none">Nincs órás előrejelzés${this._weatherError ? ` (${esc(this._weatherError)})` : ""}</span>`;
    const days = fc.daily.slice(0, 4);
    if (!days.length) { sr.querySelector(".wd").innerHTML = `<span class="none">Nincs napi előrejelzés</span>`; return; }
    const lo = Math.min(...days.map((d) => d.templow ?? d.temperature)), hi = Math.max(...days.map((d) => d.temperature)), span = Math.max(1, hi - lo);
    sr.querySelector(".wd").innerHTML = days.map((d, i) => { const a = d.templow ?? d.temperature, b = d.temperature, dt = new Date(d.datetime), p = d.precipitation;
      const name = i === 0 && dt.getDate() === now.getDate() ? "Ma" : dt.toLocaleDateString("hu-HU", { weekday: "long" });
      return `<div class="d"><span class="dn">${esc(name.charAt(0).toUpperCase() + name.slice(1))}</span><span class="wi">${weatherIconSvg(d.condition, false)}</span><span class="pr">${p > 0 ? `${num(p, p % 1 ? 1 : 0)} mm` : ""}</span>
        <span class="lo">${deg(a)}</span><span class="tb"><i style="--a:${(((a - lo) / span) * 100).toFixed(1)}%;--b:${(((hi - b) / span) * 100).toFixed(1)}%;--ca:${tempColor(a)};--cb:${tempColor(b)}"></i></span><span class="hi">${deg(b)}</span></div>`; }).join("");
  }
}
