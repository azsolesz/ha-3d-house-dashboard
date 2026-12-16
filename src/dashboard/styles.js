// house-dashboard-impl – a keret CSS-e. A CSS darabjai a styles/ mappában vannak (tokens, fejléc, dokk, riasztó, oldalak, telefon, „kinézet 2026” stb.);
// itt a régi sorrendben fűződnek össze.
import { TOKENS_CSS } from "./styles/tokens.js";
import { HA_CARDS_CSS } from "./styles/ha-cards.js";
import { WEATHER_BG_CSS } from "./styles/weather-bg.js";
import { HEADER_CSS } from "./styles/header.js";
import { NOTIFICATIONS_CSS } from "./styles/notifications.js";
import { INFO_COLUMN_CSS } from "./styles/info-column.js";
import { DOCK_CSS } from "./styles/dock.js";
import { ALARM_CSS } from "./styles/alarm.js";
import { MORE_PANEL_CSS } from "./styles/more-panel.js";
import { PIN_CSS } from "./styles/pin.js";
import { CHIP_SHEET_CSS } from "./styles/chip-sheet.js";
import { PAGES_CSS } from "./styles/pages.js";
import { BUBBLES_CSS } from "./styles/bubbles.js";
import { PHONE_CSS } from "./styles/phone.js";
import { LOOK_BASE_CSS } from "./styles/look-base.js";
import { LOOK_HEADER_CSS } from "./styles/look-header.js";
import { LOOK_DOCK_CSS } from "./styles/look-dock.js";
import { LOOK_ALARM_CSS } from "./styles/look-alarm.js";
import { LOOK_MORE_PIN_CSS } from "./styles/look-more-pin.js";
import { LOOK_PAGES_CSS } from "./styles/look-pages.js";

// a keret stíluslapja: a _build írja a shadowRoot-ba, a keret HTML-je elé
export const DASHBOARD_CSS = TOKENS_CSS +
  HA_CARDS_CSS +
  WEATHER_BG_CSS +
  HEADER_CSS +
  NOTIFICATIONS_CSS +
  INFO_COLUMN_CSS +
  DOCK_CSS +
  ALARM_CSS +
  MORE_PANEL_CSS +
  PIN_CSS +
  CHIP_SHEET_CSS +
  PAGES_CSS +
  BUBBLES_CSS +
  PHONE_CSS +
  LOOK_BASE_CSS +
  LOOK_HEADER_CSS +
  LOOK_DOCK_CSS +
  LOOK_ALARM_CSS +
  LOOK_MORE_PIN_CSS +
  LOOK_PAGES_CSS;
