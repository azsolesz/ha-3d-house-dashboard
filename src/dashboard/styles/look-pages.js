// Kinézet: oldalak és kártyák.
export const LOOK_PAGES_CSS = `
      /* ---- oldalak: a cím az ablakok címének stílusában (félkövér), a vissza gomb üvegkorong keret nélkül; görgetve a fejléc sötét üvegsáv ---- */
      /* nyugalomban (átlátszó fejléc) a fehér cím világos égen gyengén olvasható volt (Beállítások, Redőnyök, Fűtés) – halk árnyék a
         betűkön és egy lefelé elfogyó sötétítés a fejléc mögött; görgetve (sötét üvegsáv) a sötétítés eltűnik (csak átlátszóság vált) */
      .pg-h::before { content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none;
        background: linear-gradient(180deg, rgba(8,10,14,.34), rgba(8,10,14,.16) 60%, rgba(8,10,14,0)); transition: opacity .3s; }
      .page.sc .pg-h::before { opacity: 0; }
      .page.sc .pg-h h1 { text-shadow: none; }
      /* a kártyák beúszása alatt (house-dashboard.js _pageCardMotion: .mv) az üveg elmosás nélküli sötét felület – a beúszó (átlátszó)
         kártyaelem alatt az elmosás semmit nem látott, a kártya teljesen átlátszó volt, a végén hirtelen üveg lett */
      .pg-b .hac > .mv { --house-card-bg: var(--d-moving-bg); --ha-card-background: var(--d-moving-bg); --house-blur: none; --ha-card-backdrop-filter: none; }

      /* ---- buborékok: sötét üvegkapszula keret nélkül; a „végzett” buborék zölddel színezve + gyűrű; a Visszavonás elsődleges gomb ---- */
      .vdone > ha-icon { color: rgb(var(--d-ok)); }
      .vdone b { font-size: 16px; }
      .vdone small { font-size: 13px; color: var(--d-t2); }
      .snack button { font-size: 15px; background: rgba(var(--d-accent), .20); box-shadow: inset 0 0 0 1px rgba(var(--d-accent), .5); transition: transform .12s ease-out; }
      .snack button:active { background: rgba(var(--d-accent), .30); transform: scale(.96); }

      /* ---- telefon (keskeny keret) ---- */
      .fr.narrow .hb { width: 44px; height: 44px; margin-left: 8px; --mdc-icon-size: 22px; }
      .fr.narrow .db.cv .ud { height: 48px; margin: -4px 0; }
      .fr.narrow .db.cv .ud button { width: 46px; border-radius: 20px; }
      /* telefonon az „Összes redőny” gombjai 40 × 40 px-esek lettek (a régi 44 × 38): a csempe szélessége (max-width: 100%) a 4 px-es
         belső margóval és réssel összenyomta őket. Most a csempe szélesebb (flex 1,5 → 1,7), a belső margó és a rés 2 px: 390 px-en 46 × 44, 360 px-en
         42 × 44 px – minden szélességen legalább akkora, mint a régi (390: 44, 360: 40,4 px széles) */
      .fr.narrow .db.cv { flex: 1.7; }
      .fr.narrow .db.cv .ud { padding: 2px; gap: 2px; }
      .fr.narrow .db.cv .ud button { border-radius: 22px; }
      /* a keskenyebb szomszéd csempén a „Bevásárlás” és az „Összes redőny” felirat szinte összeért – ahol nem fér el térközzel, a rövid
         felirat („Lista”, ill. „Redőnyök”; a küszöb a felirat szélessége 12 px-en + ~2 px szélenként: 62,7 / 85,4 px) */
      @container (max-width: 65px) { .fr.narrow .db[data-act="shopping"] .lb .f { display: none; } .fr.narrow .db[data-act="shopping"] .lb .s { display: inline; } }
      @container (max-width: 92px) { .fr.narrow .db.cv .lb .f { display: none; } .fr.narrow .db.cv .lb .s { display: inline; } }
      .fr.narrow.land .more button .mi { width: 36px; height: 36px; }
      .fr.narrow.land .more button .ct { left: 32px; top: 2px; }
      /* a telefonos szintsáv: üvegkapszula keret nélkül (a lencse fent, a dokkéval közös) */
      .nseg button:not(.on):active { background: var(--d-surface); }

      /* ---- mérőcsík (?perf, fejlesztői): csak a sarok igazodik ---- */

      /* ---- a Kívül nézet kameracsempéi: blokk-sarok (18 px), keret nélkül; a név sötét üveglapkán ---- */
      .ct3 .lb i { background: rgb(var(--d-ok)); box-shadow: 0 0 6px rgba(var(--d-ok), .8); }
      /* értesítés nélkül nincs csengő (state-render.js: .bell.none) */
      .hb.bell.none { display: none; }

      /* ---- a Több oldalain (.pg-b) a HA- és HACS-kártyák (stack-in, mini-graph, better-thermostat, HA tile, entities, Mushroom) a
         2026-os dizájnhoz igazodnak – card_mod nélkül, csak a nyilvános témaváltozókkal. A .hac szabálya (styles.js) ugyanezeket a változókat a
         rács elemén állítja, ezért itt is a rácson (.pg-b .hac, erősebb választó) – a leszármazottak innen öröklik. A meglévő card_mod stílusok a
         --house-* változókat olvassák, azok a .hac-é maradnak (üveg, keret, sarok, árnyék). ---- */
      .pg-b .hac {
        /* kártya (ha-card): a .hac üvege, sarka és árnyéka marad; a keret a 2026-os halványabb vonala. (A --ha-card-backdrop-filter szándékosan
           NINCS itt: a beágyazott kártyákra – stack-in → mini-graph – is ráöröklődne, a kettős elmosás a kártyát besötétítette) */
        --ha-card-border-color: var(--d-line);
        /* szöveg: másodlagos .72, harmadlagos .5 (--d-t2 / --d-t3; a színek a közös --d-* hármasokból: DESIGN_TOKENS_CSS, a keret :host-ján); a betű a keret Inter-je */
        --secondary-text-color: var(--d-t2); --ha-font-family-body: var(--house-font, Inter, system-ui, sans-serif);
        --ha-card-header-font-size: 16px; --ha-card-header-color: #fff;
        /* állapotszínek a jelentésük szerint (lámpa, fűtés, hűtés, redőny, eszköz, figyelmeztetés, ki) */
        --state-icon-color: rgb(var(--d-off)); --state-inactive-color: rgb(var(--d-off)); --state-active-color: rgb(var(--d-accent));
        --state-light-on-color: rgb(var(--d-light)); --state-light-active-color: rgb(var(--d-light));
        --state-climate-heat-color: rgb(var(--d-heat)); --state-climate-cool-color: rgb(var(--d-cool)); --state-climate-heat_cool-color: rgb(var(--d-heat));
        --state-climate-dry-color: rgb(var(--d-hum)); --state-climate-fan_only-color: rgb(var(--d-device)); --state-climate-auto-color: rgb(var(--d-ok));
        --state-climate-off-color: rgb(var(--d-off)); --state-climate-active-color: rgb(var(--d-heat)); --state-climate-inactive-color: rgb(var(--d-off));
        --state-cover-active-color: rgb(var(--d-cover)); --state-cover-open-color: rgb(var(--d-cover)); --state-cover-opening-color: rgb(var(--d-cover)); --state-cover-closing-color: rgb(var(--d-cover));
        --state-binary_sensor-active-color: rgb(var(--d-warn)); --state-switch-active-color: rgb(var(--d-device)); --state-media_player-active-color: rgb(var(--d-device));
        --state-fan-active-color: rgb(var(--d-hum)); --state-humidifier-active-color: rgb(var(--d-hum)); --state-vacuum-active-color: rgb(var(--d-hum));
        --warning-color: rgb(var(--d-warn)); --error-color: rgb(var(--d-crit)); --success-color: rgb(var(--d-ok)); --info-color: rgb(var(--d-cool));
        --disabled-color: rgba(255,255,255,.28); --divider-color: var(--d-line);
        /* HA tile: kerek ikonkör, a szöveg 15/600 és 13 (másodlagos .72) */
        --tile-icon-border-radius: 50%; --ha-tile-icon-border-radius: 50%; --tile-icon-opacity: .16; --tile-icon-hover-opacity: .22;
        --tile-info-primary-font-size: 15px; --tile-info-primary-font-weight: 600; --tile-info-primary-letter-spacing: -.005em; --tile-info-primary-color: #fff;
        --tile-info-secondary-font-size: 13px; --tile-info-secondary-color: var(--d-t2);
        --ha-tile-info-primary-font-size: 15px; --ha-tile-info-primary-font-weight: 600; --ha-tile-info-primary-letter-spacing: -.005em; --ha-tile-info-primary-color: #fff;
        --ha-tile-info-secondary-font-size: 13px; --ha-tile-info-secondary-color: var(--d-t2);
        /* mini-graph-card: a cím félkövér, a régi széles betűköz nélkül (a méretét a kártya adja); a pontok kitöltése az üveg sötétje (a vonal színe a
           kártya card_mod-jából jön: --dynamic-graph-color, a ház színei) */
        --mcg-title-letter-spacing: -.01em; --mcg-title-font-weight: 600; --primary-background-color: rgb(18,22,30); --mcg-hover: var(--d-raised);
        /* better-thermostat (ha a kártyája oldalra kerül): fűtés / hűtés / ki / nyári mód a ház színeivel, a −/+ és a menü kapszula */
        --bt-color-heat: rgb(var(--d-heat)); --bt-color-cool: rgb(var(--d-cool)); --bt-color-grey: rgb(var(--d-off)); --bt-color-summer: rgb(var(--d-warn));
        --bt-color-eco: rgb(var(--d-ok)); --bt-badge-background: rgba(18,22,30,.9);
        /* Mushroom: ikonkör kerek, gombok kapszulák, chipek keret nélküli halvány kitöltéssel, színek a ház palettájából */
        --mush-card-primary-font-size: 15px; --mush-card-primary-font-weight: 600; --mush-card-primary-letter-spacing: -.005em; --mush-card-primary-color: #fff;
        --mush-card-secondary-font-size: 13px; --mush-card-secondary-font-weight: 400; --mush-card-secondary-color: var(--d-t2);
        --mush-title-font-weight: 300; --mush-subtitle-color: var(--d-t3); --mush-subtitle-font-size: 12px; --mush-subtitle-font-weight: 600; --mush-subtitle-letter-spacing: .09em;
        --mush-icon-border-radius: 50%; --mush-control-border-radius: var(--d-r-pill); --mush-control-height: 44px; --mush-badge-border-radius: var(--d-r-pill);
        --mush-chip-background: var(--d-raised); --mush-chip-border-width: 0; --mush-chip-border-color: transparent; --mush-chip-border-radius: var(--d-r-pill);
        --mush-chip-box-shadow: none; --mush-chip-font-weight: 500;
        --mush-rgb-state-light: var(--d-light); --mush-rgb-state-climate-heat: var(--d-heat); --mush-rgb-state-climate-cool: var(--d-cool); --mush-rgb-state-climate-off: var(--d-off);
        --mush-rgb-state-climate-idle: var(--d-off); --mush-rgb-state-cover-open: var(--d-cover); --mush-rgb-state-cover-closed: var(--d-off);
        --mush-rgb-state-fan: var(--d-hum); --mush-rgb-state-humidifier: var(--d-hum); --mush-rgb-state-vacuum: var(--d-hum); --mush-rgb-state-media-player: var(--d-device);
        --mush-rgb-state-entity: var(--d-accent); --mush-rgb-disabled: var(--d-off); --mush-rgb-success: var(--d-ok); --mush-rgb-warning: var(--d-warn);
        --mush-rgb-danger: var(--d-crit); --mush-rgb-info: var(--d-cool); }
`;
