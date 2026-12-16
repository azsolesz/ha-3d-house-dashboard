// =====================================================================================================================
// icons.js – a dashboard saját ikonkészlete (a 2026-os dizájnhoz).
// A Solar készlet (480 Design, CC BY 4.0) kiválasztott ikonjai + néhány saját rajz, soron belüli SVG-ként: nem kell hozzá
// <ha-icon>, betűtípus vagy külön bővítmény, és HA nélkül (próbaoldal) is ugyanúgy rajzolódik.
//
// Minden ikonnak két állapota van: kikapcsolva vonalas, bekapcsolva kéttónusú telt – ugyanaz a forma, ezért az állapotváltás
// nem „ugrik”. A szín a szöveg színe (currentColor), a méret a betűméret (1em): a hívó a font-size-zal és a color-ral állítja.
//
//   iconSvg("sofa-2")        → vonalas (ki)
//   iconSvg("sofa-2", true)  → kéttónusú telt (be)
//   ICON_CSS                 → a .hi osztály alapstílusa; a komponens a saját stíluslapjába illeszti
//
// Új Solar-ikon: tools/data/solar-icons.txt + node tools/build-icons.mjs (a rajzok az icons-solar.js-be kerülnek, GENERÁLT fájl).
// Ami a Solarban nincs meg, az a CUSTOM-ba kerül, a Solar vonalvezetésével (24 × 24-es rács, 1,5-es lekerekített vonal).
// =====================================================================================================================
import { SOLAR } from "./icons-solar.js";
import { warnOnce } from "./ha-compat.js";

// saját rajzok: név → [vonalas, telt]
const LINE = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
const HOUSE = "M3.5 10.8 12 3.8l8.5 7v7.8a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2Z";
// szintválasztó: ház, benne a szint száma (a telt változatban a ház kitöltve, a szám kivágva látszik)
const floor = (digit) => [
  `<g ${LINE}><path d="${HOUSE}"/>${digit}</g>`,
  `<path d="${HOUSE}" fill="currentColor" opacity=".3"/><g ${LINE}><path d="${HOUSE}"/>${digit}</g>`,
];
const solid = (inner) => [`<g fill="currentColor">${inner}</g>`, `<g fill="currentColor">${inner}</g>`]; // telt jel mindkét állapotban
const both = (inner) => [`<g ${LINE}>${inner}</g>`, `<g ${LINE.replace('stroke-width="1.5"', 'stroke-width="2"')}>${inner}</g>`]; // vonalrajz: a telt változat vastagabb vonal
const babyFace = (eyes) => {
  const face = `<circle cx="12" cy="12.6" r="8"/><path d="M4.3 10.6a2 2 0 0 0 0 4M19.7 10.6a2 2 0 0 1 0 4M12 4.6c-1.2-1.6.2-3 1.5-2.4 1 .5.8 2-.3 2.1M10.4 16.2c.8.8 2.4.8 3.2 0"/>${eyes}`;
  return [`<g ${LINE}>${face}</g>`, `<circle cx="12" cy="12.6" r="8" fill="currentColor" opacity=".3"/><g ${LINE}>${face}</g>`];
};
const CUSTOM = {
  // A gyerekszoba két állapotánál csak a szem rajza tér el.
  "baby-awake": babyFace('<g fill="currentColor" stroke="none"><circle cx="8.85" cy="12.35" r="1.15"/><circle cx="15.15" cy="12.35" r="1.15"/></g>'),
  "baby-sleeping": babyFace('<path d="M7.6 12.4c.5.8 2 .8 2.5 0M13.9 12.4c.5.8 2 .8 2.5 0"/>'),
  "floor-0": floor('<ellipse cx="12" cy="14.6" rx="1.9" ry="2.7"/>'),
  "floor-1": floor('<path d="m10.8 13.2 1.6-1.3v5.4"/>'),
  "floor-m1": floor('<path d="M8.6 14.8h2.2M12.9 13.2l1.6-1.3v5.4"/>'),
  close: both('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  check: both('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  // kapu: íves tetejű, léces kétszárnyú kapu; nyitva a két szárny szétnyílik
  gate: both('<path d="M3.5 20V8.2M20.5 20V8.2M3.5 9.5c2.6-2 5.4-3 8.5-3s5.9 1 8.5 3M3.5 20h17M12 6.5V20M7.7 7.4V20M16.3 7.4V20M3.5 14h17"/>'),
  "gate-open": both('<path d="M3.5 20V8.2M20.5 20V8.2M3.5 9.5c1.6-1.2 3.2-2 5-2.5M20.5 9.5c-1.6-1.2-3.2-2-5-2.5M8.5 7V20M15.5 7V20M3.5 20h5M15.5 20h5M3.5 14h5M15.5 14h5"/>'),
  circle: both('<circle cx="12" cy="12" r="8.5"/>'),
  // lejátszás-vezérlők telten (a Solar kéttónusú változata ferdén / félbe vágott, gombon törötten hatott – a terv telt jelei)
  // lejátszás / szünet egy jelben (a „Lejátszás / szünet” gombon)
  "play-pause-solid": solid('<path d="M4 6.6a1 1 0 0 1 1.52-.85l7.1 4.5a1.38 1.38 0 0 1 0 2.34l-7.1 4.5A1 1 0 0 1 4 16.25Z"/><rect x="15" y="5.5" width="2.6" height="13" rx="1.3"/><rect x="19.4" y="5.5" width="2.6" height="13" rx="1.3"/>'),
  "play-solid": solid('<path d="M8 5.6a1 1 0 0 1 1.52-.85l9.6 6.07a1.38 1.38 0 0 1 0 2.36l-9.6 6.07A1 1 0 0 1 8 18.4Z"/>'),
  "pause-solid": solid('<rect x="6.5" y="5" width="4" height="14" rx="1.4"/><rect x="13.5" y="5" width="4" height="14" rx="1.4"/>'),
  "stop-solid": solid('<rect x="6.5" y="6.5" width="11" height="11" rx="2.4"/>'),
  // radiátor: négy tag, két összekötő cső, lábak
  // fényfüzér (ívelt vezeték, három lógó izzó) – a Solarban nincs; a gyerekszoba szobapanelje és a szobaablak használja
  "string-lights": both('<path d="M2.5 5.5c4.5 4.6 14.5 4.6 19 0M6.5 8.6v1.6M12 9.9v1.6M17.5 8.6v1.6"/><circle cx="6.5" cy="12.4" r="2.1"/><circle cx="12" cy="13.7" r="2.1"/><circle cx="17.5" cy="12.4" r="2.1"/>'),
  // WC (oldalnézet: tartály, ülőke, csésze, talp) – a Solarban nincs
  toilet: both('<path d="M4.5 11V4.5A1.5 1.5 0 0 1 6 3h2a1.5 1.5 0 0 1 1.5 1.5V11M3.5 11h17M4.5 11c0 3 1.7 5 4 6l-.5 4h7l-.5-4c3-.9 5-3 5.5-6"/>'),
  radiator: both('<path d="M5 6.5v11M9.7 6.5v11M14.3 6.5v11M19 6.5v11M5 9h14M5 15h14M6.5 17.5V20M17.5 17.5V20"/>'),
  // redőny: felső tok + keret; lent a lamellák, fent csak a felső sor
  "blinds-closed": both('<path d="M3.5 5h17M5.5 5v14.5h13V5M5.5 8.6h13M5.5 12.2h13M5.5 15.8h13"/>'),
  "blinds-open": both('<path d="M3.5 5h17M5.5 5v14.5h13V5M5.5 8.6h13"/>'),
  "door-open": both('<path d="M4.5 20.5h15M7 20.5V5.2a1 1 0 0 1 .8-1l6-1.1a1 1 0 0 1 1.2 1v16.4M15 6h1.5a.5.5 0 0 1 .5.5v14M12 12v1.5"/>'),
  // éjszakai riasztó – a Solar pajzsa, benne a Solar holdja kicsinyítve
  "shield-moon": [`<g ${LINE}><path d="M21 11.99C21 11.42 21 10.9 21 10.42C21 7.22 21 5.62 20.62 5.08C20.25 4.54 18.74 4.03 15.74 3.0L15.16 2.8C13.6 2.27 12.81 2 12 2C11.19 2 10.4 2.27 8.84 2.8L8.26 3.0C5.26 4.03 3.76 4.54 3.38 5.08C3 5.62 3 7.22 3 10.42C3 10.9 3 11.42 3 11.99C3 17.63 7.24 20.37 9.9 21.53C10.62 21.84 10.98 22 12 22C13.02 22 13.38 21.84 14.1 21.53C16.76 20.37 21 17.63 21 11.99Z"/><path d="M12 16.4C14.37 16.4 16.3 14.47 16.3 12.1C16.3 11.9 16 11.87 15.9 12.04C15.41 12.85 14.52 13.39 13.5 13.39C11.96 13.39 10.71 12.14 10.71 10.59C10.71 9.58 11.25 8.69 12.06 8.2C12.23 8.1 12.2 7.8 12 7.8C9.63 7.8 7.7 9.73 7.7 12.1C7.7 14.47 9.63 16.4 12 16.4Z"/></g>`, `<path fill="currentColor" d="M21 11.99C21 11.42 21 10.9 21 10.42C21 7.22 21 5.62 20.62 5.08C20.25 4.54 18.74 4.03 15.74 3.0L15.16 2.8C13.6 2.27 12.81 2 12 2C11.19 2 10.4 2.27 8.84 2.8L8.26 3.0C5.26 4.03 3.76 4.54 3.38 5.08C3 5.62 3 7.22 3 10.42C3 10.9 3 11.42 3 11.99C3 17.63 7.24 20.37 9.9 21.53C10.62 21.84 10.98 22 12 22C13.02 22 13.38 21.84 14.1 21.53C16.76 20.37 21 17.63 21 11.99Z" opacity=".5"/><path fill="currentColor" d="M12 16.4C14.37 16.4 16.3 14.47 16.3 12.1C16.3 11.9 16 11.87 15.9 12.04C15.41 12.85 14.52 13.39 13.5 13.39C11.96 13.39 10.71 12.14 10.71 10.59C10.71 9.58 11.25 8.69 12.06 8.2C12.23 8.1 12.2 7.8 12 7.8C9.63 7.8 7.7 9.73 7.7 12.1C7.7 14.47 9.63 16.4 12 16.4Z"/>`],
  // ventilátor: három lapát a tengely körül
  fan: both('<circle cx="12" cy="12" r="1.6"/><path d="M12 10.4C12 6.5 13.2 4 15.2 4s2.6 2.6.9 4.4c-1 1-2.5 1.6-4.1 2M13.4 12.8c3.4 2 4.9 4.2 3.9 6s-3.5.9-4.2-1.4c-.4-1.4-.2-3 .3-4.6M10.6 12.8c-3.4 2-6.1 1.8-7.1 0s.9-3.6 3.3-3c1.4.3 2.7 1.3 3.8 2.5"/>'),
};

// A meglévő kód mdi-neveinek megfelelője a saját készletben (az ikonbőr ebből készül: common/design.js). Ami itt nincs,
// az az eredeti MDI-ikonnal marad. Több mdi-név mutathat ugyanarra az ikonra.
export const MDI_TO_ICON = {
  // szobák, helyiségek
  sofa: "sofa-2", "bed-king": "bed", bed: "bed", "teddy-bear": "smile-circle", "silverware-fork-knife": "fork-knife", countertop: "chef-hat-minimalistic",
  door: "door-closed", walk: "walking", shower: "bath", toilet: "toilet", "washing-machine": "washing-machine-minimalistic", tree: "tree", desk: "laptop-minimalistic",
  "package-variant": "box", "outdoor-lamp": "lamp", "light-flood-down": "lightbulb", "water-boiler": "fire", cctv: "videocamera-record",
  // szintek, dokk, fejléc
  "home-outline": "home-2", "home-floor-0": "floor-0", "home-floor-1": "floor-1", "home-floor-negative-1": "floor-m1",
  thermometer: "temperature", "water-percent": "waterdrops", gate: "gate", "gate-open": "gate-open", "cart-outline": "cart-large-2",
  "arrow-up": "arrow-up", "arrow-down": "arrow-down", "arrow-left": "alt-arrow-left", stop: "stop-solid", pause: "pause-solid", play: "play-solid",
  "dots-horizontal": "menu-dots", "lightbulb-group-off-outline": "lightbulb-off", "bell-outline": "bell", "bell-badge-outline": "bell-bing", "bell-alert": "bell-bing",
  "shield-off-outline": "shield-minimalistic", "shield-off": "shield-minimalistic", "shield-home": "shield-check", "shield-check": "shield-check",
  "shield-lock": "shield-keyhole", "shield-lock-outline": "shield-keyhole", "shield-moon": "shield-moon", "shield-alert": "shield-warning", "shield-alert-outline": "shield-warning",
  music: "music-note-2", "account-group": "users-group-rounded", wifi: "wi-fi-router-minimalistic", "lock-outline": "lock-keyhole-minimalistic", "view-grid-outline": "widget-2",
  "trash-can-outline": "trash-bin-minimalistic", close: "close", check: "check",
  // szobaablak, kártyák
  lightbulb: "lightbulb", "lightbulb-outline": "lightbulb", "lightbulb-on": "lightbulb", fire: "flame", television: "tv", "robot-vacuum": "smart-vacuum-cleaner-2",
  minus: "minus", plus: "add", fullscreen: "maximize", "chevron-right": "alt-arrow-right", "chevron-left": "alt-arrow-left", "chevron-up": "alt-arrow-up", "chevron-down": "alt-arrow-down",
  water: "waterdrop", "checkbox-multiple-marked-outline": "checklist-minimalistic", "thermometer-lines": "temperature", "weather-windy": "wind",
  "umbrella-outline": "umbrella", "umbrella-closed-outline": "umbrella", alert: "danger-triangle", "map-marker-outline": "map-point", "weather-night": "moon",
  // a teljes készlet (a forrásban előforduló összes mdi-név; ami kimaradt – pl. zigbee –, az szándékosan a régi marad)
  "access-point": "wi-fi-router", "access-point-plus": "wi-fi-router", account: "user-rounded", "air-conditioner": "conditioner-2", "air-filter": "wind",
  "air-humidifier": "waterdrops", "air-purifier": "wind", "alarm-light-outline": "siren-rounded", "alert-circle-outline": "danger-circle", "alert-decagram": "danger",
  "alert-octagon": "danger", "alert-outline": "danger-triangle", "arrow-all": "move", "arrow-oscillating": "sort-horizontal", "arrow-u-left-top": "undo-left",
  "baby-face": "baby-awake", "baby-face-outline": "baby-sleeping",
  autorenew: "refresh", "backspace-outline": "backspace", battery: "battery-full", "battery-50": "battery-half", "battery-alert": "battery-low",
  "battery-alert-variant-outline": "battery-low", "battery-charging": "battery-charge", "bell-off-outline": "bell-off", "bell-ring": "bell-bing", "bell-ring-outline": "bell-bing",
  bicycle: "bicycling", broom: "broom", brush: "flat-brush", "bullhorn-outline": "megaphone", "calendar-alert": "calendar-mark", "calendar-arrow-left": "calendar",
  "calendar-blank-outline": "calendar-minimalistic", "calendar-today": "calendar-date", "calendar-week": "calendar", cancel: "forbidden-circle", car: "car", cat: "cat",
  "cctv-off": "videocamera-off", "chart-line": "graph-up", radar: "radar-2", "check-all": "check-read", "check-circle": "check-circle", "check-circle-outline": "check-circle",
  "checkbox-blank-circle-outline": "circle", "circle-slice-6": "pie-chart-2", "clock-outline": "clock-circle", "cog-outline": "settings", dialpad: "keyboard", dog: "paw",
  "door-open": "door-open", doorbell: "bell", "dots-horizontal-circle-outline": "menu-dots-circle", "eye-off-outline": "eye-closed", fan: "fan", "fast-forward": "rewind-forward",
  "filter-remove-outline": "filter-close", "filter-variant": "filter", "fire-alert": "fire", "fire-off": "fire", fireplace: "bonfire", "fullscreen-exit": "minimize-square",
  "gamepad-round-outline": "gamepad", "gas-burner": "flame", "gate-arrow-left": "gate-open", "gate-arrow-right": "gate", "gesture-tap-button": "cursor", "heat-pump": "conditioner",
  "help-circle-outline": "question-circle", "home-import-outline": "home-2", "hours-24": "clock-circle", "image-filter-hdr": "mountains", "information-outline": "info-circle",
  laptop: "laptop", layers: "layers", lock: "lock-keyhole", magnify: "magnifer", "map-marker-path": "route", "map-marker-question-outline": "map-point-search",
  "menu-down": "alt-arrow-down", microphone: "microphone", "microphone-off": "microphone-off", "microphone-outline": "microphone", monitor: "monitor", "monitor-multiple": "devices",
  "monitor-off": "monitor-off", "motion-sensor": "running-2", motorbike: "scooter", "movie-open": "clapperboard-open", "movie-open-outline": "clapperboard-open",
  "pause-circle-outline": "pause-circle", paw: "paw", "pine-tree-fire": "bonfire", "play-circle-outline": "play-circle", "play-pause": "play-pause-solid", power: "power",
  "power-plug": "plug", "power-plug-off-outline": "plug-off", "power-sleep": "moon-sleep", "power-socket-de": "socket", "power-socket-eu": "socket", printer: "printer",
  radiator: "radiator", "radiator-off": "radiator", recycle: "refresh-circle", "remote-tv": "remote-controller", repeat: "repeat", restart: "restart", rewind: "rewind-back",
  "road-variant": "streets", "robot-vacuum-alert": "smart-vacuum-cleaner-2", "set-top-box": "remote-controller-2", "shield-airplane": "shield-up", "shield-half-full": "shield",
  "shield-sync-outline": "shield-up", "skip-next": "skip-next", "skip-previous": "skip-previous", sleep: "sleeping", snowflake: "snowflake", "snowflake-off": "snowflake",
  "sofa-single-outline": "armchair", speaker: "speaker", "spotlight-beam": "flashlight-on",
  "tablet-dashboard": "tablet", "television-off": "tv", "television-play": "tv", text: "notes-minimalistic", "thermometer-alert": "temperature", "thermometer-off": "temperature-off",
  thermostat: "temperature", "timeline-clock-outline": "history", "toggle-switch-outline": "tuning-2", "tumble-dryer": "washing-machine", "lamp": "lamp", "lamp-outline": "lamp", "string-lights": "string-lights", "string-lights-off": "string-lights", "weather-cloudy": "cloud", "thermometer-water": "waterdrop", gauge: "speedometer-middle", "weather-sunny-alert": "sun", "tune-variant": "tuning-2",
  "volume-high": "volume-loud", "volume-medium": "volume-small", "volume-minus": "volume-small", "volume-mute": "muted", "volume-off": "volume-cross", "volume-plus": "volume-loud",
  "water-alert": "waterdrops", "weather-lightning": "cloud-bolt", "weather-partly-cloudy": "cloud-sun-2", "weather-snowy": "cloud-snowfall", "window-open-variant": "window-frame",
  "window-shutter": "blinds-closed", "window-shutter-alert": "blinds-closed", "window-shutter-open": "blinds-open",
  // az élő átnézés után – a Több oldalak, ablakok és a konfig maradék mdi-ikonjai; a szárító külön
  // rajzot kap, nem a mosógépét
  "account-voice": "user-speak", "alarm": "alarm", "album": "vinyl-record", "arrow-up-bold": "arrow-up", "atom": "atom", "battery-10": "battery-low",
  "battery-100": "battery-full", "battery-20": "battery-low", "battery-30": "battery-half", "battery-40": "battery-half", "battery-60": "battery-half",
  "battery-70": "battery-full", "battery-80": "battery-full", "battery-90": "battery-full", "battery-charging-10": "battery-charge",
  "battery-charging-100": "battery-charge", "battery-charging-20": "battery-charge", "battery-charging-30": "battery-charge",
  "battery-charging-40": "battery-charge", "battery-charging-50": "battery-charge", "battery-charging-60": "battery-charge",
  "battery-charging-70": "battery-charge", "battery-charging-80": "battery-charge", "battery-charging-90": "battery-charge",
  "battery-charging-outline": "battery-charge", "battery-heart-variant": "battery-full", "battery-outline": "battery-low", "bell-sleep-outline": "bell-off",
  "blinds-horizontal": "blinds-closed", "bluetooth-audio": "bluetooth-wave", "brightness-4": "moon", "brightness-6": "sun", "brush-variant": "flat-brush",
  "bug-outline": "bug", "bullhorn": "megaphone", "calendar-month": "calendar", "cellphone-sound": "smartphone-vibration", "circle-double": "record-circle",
  "circle-outline": "circle", "cpu-64-bit": "cpu", "creation-outline": "magic-stick-3", "devices": "devices", "doorbell-video": "videocamera-record",
  "dots-grid": "widget", "ear-hearing": "headphones-round-sound", "equalizer": "tuning-2",
    "fan-auto": "fan", "fan-clock": "fan", "flash": "bolt", "lightning-bolt": "bolt",
    "heat-pump-outline": "conditioner", "receipt-text-outline": "notes-minimalistic", /* Energia oldal */
    "undo-variant": "undo-left", /* Számlák ablak (visszavonás) */
  "hand-back-left": "hand-stars", "hand-back-right": "hand-stars", "hand-clap": "hand-heart", "hand-wave": "hand-shake", "harddisk": "ssd-square",
  "head-cog-outline": "cpu-bolt", "headphones": "headphones-round", "heart-pulse": "heart-pulse", "home-export-outline": "logout-2",
  "led-on": "lightbulb-bolt", "led-strip": "lightbulb-minimalistic", "led-strip-variant": "lightbulb-minimalistic", "lightbulb-auto-outline": "lightbulb-bolt",
  "lightbulb-on-outline": "lightbulb", "map-marker-distance": "route", "memory": "cpu-bolt", "message-outline": "chat-round",
  "message-reply-text-outline": "chat-round-dots", "microphone-message": "microphone-3", "microphone-plus": "microphone", "monitor-shimmer": "monitor",
  "moon-waning-crescent": "moon", "music-note": "music-note", "pac-man": "gamepad", "party-popper": "confetti", "power-plug-outline": "plug-circle",
  "refresh": "refresh", "remote": "remote-controller", "restart-alert": "restart", "robot-outline": "magic-stick-3",
  "robot-vacuum-variant": "smart-vacuum-cleaner-2", "run-fast": "running", "sawtooth-wave": "pulse", "server": "server", "server-network": "server-path",
  "shoe-print": "walking", "signal-cellular-3": "signal-high", "sine-wave": "pulse-2", "speaker-message": "speaker",
  "speaker-multiple": "speaker-minimalistic", "speaker-wireless": "smart-speaker", "spotify": "music-notes", "stairs-up": "double-alt-arrow-up",
  "surround-sound": "speaker-minimalistic", "tablet": "tablet", "thumb-down": "dislike", "thumb-up": "like", "timer-alert-outline": "stopwatch",
  "timer-outline": "stopwatch", "timer-sand": "hourglass", "trash-can": "trash-bin-trash", "usb-port": "usb", "volume-low": "volume-small",
  "volume-source": "volume-loud", "water-outline": "waterdrop", "water-sync": "refresh-circle", "waveform": "soundwave", "waves": "soundwave",
  "weather-hail": "cloud-snowfall", "wifi-off": "wi-fi-router-minimalistic", "window-shutter-auto": "blinds-closed", "wrench-clock-outline": "wrench",
  "zigbee": "routing-2",
};

export const ICON_CSS = `.hi { width: 1em; height: 1em; flex: none; display: block; overflow: visible; }`;

// az ikon adat-URL-ként (CSS-maszkhoz: a szín ott a festett elemé, a rajzból csak az átlátszóság számít)
export function iconDataUrl(name, on = false) {
  const pair = SOLAR[name] || CUSTOM[name];
  if (!pair) return "";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' color='black'>${pair[on ? 1 : 0].replace(/"/g, "'")}</svg>`;
  return `url("data:image/svg+xml,${svg.replace(/%/g, "%25").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E").replace(/\s+/g, " ")}")`;
}

// van-e ilyen ikon (a hívó tartalékra válthat, pl. a beállításban megadott mdi: ikonra; az ikonbőr csak a meglévőkre tesz szabályt)
export const hasIcon = (name) => !!(SOLAR[name] || CUSTOM[name]);

// áthúzott („nincs / ki”) változat egy Solar-rajzból: a vonal alatt rés (maszk), a telt változatban is vonalas, mint a both()
const slashed = (name) => {
  const id = `sl-${name}`, cut = `<mask id="${id}"><rect width="24" height="24" fill="#fff"/><path d="M3.5 3.5l17 17" stroke="#000" stroke-width="4.5" stroke-linecap="round"/></mask>`;
  const line = SOLAR[name][0], bar = (w) => `<path d="M3.5 3.5l17 17" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round"/>`;
  return [`${cut}<g mask="url(#${id})">${line}</g>${bar(1.5)}`, `${cut}<g mask="url(#${id})">${line}</g>${bar(1.5)}`];
};

// „lit” változat a kéttónusú pajzsokból – a test teljesen telt, a belső jel (hold, kulcslyuk …) kivágva. A dokk élesített
// riasztógombja használja: a Solar 50%-os teste a sötét üveglencsén fakó, sötétes lenne. Feltétel: az „on”
// rajz első útvonala a test (opacity=".5"), a többi a jel.
const lit = (name) => {
  const [line, on] = SOLAR[name] || CUSTOM[name], parts = on.match(/<path[^>]*\/>/g), id = `lt-${name}`;
  const glyph = parts.slice(1).join("").replace(/fill="currentColor"/g, 'fill="#000"');
  return [line, `<mask id="${id}"><rect width="24" height="24" fill="#fff"/>${glyph}</mask><g mask="url(#${id})">${parts[0].replace(/ opacity="\.5"/, "")}</g>`];
};

// más rajzból képzett ikonok: név → [alaprajz, képző]. A szobapanel csomagja csak a használt rajzokat viszi (build-house.mjs, a sorokat
// innen olvassa ki – a formájuk maradjon "név": ["alap", képző]); hiányzó alaprajznál a képzett ikon kimarad, és nem áll meg a modul.
/** @type {Record<string, [string, (name: string) => string[]]>} */
const DERIVED = {
  "temperature-off": ["temperature", slashed], // „nincs adat” (a sima hőmérő úgy hatna, mintha mérne)
  "plug-off": ["plug", slashed],               // „nincs áram”
  "shield-moon-lit": ["shield-moon", lit],
  "shield-keyhole-lit": ["shield-keyhole", lit],
  "shield-check-lit": ["shield-check", lit],
  "shield-up-lit": ["shield-up", lit],
};
for (const [name, [base, make]] of Object.entries(DERIVED)) if (hasIcon(base)) CUSTOM[name] = make(base);

// az ikon SVG-je szövegként; ismeretlen névre üres kör (és egyszeri figyelmeztetés), hogy a hiány látsszon, de semmi ne törjön el
export function iconSvg(name, on = false) {
  const pair = SOLAR[name] || CUSTOM[name];
  if (!pair) warnOnce("icon:" + name, `ismeretlen ikon: ${name} (tools/data/solar-icons.txt vagy common/icons.js CUSTOM)`);
  const body = pair ? pair[on ? 1 : 0] : `<circle cx="12" cy="12" r="8.5" ${LINE} stroke-dasharray="2 3"/>`;
  return `<svg class="hi" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
