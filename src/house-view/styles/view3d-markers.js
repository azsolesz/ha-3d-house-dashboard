// Jelölők, házon lévő feliratok és értesítések a 3D-s nézetben.
export const VIEW3D_MARKERS_CSS = `
        /* =========================== jelölők, feliratok a házon (az állapotgyűrű és az ikon színe változatlan) =========================== */
        .mk:not(.sel):not(.warn):not(.crit) { border-color: var(--d-line); }
        .cdot:not(.on):not(.person):not(.obj):not(.sel) { border-color: var(--d-line); }
        .cdot.obj .lbl { box-shadow: inset 0 0 0 1px rgba(255,255,255,.22); }
        /* a napló jelvénye: keret nélkül; ha személy is volt: arany háttér, sötét szám (a közös számláló-jelvény) */
        /* előnézet a kamerajelölő hosszú nyomására */

        /* =========================== értesítések =========================== */
        /* személyészlelés élőképe */
        .cti { width: 48px; height: 48px; --mdc-icon-size: 25px; border: 0; background: rgba(var(--d-off), .16); color: rgb(var(--d-off)); }
        .ctt b { font-size: 16px; }
        .ctt small { font-size: 13px; opacity: 1; color: var(--d-t2); }
        /* „Poros végzett” buborék */
        .vdone b { font-size: 15px; }
        .vdone small { font-size: 13px; }
`;
