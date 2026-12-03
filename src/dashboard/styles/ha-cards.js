// A beágyazott HA-kártyák közös kinézete.
export const HA_CARDS_CSS = `
      /* a beágyazott HA-kártyák közös kinézete (a card_mod stílusok is ezeket a változókat használják: var(--house-card-bg) …) */
      .hac, .info { --house-card-bg: var(--glass-bg); --house-line: var(--line); --house-radius: var(--r-panel); --house-blur: var(--glass-blur);
        --house-shadow: var(--glass-hl), var(--glass-sh);
        --house-host-sh: none; /* az infó-oszlop görgetődoboz – a kártyán túllógó árnyékot egyenesen levágta (szögletes sarok) */
        --ha-card-background: var(--house-card-bg); --card-background-color: rgba(18,22,30,.96); --ha-card-border-radius: var(--house-radius);
        --ha-card-border-color: var(--house-line); --ha-card-border-width: 1px; --ha-card-box-shadow: var(--house-shadow);
        --primary-text-color: #eef1f5; --secondary-text-color: rgba(255,255,255,.66); --divider-color: rgba(255,255,255,.08);
        --primary-color: var(--c-accent); --accent-color: var(--c-accent); --state-icon-color: #cfd8e3; }`;
