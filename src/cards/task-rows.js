import { escapeHtml } from "../common/core/format.js";

// =====================================================================================================================
// task-rows.js – a napi feladatok sora, a főoldal naptárának (house-calendar-card) és a havi naptárnak (house-month-card) közös része;
// a személy körképe (avatarHtml) az eseménysoré is.
// A sor az eseménysor (calendar-card.js eventRowHtml) mintája: bal szélén a személy színe, a „idő” oszlop helyén a pipálható kör, a cím, a személy
// körképe. A kör 44 × 44 px-es gomb (érintési méret), benne a 24 px-es gyűrű; kipipálva a személy színével telt, pipával, a cím áthúzva.
// Elmaradt (nyitott, a napja elmúlt): a gyűrű halvány piros, alatta „elmaradt”.
// Adat: common/domain/tasks.js; a pipálás és a felvétel: common/task-feed.js (todo.update_item / add_item a feladat saját listáján).
// =====================================================================================================================

// a személy körképe: kezdőbetű, rajta a fotó (ha van); a gyűrű a naptár színe (--ec)
export const avatarHtml = (cal, h) => {
  const pic = cal.person && h?.states[cal.person]?.attributes.entity_picture;
  return `<span class="av" title="${escapeHtml(cal.name || "")}">${escapeHtml((cal.name || "?")[0])}${pic ? `<img src="${escapeHtml(pic)}" alt="" onerror="this.remove()">` : ""}</span>`;
};

// t: common/domain/tasks.js readTasks eleme; cal: a hozzá tartozó naptár-beállítás (név, szín, személy); overdue: elmaradt
export const taskRowHtml = (t, cal, h, overdue = false, desc = true) => {
  const sub = [overdue ? "elmaradt" : "", desc ? t.desc.split("\n")[0] : ""].filter(Boolean).join(" · ");
  return `<div class="tk${t.done ? " done" : ""}${overdue ? " od" : ""}" data-t="${escapeHtml(t.uid)}" style="--ec:${escapeHtml(cal.color || "#e6c27a")}">` +
    `<button class="ck" aria-label="${t.done ? "Mégsem kész" : "Kész"}" aria-pressed="${t.done}"><span><ha-icon icon="mdi:check"></ha-icon></span></button>` +
    `<div class="mn"><b>${escapeHtml(t.text)}</b>${sub ? `<small${overdue ? ' class="od"' : ""}>${escapeHtml(sub)}</small>` : ""}</div>${avatarHtml(cal, h)}</div>`;
};

// a sor stílusa (az eseménysor .mn / .av szabályaival együtt használandó: EVENT_ROW_CSS, EVENT_SKIN_CSS)
export const TASK_ROW_CSS = `
      .tk { position: relative; display: grid; grid-template-columns: 60px minmax(0, 1fr) 26px; align-items: center; gap: 10px; min-height: 44px; box-sizing: border-box;
        overflow: hidden; margin-bottom: 6px; padding: 8px 10px 8px 14px; border-radius: 14px; box-shadow: inset 0 0 0 1px rgba(255,255,255,.11); }
      .tk::before { content: ""; position: absolute; left: 0; top: 7px; bottom: 7px; width: 3px; border-radius: 0 3px 3px 0; background: var(--ec); }
      .tk .ck { position: relative; width: 44px; height: 44px; margin: -8px 0 -8px -10px; display: grid; place-items: center; border: 0; padding: 0; background: none;
        color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
      .tk .ck span { width: 24px; height: 24px; box-sizing: border-box; border-radius: 50%; display: grid; place-items: center; --mdc-icon-size: 16px;
        box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--ec) 75%, transparent); color: transparent; transition: background .2s, box-shadow .2s, color .2s; }
      .tk .ck span ha-icon { display: flex; width: 16px; height: 16px; }
      .tk.done .ck span { background: var(--ec); box-shadow: none; color: #12151b; }
      .tk.done .mn b { text-decoration: line-through; color: var(--d-t2); font-weight: 500; }
      .tk.done .av { opacity: .55; }
      .tk.od .ck span { box-shadow: inset 0 0 0 2px rgba(var(--d-crit), .7); }
      .tk .mn small.od { color: rgba(var(--d-crit), .85); }`;

