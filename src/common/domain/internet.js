// common/domain/internet.js – az internetfigyelő olvasása a felhőből adatot kérő kártyáknak.
// Csak a próba biztos „off” eredménye számít kiesésnek; ismeretlen állapotnál a kártya a saját, általános szövegét írja.
import { E } from "../model/entities.js";

/** @param {import("../core/state.js").Hass | undefined} h */
export function internetDown(h) {
  return h?.states[E.internet]?.state === "off";
}

/** A „… most nem érhető el” szövegek kiegészítése: kieséskor kiderül az ok. @param {import("../core/state.js").Hass | undefined} h */
export function offlineNote(h) {
  return internetDown(h) ? " – nincs internet" : "";
}
