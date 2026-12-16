// =====================================================================================================================
// popup-meta.js – a keret saját ablakának (frame-dialog.js) fejléc-ikonja és halvány állapotsora a tartalom alapján (a keret ablakai is úgy nézzenek
// ki, mint a házkép ablakai – ikonkör, cím, alatta egy sor az állapotról).
// A tartalmat a kártya típusa (és a vertical-stack kártyái) azonosítja, nem az ablak címe: a cím a beállításban szabadon változhat.
//
//   popupMeta(content, cfg)  → { icon, sub(hass) → szöveg, fade? (a tartalom alja elhalványul, amíg van még lejjebb) } – cfg: a keret beállítása (a kártyán nem megadott entitások)
//
// Ismeretlen tartalomnál általános ikon, állapotsor nélkül. A szövegek csak az élő állapotból jönnek (nincs tárolt adat).
// =====================================================================================================================
import { CONDITION_LABELS, outdoorTemp } from "../common/weather-icons.js";
import { nameDayOf } from "../common/name-days.js";
import { E } from "../common/model/entities.js";
import { dueSummary } from "../common/domain/bills.js";
import { fmtFt } from "../common/domain/energy.js";
import { activeNotifications } from "../common/domain/notifications.js";

const OFF = ["unavailable", "unknown"];
const num = (s) => (s && !OFF.includes(s.state) && Number.isFinite(+s.state) ? +s.state : null);

// a tartalom kártyái laposan (vertical-stack / horizontal-stack / grid: cards, conditional: card)
const flatCards = (c, out = []) => {
  if (!c || typeof c !== "object") return out;
  out.push(c);
  for (const x of Array.isArray(c.cards) ? c.cards : []) flatCards(x, out);
  if (c.card) flatCards(c.card, out);
  return out;
};

export function popupMeta(content, cfg = {}) {
  const cards = flatCards(content), of = (type) => cards.find((x) => x.type === type);
  let c;
  if ((c = of("custom:house-forecast-card"))) {
    const fc = c, id = c.entity;
    return { icon: "mdi:weather-partly-cloudy", sub: (h) => { // ugyanaz a hőfok, mint a kártya nagy száma (a kinti hőmérő, ha van)
      const s = h?.states?.[id];
      if (!s || OFF.includes(s.state)) return "";
      const t = Number(outdoorTemp(h, fc, s));
      return [CONDITION_LABELS[s.state] || "", Number.isFinite(t) ? `${Math.round(t)}°` : ""].filter(Boolean).join(" · ");
    } };
  }
  if (of("custom:house-month-card")) {
    return { icon: "mdi:calendar-month", sub: () => new Date().toLocaleDateString("hu-HU", { month: "long", day: "numeric", weekday: "long" }) };
  }
  if ((c = of("custom:house-shopping-card"))) {
    const id = c.entity || cfg.shopping;
    return { icon: "mdi:cart-outline", sub: (h) => {
      const n = num(h?.states?.[id]); // a todo entitás állapota: a még meg nem vett tételek száma
      return n == null ? "" : n ? `${n} tétel a listán` : "A lista üres";
    } };
  }
  if ((c = of("custom:house-guest-wifi-card"))) {
    const id = c.entity || cfg.guest_wifi;
    return { icon: "mdi:access-point", sub: (h) => {
      const s = h?.states?.[id];
      if (!s || OFF.includes(s.state)) return "";
      const list = Array.isArray(s.attributes?.clients) ? s.attributes.clients.filter((x) => x && x.name) : [];
      return list.length ? `${list.length} eszköz csatlakozik` : "Nincs csatlakozó eszköz";
    } };
  }
  if ((c = of("custom:house-bills-card"))) { // a Számlák ablak – a befizetendő összeg, lejártnál azt is jelzi
    const id = c.entity || E.billsDue;
    return { icon: "mdi:receipt-text-outline", sub: (h) => {
      const s = h?.states?.[id];
      if (!s || OFF.includes(s.state)) return "";
      const d = dueSummary(s);
      return !d ? "Nincs befizetendő számla" : d.overdue ? `${fmtFt(d.amount)} befizetendő · lejárt is van` : `${fmtFt(d.amount)} befizetendő`;
    } };
  }
  if (of("custom:house-notifications-card")) { // ugyanaz a lista, amiből a csengő száma és az ablak tartalma
    return { icon: "mdi:bell-outline", sub: (h) => {
      if (!h?.states) return "";
      const n = activeNotifications(h).length;
      return n ? `${n} aktív értesítés` : "Nincs aktív értesítés";
    } };
  }
  if (of("custom:house-day-card")) { // a dátum és a névnap – ugyanaz, mint az órán, amiből az ablak nyílik
    return { icon: "mdi:calendar-today", fade: true, sub: () => {
      const d = new Date();
      return [d.toLocaleDateString("hu-HU", { month: "long", day: "numeric", weekday: "long" }), nameDayOf(d)].filter(Boolean).join(" · ");
    } };
  }
  if ((c = of("custom:house-reminders-card"))) {
    const id = c.reminders || cfg.reminders, tid = c.timers || cfg.timers;
    return { icon: "mdi:bell-ring-outline", sub: (h) => { // a todo állapota a nyitott tételek, a timer_list-é a futó időzítők száma
      const n = num(h?.states?.[id]), t = num(h?.states?.[tid]);
      return [n ? `${n} emlékeztető` : "", t ? `${t} időzítő fut` : ""].filter(Boolean).join(" · ") || (n == null ? "" : "Nincs felvett emlékeztető");
    } };
  }
  if ((c = of("custom:mass-player-card"))) {
    const ids = (Array.isArray(c.entities) ? c.entities : []).map((x) => (typeof x === "string" ? x : x?.entity_id || x?.entity)).filter(Boolean);
    return { icon: "mdi:music-note", sub: (h) => { // ami épp szól (az első lejátszó a listából)
      const s = ids.map((id) => h?.states?.[id]).find((x) => x?.state === "playing");
      if (!s) return "";
      return [s.attributes?.media_title, s.attributes?.media_artist].filter(Boolean).join(" · ");
    } };
  }
  if ((c = of("custom:house-settings-card"))) return { icon: c.icon || "mdi:cog-outline", sub: () => "" };
  return { icon: "mdi:information-outline", sub: () => "" };
}
