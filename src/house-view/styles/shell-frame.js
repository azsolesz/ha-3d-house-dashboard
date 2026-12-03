// A keret elrendezése (house-dashboard-impl).
export const SHELL_FRAME_CSS = `
        /* ---- a keret (house-dashboard-impl, korábban a Nappali haz-nappali-ja): csak elrendezés ----
           bare: átlátszó, keret nélküli kártya, kitölti a helyét; place: a kép a --pic-left / --pic-top / --pic-width / --pic-height helyen (a beágyazó
           számolja), a kártya többi része átengedi az érintést (alatta a másik szint is kezelhető); a felugró ablakok rétege a
           teljes kártya. A hő- / páratérkép kapcsolója és színskálája a dashboard dokkjába kerül. pic_mask: a kép maszkja. */
        :host { display: block; height: 100%; } ha-card { background: none !important; border: 0 !important; box-shadow: none !important; height: 100%; }
        ha-card, .wrap { pointer-events: none; }
        .stage { position: absolute; inset: 0; display: block; pointer-events: none; }
        .pic { position: absolute; left: var(--pic-left, 0px); top: var(--pic-top, 0px); width: var(--pic-width, 100%); height: var(--pic-height, 62.5%); pointer-events: auto; isolation: isolate; /* a kép rétegei (a 3D-s vászon mögötti csapadék és köd is) a saját rétegrendjükben maradnak */ }
        .popl > .pop, .camt { pointer-events: auto; }
      `;
