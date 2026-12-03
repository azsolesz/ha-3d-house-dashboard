// house-cards – a saját Lovelace-kártyák csomagja. A main-dashboard és a Fűtés / hűtés Debug dashboard használja; minden
// dashboardon betöltődik (Lovelace-erőforrás). A sorrend a mellékhatások (elem-regisztráció) sorrendje.
import "../common/ha-compat.js";
import "../common/animations.js";
import "../common/data.js";
import "../common/glass.js";
import "../common/menu.js";
import "../cards/weather-card.js";
import "../cards/calendar-card.js";
import "../cards/month-card.js";
import "../cards/forecast-card.js";
import "../cards/shopping-card.js";
import "../cards/zigbee-card.js";
import "../cards/settings-card.js";
import "../cards/section-card.js";
import "../cards/device-card.js";
import "../camera/camera.js";
import "../cards/doorbell-card.js";
import "../cards/heating-flow-card.js";
import "../cards/covers-card.js";
import "../cards/clock-card.js"; // az óra-blokk (óra, napvonal, dátum, névnap)
import "../cards/person-card.js";
import "../cards/person-detail-card.js";
import "../cards/guest-wifi-card.js"; // a vendég wifi eszközei a Vendég wifi ablakban
import "../cards/thermostat-tile.js"; // a Fűtés oldal termosztát-csempéje // a személy-ablak (lépés, súly, testösszetétel, telefon, térkép) // a fejléc személy-jelzői (a mushroom-chipek helyett)
// a próbaoldal (www/house/test/) adatai – a csomagban a nevek nem globálisak, ezért egy névtérben
import { VAC_ROOMS, ROOMS, FLOORS, CAMS } from "../common/data.js";
window.hazRender = { VAC_ROOMS, ROOMS, FLOORS, CAMS };
