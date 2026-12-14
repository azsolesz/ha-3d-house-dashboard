// Kinézet: chip-sorok, ikonbőr, változók.
import { DESIGN_TOKENS_CSS, iconOnCss } from "../../common/design.js";
import { MARQUEE_TURNS } from "../../common/marquee.js";
import { MDI_TO_ICON, iconDataUrl } from "../../common/icons.js";
// a keretben előforduló ikonok, amelyek „bekapcsolva” telt rajzot kapnak (az iconOnCss csak ezekre ír szabályt – a teljes készletre
// több száz szabály lenne); új jelző-ikon esetén ide kell felvenni
const ON_ICONS = `account-group baby-face-outline bell-outline bell-badge-outline bell-alert gate gate-open home-floor-0 home-floor-1 home-floor-negative-1 home-outline
  thermometer water-percent shield-airplane shield-alert shield-alert-outline shield-check shield-half-full shield-home shield-lock shield-lock-outline
  shield-moon shield-off shield-off-outline shield-sync-outline lock-outline check-circle robot-vacuum battery-alert door-open fire-alert music pause
  pine-tree-fire radiator-off sleep stop tumble-dryer washing-machine water-alert weather-night window-open-variant`.split(/\s+/);
export const LOOK_BASE_CSS = `
      /* kinézet */
      /* („A”): a személyek és a csengő az óra-blokk alatt, a bal oszlopban (layout.js: fr.side-hdr) – sorrend: személyek, csengő, zene-chip */
      .fr.side-hdr .hdr { left: 0; right: auto; height: auto; padding: 0 8px 0 14px; gap: 10px; align-items: center; }
      .fr.side-hdr .hdr .sp { display: none; }
      /* egy sorban, ebben a sorrendben: csengő (ha van értesítés), személyek, zene-chip. Az új sor a személyek alatt (11-21) megszűnt – a zene-chip a sor maradék helyét kapja (header.js fitMusicChip: az infó-oszlopig) */
      .fr.side-hdr .hdr { flex-wrap: nowrap; }
      .fr.narrow.side-hdr .hdr { align-items: flex-start; } /* telefonon a kör alatti felirat magasabbá teszi a személyek dobozát: a csengő a körökkel egy vonalban marad */
      .fr.side-hdr .hdr .hb { order: 1;  margin: 0; } .fr.side-hdr .hdr .hdrc { order: 2; } .fr.side-hdr .hdr .chip.np { order: 3;  margin-right: 0; }
      /* a chipek futószövege a közös fajta (common/marquee.js: oda-vissza, két kör, utána az elején megáll „…”-tal) */
      /* a kétsoros chip második sora, mint a.sub */
      .chip :is(.tx, .l2).mqb.run { text-overflow: clip; -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 14px), transparent); mask-image: linear-gradient(90deg, #000 calc(100% - 14px), transparent); }
      .chip :is(.tx, .l2).mqb.run > .mq { padding-left: 0; animation: mqpp var(--mqt, 6s) ease-in-out ${MARQUEE_TURNS} alternate both; }
      @keyframes mqpp { 0%, 18% { transform: translateX(0); } 82%, 100% { transform: translateX(var(--mqx, 0px)); } }
      @media (prefers-reduced-motion: reduce) { .chip :is(.tx, .l2).mqb.run > .mq { animation: none; } }
      /* ---- ikonbőr: a <ha-icon>-ok Solar-rajzát az adoptSharedStyles(árnyék-DOM) veszi fel a keret árnyék-DOM-jába (megosztott stíluslap, common/design.js) ---- */
      /* telt (kéttónusú) rajz annak, ami be van kapcsolva / jelez: a kiválasztott szint és térkép, a chipek korongja, a jelző csengő, a nyitott
         kapu, az élesített riasztó, a bekapcsolt Több-gomb, az élesítő ablak módjai, a PIN-ablak fejléce, a „végzett” buborék */
      ${iconOnCss(`:is(.seg button.on, .nseg button.on, .chip .ic, .hb.warn, .hb.crit, .db.gate.open, .db.alarm.on, .db.alarm.trig, .db.alarm.pend, .more button.on, .pin .al-m .ai, .pin-h, .vdone)`, ON_ICONS)}
      /* az élesített riasztógomb pajzsa telt, a jel kivágva („-lit”, icons.js) – a kéttónusú 50%-os test a lencsén fakó volt */
      ${["shield-lock", "shield-moon", "shield-home", "shield-airplane"].map((m) => `.db.alarm.on > ha-icon[icon="mdi:${m}"] { -webkit-mask-image: ${iconDataUrl(`${MDI_TO_ICON[m]}-lit`, true)}; mask-image: ${iconDataUrl(`${MDI_TO_ICON[m]}-lit`, true)}; }`).join("\n      ")}

      /* ---- változók: a közös 2026-os értékek (--d-*), erősebb elmosás, halványabb vonal ---- */
      :host { ${DESIGN_TOKENS_CSS}
        --glass-blur: var(--d-blur); --line: var(--d-line); --line-2: rgba(255,255,255,.12); --txt-2: var(--d-t2);
        --d-glass-sh: 0 6px 18px rgba(0,0,0,.3); /* a háttér fölött lebegő üveg árnyéka (mint a személy-jelzőé) */
        --d-moving-bg: rgba(18,22,28,.86); /* mozgó üveg: elmosás nélkül, sötétebben (a közös .mv minta) */ }
      /* a próbaoldal helyőrző kártyája: szaggatott keret helyett halvány blokk */
`;
