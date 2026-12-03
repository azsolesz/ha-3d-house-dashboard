// =====================================================================================================================
// A szobapanel nyomkövetése. A VALÓDI panelről (NSPanel Pro, HA Companion app) nincs képernyőkép és konzol. A lap az életciklusát (elrejtés,
// ébredés, befagyás, kapcsolat, a kártya újraépítése, a friss adat lekérésének ideje) mindig gyűjti a memóriában (legfeljebb 400 esemény:
// window.houseRoomPanelTrace – a fej nélküli próbák innen olvassák), elküldeni viszont csak akkor küldi, ha a dashboard beállításában a
// `debug` egy gyűjtő címe (egy HTTP-cím, a /t végponttal): oda POST-olja a sorokat (text/plain). Miért nem a HA-ba: a panelek felhasználói
// nem rendszergazdák (a system_log.write tiltott nekik), és a HA felé menő csatornák (felhasználói adat, Napló) a panelről nem érkeztek meg –
// a saját gyűjtő független a HA-tól, a Strimmertől és a websockettől. A gyűjtő válasza egyszeri parancsot adhat: { "reload": true } → a lap
// újratölt (hibakereséshez, hogy ne kelljen a panelt újraindítani). A gyűjtőt csak ideiglenesen érdemes futtatni; hibakeresés után a debug
// kulcsot ki kell venni a beállításból.
// =====================================================================================================================
const T = (window.houseRoomPanelTrace = window.houseRoomPanelTrace || { url: "", room: "", buf: [], seq: 0, timer: 0, hooked: false });
const p2 = (n) => String(n).padStart(2, "0");

export const traceOn = (room, url) => { T.room = room || "?"; T.url = typeof url === "string" && /^https?:\/\//.test(url) ? url : ""; };
export const tracing = () => !!T.url;
// a drágább nyomok (minden ws-üzenet számlálása, a hass-változások és a felület „ujjlenyomata” az ébredési ablakban, a REST-diff) csak
// gyűjtővel (debug) vagy a lap ?trace paraméterével futnak – a fej nélküli ébredés-próba ezzel kéri; az olcsó életciklus-sorok (rejtve,
// ébredés, REST-idő) mindig a memóriába kerülnek
T.deep = /[?&]trace\b/.test(location.search);
export const deepTrace = () => !!T.url || T.deep;
// a lap kezeletlen hibái is a nyomok közé kerülnek (a valódi panelen nincs konzol)
if (!T.hooked) {
  T.hooked = true;
  addEventListener("error", (e) => trace("HIBA", `${e.message} @${String(e.filename || "").split("/").pop()}:${e.lineno}`));
  addEventListener("unhandledrejection", (e) => trace("HIBA (ígéret)", String(e.reason?.message || e.reason?.error?.message || JSON.stringify(e.reason) || e.reason).slice(0, 200)));
}
export function trace(k, d) {
  T.buf.push([Date.now(), k, d == null ? "" : String(d)]);
  if (T.buf.length > 400) T.buf.shift(); // legfeljebb 400 esemény
}
// ms múlva egy sorban elküldi az összegyűlt eseményeket (az időpontok az elsőhöz mérve, ms-ban); ms = 0: azonnal (elrejtéskor, keepalive-val)
export function traceFlush(ms = 0) {
  if (!T.url) return;
  clearTimeout(T.timer);
  // egy küldésben legfeljebb 100 esemény / ~50 KB (a maradékot a következő küldés viszi, sikeres küldés után azonnal); a gyűjtő
  // elérhetetlenségekor az események visszakerülnek, nem-JSON válasznál (a küldés megtörtént) nem
  const send = () => {
    if (!T.buf.length) return;
    let n = 0, len = 0;
    while (n < T.buf.length && n < 100 && len < 50000) len += T.buf[n++][2].length + 24;
    const ev = T.buf.splice(0, n), t0 = ev[0][0], d = new Date(t0), more = T.buf.length > 0;
    const line = `${T.room} #${++T.seq} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, "0")} | ${ev.map(([t, k, x]) => `+${t - t0} ${k}${x ? ` ${x}` : ""}`).join("; ")}`;
    fetch(T.url, { method: "POST", body: line, headers: { "Content-Type": "text/plain" }, keepalive: line.length < 60000 })
      .then((r) => { if (more) T.timer = setTimeout(send, 50); return r.json().catch(() => null); },
        (e) => { T.buf.unshift(...ev); T.seq--; if (T.buf.length > 400) T.buf.splice(0, T.buf.length - 400); throw e; }) // a gyűjtő nem érhető el: a következő küldés viszi
      .then((c) => { if (c?.reload && !document.hidden) location.reload(); }) // rejtett (alvó) lapon soha: ott az újratöltés beragad
      .catch(() => {});
  };
  if (ms > 0) T.timer = setTimeout(send, ms); else send();
}
