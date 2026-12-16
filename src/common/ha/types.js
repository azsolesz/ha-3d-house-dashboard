// =====================================================================================================================
// common/ha/types.js – a HA frontend hass-objektumának az a része, amelyet a dashboard használ.
// Csak típusleírás (futáskor üres modul). A HassApi a domain-réteg Hass típusára épül (core/state.js: states), és mindent, amit a HA egy
// frissítéssel elvehet, nem kötelezőként ír le – a common/ha/* függvényei ezért minden mezőt ellenőriznek, mielőtt használják.
// =====================================================================================================================

/** @typedef {import("../core/state.js").HassEntity} HassEntity */
/** @typedef {import("../core/state.js").Hass} Hass */

/** websocket-üzenet ({ type, … }) – a HA szerkezete, ezért kulcs → ismeretlen érték */
/** @typedef {Record<string, unknown>} HassMessage */

/**
 * A websocket-kapcsolat (hass.connection) használt része.
 * @typedef {object} HassConnection
 * @property {boolean} [connected]
 * @property {unknown} [suspendReconnectPromise] a HA belső jelzése: az újrakapcsolódás fel van függesztve
 * @property {(until: Promise<void> | undefined) => void} [suspendReconnectUntil]
 * @property {(onMessage: (msg: unknown) => void, msg: HassMessage) => Promise<() => void>} [subscribeMessage]
 */

/**
 * A hass HA-hívásokat adó része (a HA frontend adja; a próbaoldal szimulátora egy részét).
 * @typedef {object} HassApiParts
 * @property {(domain: string, service: string, data?: object, target?: object, notifyOnError?: boolean, returnResponse?: boolean) => unknown} [callService]
 * @property {(msg: HassMessage) => Promise<unknown>} [callWS]
 * @property {(method: string, path: string, data?: unknown) => Promise<unknown>} [callApi]
 * @property {HassConnection} [connection]
 * @property {boolean} [connected]
 * @property {boolean} [suspendWhenHidden] a profiloldal „Automatikus kapcsolatbontás” kapcsolója
 * @property {(stateObj: HassEntity, state?: string) => string} [formatEntityState]
 * @property {(stateObj: HassEntity, attribute: string, value?: unknown) => string} [formatEntityAttributeValue]
 */

/** @typedef {Hass & HassApiParts} HassApi */

/** a HA egy hívásának hibája (a websocket hibaobjektuma: message, code) – ismeretlen formánál a mezők hiányoznak */
/** @typedef {{ message?: string, code?: unknown } | null | undefined} HassError */

/** egy kártyaművelet (a HA tap_action / hold_action formátuma) – a beállításból jön, ezért a mezői nem kötelezők; a fire-dom-event saját
 *  kulcsokat is vihet (house_open, house_camera_log …) */
/**
 * @typedef {CardActionFields & Record<string, unknown>} CardAction
 */
/**
 * @typedef {object} CardActionFields
 * @property {string} [action]
 * @property {string} [entity]
 * @property {{ text?: string }} [confirmation]
 * @property {string} [navigation_path]
 * @property {boolean} [navigation_replace]
 * @property {string} [url_path]
 * @property {string} [perform_action]
 * @property {string} [service]
 * @property {Record<string, unknown>} [data]
 * @property {Record<string, unknown>} [service_data]
 * @property {{ entity_id?: string | string[] } & Record<string, unknown>} [target]
 * @property {BrowserModCall} [browser_mod]
 */

/** a browser_mod hívása egy fire-dom-event műveletben ({ service: "browser_mod.popup", data: { title, content, … } }) */
/** @typedef {{ service?: string, data?: Record<string, unknown> }} BrowserModCall */

/** a fire-dom-event (ll-custom) esemény adata: browser_mod-hívás és / vagy a saját kulcsaink (house_open, house_camera_log …) */
/** @typedef {{ browser_mod?: BrowserModCall } & Record<string, unknown>} DomAction */

export {};
