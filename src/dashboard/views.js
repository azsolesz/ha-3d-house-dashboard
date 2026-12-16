// A keret nézetei (külön a floors.js-ből, hogy az önálló részek ne húzzák be a szintek kezelőjét).
// A nézetek: mind house-3d-view, a valódi szinttel; a választó gombjainak felirata és ikonja.
// A main-dashboardon nincs 2D – csak a forgatható nézetek (Kívül, Földszint, Emelet), az alapnézet a
// Földszint (indításkor és 1 perc tétlenség után)
export const VIEW_FLOOR = { k3: "kulso", f3: "foldszint", e3: "emelet" };
export const VIEW_LABELS = { k3: ["Kívül", "mdi:home-outline"], f3: ["Földszint", "mdi:home-floor-0"], e3: ["Emelet", "mdi:home-floor-1"] };
