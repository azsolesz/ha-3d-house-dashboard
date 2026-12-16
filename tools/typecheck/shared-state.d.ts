// A több fájlból (mixinekből) összerakott osztályok közös állapota – a típusellenőrzésnek.
// A mixinek ugyanazon a `this`-en osztoznak; az itt felsorolt mezőket és metódusokat egy MÁSIK fájl adja. Új közös mező → ide is fel kell venni,
// különben a típusellenőrzés jelez (így derül ki az elírt mezőnév). A típusok egyelőre lazák (any) – a második kör pontosítja őket.
import type { ClimateViewMixin } from "../../src/common/climate-view.js";
import type { Scene } from "../../src/house-view/scene.js";
import type { BoilerMarker } from "../../src/house-view/boiler-marker.js";
export {}; // modul: így a lenti „declare module” a forrásfájlok kiegészítése (nem új modul)
type AnyFn = (...args: any[]) => any;

// ---- 3D-motor (src/engine): HouseEngine + 8 mixin --------------------------------------------------------------------------------------
interface EngineState {
  // állapot
  renderer: any; scene: any; views: any; loaded: any; disposed: any; nodes: any; covers: any; openings: any; fixtures: any; indicators: any;
  lamps: any; orbits: any; terrain: any; sunLayerSlots: any; viewLayers: any; atlasUniforms: any; sharedUniforms: any; isRotated: any;
  coverClosed: any; coverShown: any; coverOpenings: any; heatNodes: any; coverCurve: any; coverEntities: any; coverMotion: any; allCoversOpen: any; moving: any;
  night: any; nightInterior: any; dayMultiplier: any; nightMultiplier: any; BLACK: any; BOT_CUT: any; TOP_CUT: any;
  _dayMultiplierValue: any; _nightMultiplierValue: any; _hulls: any; _occ: any; _tbox: any; _fastMats: any; _govState: any; _key: any;
  _lampAccumulator: any;
  // metódusok (a másik mixinből)
  _requestFrame: AnyFn; _applyCovers: AnyFn; _applyIndicator: AnyFn; _applyOpening: AnyFn; _applyLevel: AnyFn; _assetUrl: AnyFn;
  _buildGroundIndex: AnyFn; _buildUniforms: AnyFn; _clampPolar: AnyFn; _createAux: AnyFn; _drawRoomFx: AnyFn; _fitFor: AnyFn;
  _glideCovers: AnyFn; _hullsEarly: AnyFn; _isOpen: AnyFn; _lampEntry: AnyFn; _loadLamp: AnyFn; _loadModel: AnyFn; _loadTexture: AnyFn;
  _nightValue: AnyFn; _rebuildLamps: AnyFn; _retry: AnyFn; _unloadLamp: AnyFn; _updateGlass: AnyFn;
}
declare module "../../src/engine/engine.js" { interface HouseEngine extends EngineState {} }
declare module "../../src/engine/loader.js" { interface LoaderMixin extends EngineState {} }
declare module "../../src/engine/lamps.js" { interface LampsMixin extends EngineState {} }
declare module "../../src/engine/covers.js" { interface EngineCoversMixin extends EngineState {} }
declare module "../../src/engine/framing.js" { interface FramingMixin extends EngineState {} }
declare module "../../src/engine/orbit.js" { interface OrbitMixin extends EngineState {} }
declare module "../../src/engine/occlusion.js" { interface OcclusionMixin extends EngineState {} }
declare module "../../src/engine/projection.js" { interface ProjectionMixin extends EngineState {} }
declare module "../../src/engine/effects.js" { interface EffectsMixin extends EngineState {} }

// ---- klímaállapot és görbe (common/climate-view.js): a házkép szobaablaka és a termosztát-csempe kapja --------------------------------
declare module "../../src/common/climate-view.js" {
  interface ClimateViewMixin { _hass: any; _config: any; _history: any; _onClimateHistory?: AnyFn; }
}

// ---- kártya-alaposztály (common/core/card.js): külön fájlban (card-state.d.ts), mert a szigorú ellenőrzés (strict.json) is használja ----


// ---- kártyák: a csak „||=”-rel (első használatkor) vagy a közös segédfüggvényből létrejövő mezők ----------------------------------------
declare module "../../src/cards/clock-card.js" { interface HouseClockCard { _ctx?: any; _onFonts?: any; } }
declare module "../../src/cards/person-detail-card.js" { interface HousePersonDetailCard { _pendingGoal?: any; } }
declare module "../../src/cards/month-card.js" { interface HouseMonthCard { _ro?: any; } }
declare module "../../src/cards/weather-card.js" { interface HouseWeatherCard { _subs?: any; _fcErr?: any; _tkRo?: any; _tkT0?: any; } } // _subs, _fcErr: weather-card.js feliratkozó segédje
declare module "../../src/cards/forecast-card.js" { interface HouseForecastCard { _subs?: any; _fcErr?: any; } }
declare module "../../src/dashboard/house-dashboard.js" { interface HouseDashboard { isPanel?: any; } } // a HA adja, a loader továbbadja (a keret nem használja)
// a termosztát-csempe a klímaállapotot és a görbét a házkép szobaablakával közös mixinből kapja (applyMixins)
declare module "../../src/cards/thermostat-tile.js" { interface HouseThermostatTile extends ClimateViewMixin {} }

// ---- házkép (src/house-view): HouseView + 5 mixin ------------------------------------------------------------------------------------
interface HouseViewState {
  // állapot (a mezőt egy másik fájl hozza létre)
  _alarms: any; _alarmsPart: any; _baseKitObj: any; _built: any; _camAlerts: any; _camAlertsPart: any; _camFs: any; _camFsPart: any; _camLog: any;
  _camLogPart: any; _camPop: any; _camPopPart: any; _cameraDots: any; _camsPart: any; _climate: any; _climatePart: any; _config: any;
  _coversPart: any; _devPop: any; _devPopPart: any; _draft: any; _draftPart: any; _heat: any; _heatPart: any; _engine: any; _floor: any; _fog: any; _hass: any;
  _heatMapMode: any; _keepClearRects: any; _lights: any; _lightsPart: any; _loadingIndicator: any; _marks: any; _onCameraViewEvent: any;
  _openPopupId: any; _orbitGroup: any; _otherPopupRects: any; _overlay: any; _picH: any; _picW: any; _popupKitObj: any;
  _popupLayer: any; _precipState: any; _realHass: any; _removedLights: any; _resizeObserver: any; _roomCams: any; _roomCamsPart: any;
  _scene: Scene; _scenePart: Scene | undefined;
  _boilerMarker: BoilerMarker; _boilerMarkerPart: BoilerMarker | undefined;
  _roomLayers: any; _roomPop: any; _roomPopPart: any; _rooms: any; _safeSeen: any; _timers: any; _trash: any; _trashPart: any; _tv: any; _tvPart: any;
  _vac: any; _vacPart: any; _viewPopups: any; _viewPopupsPart: any; _vacPop: any; _vacPopPart: any; _view3d: any; weatherEntity: any;
  // metódusok (egy másik fájlból)
  _climateChartHtml: AnyFn; _climateState: AnyFn; _emit: AnyFn; _getEngine: AnyFn;
  _houseBox: AnyFn; _layout: AnyFn; _loadingDone: AnyFn;
 
  _nightLevel: AnyFn; _on3dFail: AnyFn; _on3dProgress: AnyFn; _onEngineFrame: AnyFn; _onMarkerClamp: AnyFn;
  _popupRoomId: AnyFn; _renderStage: AnyFn;
  _renderState: AnyFn; _roomAtPointer: AnyFn; _roomEffects: AnyFn; _syncEngine: AnyFn; _syncPrecip: AnyFn; _update: AnyFn;
  _updateOcclusion: AnyFn;
}
declare module "../../src/house-view/house-view.js" { interface HouseView extends HouseViewState {} }
declare module "../../src/house-view/stage.js" { interface StageMixin extends HouseViewState, HTMLElement {} }
declare module "../../src/house-view/markers.js" { interface MarkersMixin extends HouseViewState, HTMLElement {} }
declare module "../../src/house-view/render-state.js" { interface RenderStateMixin extends HouseViewState, HTMLElement {} }
declare module "../../src/house-view/engine-sync.js" { interface EngineSyncMixin extends HouseViewState, HTMLElement {} }

// ---- keret (src/dashboard): HouseDashboard + 6 mixin ---------------------------------------------------------------------------------
interface DashboardState {
  // állapot (a mezőt egy másik fájl hozza létre)
  _alarm: any; _alarmPart: any; _bg: any; _bgPart: any; _camLinkPart: any; _remindersPart: any; _camPoke: any; _dialogsPart: any; _popupGrow: any; _camTiles: any; _camTilesPart: any; _cards: any;
  _chipsResizeObserver: any; _config: any; _deviceLinkPart: any; _dock: any; _dockPart: any; _popups: any; _stateRender: any; _stateRenderPart: any; _chipSheetPart: any; _interactionPart: any; _popupsPart: any; _floors: any; _floorsBox: any; _frame: any; _hass: any;
  _header: any; _headerPart: any; _idle: any; _idlePart: any; _infoFade: any; _infoFitSoon: any; _infoLaidOutHeight: any; _map: any; _mapPart: any;
  _pages: any; _pagesPart: any; _perfPart: any; _renderDeps: any; _renderedAt: any; _swapping: any; _view: any; _viewLensAnim: any;
  // metódusok (egy másik fájlból)
  _call: AnyFn; _clampMarks: AnyFn; _clampMarksSoon: AnyFn; _closeFloors: AnyFn; _fitHeight: AnyFn;
  _floorView: AnyFn; _icon: AnyFn; _infoFit: AnyFn; _isNarrow: AnyFn; _layout: AnyFn; _miniView: AnyFn; _moveViewLens: AnyFn;
  _preloadFloors: AnyFn; _renderState: AnyFn; _setView: AnyFn;
  _shownFloors: AnyFn; _sideSlotEnabled: AnyFn; _unwatchPopups: AnyFn; _views: AnyFn; _watchPopups: AnyFn;
}
declare module "../../src/dashboard/house-dashboard.js" { interface HouseDashboard extends DashboardState {} }
declare module "../../src/dashboard/floors.js" { interface FloorsMixin extends DashboardState, HTMLElement {} }
declare module "../../src/dashboard/level-switch.js" { interface LevelSwitchMixin extends DashboardState, HTMLElement {} }
declare module "../../src/dashboard/layout.js" { interface LayoutMixin extends DashboardState, HTMLElement {} }

// ---- szobapanel (src/room-panel): HouseRoomPanelView + 7 mixin -----------------------------------------------------------------------
interface RoomPanelState {
  // állapot (a mezőt egy másik fájl hozza létre)
  _animOff: any; _c: any; _coverPending: any; _coverPos: any; _coverSentAt: any; _coverStoppedAt: any; _coverTap: any; _coverTimer: any; _deps: any;
  _dragging: any; _errSeen: any; _forecast: any; _hass: any; _idleTimer: any; _live: any; _optimistic: any; _page: any; _pages: any; _pend: any;
  _pendAt: any; _pingTimer: any; _raw: any; _restTimer: any; _skyImgs: any; _skyRetry: any; _skyShown: any; _snapTimer: any; _snapping: any;
  _watchUntil: any; _weatherFetchTimer: any; _weatherIconKey: any; _weatherPolled: any; _winTimer: any; _wsOk: any;
  // metódusok (egy másik fájlból)
  _audioKeepAlive: AnyFn; _bind: AnyFn; _call: AnyFn; _clock: AnyFn; _coverDirection: AnyFn; _coverGoal: AnyFn; _coverLive: AnyFn; _drawCover: AnyFn;
  _fit: AnyFn; _fitDate: AnyFn; _fitHeight: AnyFn; _getOptimistic: AnyFn; _glass: AnyFn; _idle: AnyFn; _loadSky: AnyFn; _merge: AnyFn;
  _onHidden: AnyFn; _onTick: AnyFn; _refresh: AnyFn; _render: AnyFn; _setThermostat: AnyFn; _show: AnyFn; _showCoverGoal: AnyFn; _since: AnyFn;
  _sky: AnyFn; _skyPreload: AnyFn; _sockWatch: AnyFn; _subscribeWeather: AnyFn; _target: AnyFn; _thermostatRange: AnyFn; _toast: AnyFn;
  _traceFp: AnyFn; _traceHass: AnyFn; _vac: AnyFn; _wake: AnyFn; _watchConnection: AnyFn; _unwatchConnection: AnyFn; _dragEnd: AnyFn; _weather: AnyFn;
}
declare module "../../src/room-panel/room-panel.js" { interface HouseRoomPanelView extends RoomPanelState {} }
declare module "../../src/room-panel/parts/layout.js" { interface RoomPanelLayoutMixin extends RoomPanelState, HTMLElement {} }
declare module "../../src/room-panel/parts/controls.js" { interface RoomPanelControlsMixin extends RoomPanelState, HTMLElement {} }
declare module "../../src/room-panel/parts/vacuum.js" { interface RoomPanelVacuumMixin extends RoomPanelState, HTMLElement {} }
declare module "../../src/room-panel/parts/climate.js" { interface RoomPanelClimateMixin extends RoomPanelState, HTMLElement {} }
declare module "../../src/room-panel/parts/cover.js" { interface RoomPanelCoverMixin extends RoomPanelState, HTMLElement {} }
declare module "../../src/room-panel/parts/weather.js" { interface RoomPanelWeatherMixin extends RoomPanelState, HTMLElement {} }
declare module "../../src/room-panel/parts/connection.js" { interface RoomPanelConnectionMixin extends RoomPanelState, HTMLElement {} }
