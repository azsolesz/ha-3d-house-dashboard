// common/domain/backup.js – a biztonsági mentés állapota: az értesítések és a Rendszer oldal (house-maintenance-card) közös számolása. Tiszta
// függvény, a HA backup-érzékelőiből (egységteszt: tools/test/notifications.test.mjs).
import { E } from "../model/entities.js";

const HOUR = 3600e3;
export const BACKUP_LATE_MS = 48 * HOUR; // naponta készül: két nap után már legalább egy biztosan kimaradt
const time = (h, id) => { const t = Date.parse(h.states[id]?.state); return Number.isFinite(t) ? t : null; };

// { known, last, next, sizeMb, running, late, failed } – known: van-e adat az utolsó sikeres mentésről (induláskor, hiányzó érzékelőnél nincs:
// az nem hiba). failed: a legutóbbi próba a sikeres mentés után indult, és egy órája nem fejeződött be.
export function backupStatus(h, now = Date.now()) {
  const last = time(h, E.backupLast), attempt = time(h, E.backupAttempt), size = h.states[E.backupSize], mib = parseFloat(size?.state);
  const running = h.states[E.backupState]?.state === "create_backup";
  return { known: last != null, last, next: time(h, E.backupNext), sizeMb: Number.isFinite(mib) ? mib * 1.048576 : null, running,
    late: last != null && now - last > BACKUP_LATE_MS, failed: !running && last != null && attempt != null && attempt > last && now - attempt > HOUR };
}
export const sizeText = (mb) => (mb == null ? "" : mb < 1000 ? `${Math.round(mb)} MB` : `${(mb / 1000).toLocaleString("hu-HU", { maximumFractionDigits: 1 })} GB`);
