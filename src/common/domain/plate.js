// common/domain/plate.js – a Frigate rendszámfelismerésének (lpr) szövegei: közös a kamera jelölőjének és a kameranaplónak.

// a saját autó neve a Frigate lpr.known_plates beállításában (a HA érzékelője nagy kezdőbetűkkel adja: „Saját Autó”)
const OWN_CAR = "saját autó";
/** @param {unknown} name */
export const isOwnCar = (name) => String(name ?? "").trim().toLowerCase() === OWN_CAR;

// a leolvasott rendszám olvasható alakban (ABC-123, AABB-123; más forma, pl. a külföldi, ahogy a Frigate olvasta); ami nem lehet rendszám, az üres: a Frigate néha egy
// feliratot olvas le, az érzékelő nyugalmi állapota pedig „None” / „Unknown”. A kimenet csak betű, szám és kötőjel (HTML-be tehető)
/** @param {unknown} raw @returns {string} */
export const plateText = (raw) => {
  const p = String(raw ?? "").replace(/\s+/g, "").replace(/[·•.:]/g, "-").toUpperCase();
  if (!/^(?=.*\d)[A-ZÀ-ž0-9-]{4,10}$/.test(p)) return "";
  const m = p.match(/^([A-Z]{3,4})-?(\d{3})$/);
  return m ? `${m[1]}-${m[2]}` : p;
};
