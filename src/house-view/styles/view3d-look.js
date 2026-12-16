// A 3D-s nézet kinézete: közös mozgások, telt ikonok, design változók.
import { DESIGN_TOKENS_CSS, iconOnCss } from "../../common/design.js";
import { MARQUEE_CSS } from "../../common/marquee.js";
import { FX_CSS } from "../../common/animations.js";
// Mindig telt rajzú ikonok: szünet, vízcsepp, akku. A lejátszás és a stop kéttónusú rajza ferdén / félbe vágott (a Solar „bold-duotone”), ez a gombon
// hibának látszik: azok vonalasak maradnak, amíg a készletbe nem kerül a tömör („bold”) változatuk.
const SOLID = ["pause", "water", "battery", "battery-50", "battery-alert", "battery-charging"];
const solidCss = (scope) => iconOnCss(scope, SOLID);
// A félig nyitott redőny ikonja (mdi:blinds-horizontal – a redőny ikonja az állást mutatja: lent / félig / fent). A közös készletben
// (icons.js) még nincs ilyen rajz: addig itt, a „blinds-open” / „blinds-closed” vonalvezetésével.
const BLINDS_HALF = (w) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M3.5 5h17M5.5 5v14.5h13V5M5.5 8.6h13M5.5 12.2h13' fill='none' stroke='black' stroke-width='${w}' stroke-linecap='round' stroke-linejoin='round'/></svg>`)}")`;
const blindsHalfCss = (scope) => `${scope} ha-icon[icon="mdi:blinds-horizontal"]{--icon-primary-color:transparent;display:inline-flex;background-color:currentColor;` +
  `-webkit-mask:${BLINDS_HALF(1.5)} center/contain no-repeat;mask:${BLINDS_HALF(1.5)} center/contain no-repeat}`;
export const VIEW3D_LOOK_CSS = `
        /* ---- kinézet ---- */
        ${MARQUEE_CSS}
        /* a közös mozgások rétegei (hullám, szikra, gyűrű) – a választók lencséjének szikráihoz (lens → sparks: .spk) kell; a régi
           kinézet szabályai erősebbek (.pop .rp-ico .burst), azokon nem változtat */
        ${FX_CSS}
        /* ami megy / be van kapcsolva, annak az ikonja telt */
        ${iconOnCss(`.pop :is(.rp-tile.on .rp-ico, .rp-ico.cl.active, .rp-ico.vc.run, .ri.lit, .tvmz.on, .ccb.on, .vrooms button.on)`)}
        ${solidCss(".pop")}
        ${iconOnCss(".mk.boiler", ["pine-tree-fire"])}
        .mk.boiler { padding: 0; font: inherit; color: rgb(var(--d-heat)); }
        .mk.boiler::after { content: ""; position: absolute; inset: -5px; border-radius: 50%; }
        :host([mini]) .mk.boiler { display: none; }
        ${iconOnCss(".mk.asleep", ["power-sleep"])}
        .mk.asleep > ha-icon { color: rgb(150,170,240); }
        ${blindsHalfCss(":host")}

        /* ---- változók: a közös 2026-os értékek + a régi stíluslap változóinak új értéke (ahol ennyi elég, ott nincs külön szabály) ---- */
        :host { ${DESIGN_TOKENS_CSS}
          --glass-blur: var(--d-blur); --line: var(--d-line); --pop-bg: var(--d-pop-bg); --txt-2: var(--d-t2); --txt-3: var(--d-t3);
          --blk-bg: var(--d-surface); --blk-border: 0 solid transparent; --blk-radius: var(--d-r-block); --cam-radius: var(--d-r-block);
          --press-bg: var(--d-pressed); --ico-alpha: .16; }
`;
