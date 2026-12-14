// A 3D-s ház (house-3d-view) stílusai: a kártya alapstílusa (shellCss), a 3D-s nézet saját stílusa (VIEW_3D_CSS), a teljes képernyős kamerakép stílusa (FULLSCREEN_CSS) és
// a koppintás-visszajelzést kapó elemek választója (TAP_FX_SELECTOR). A CSS darabjai a styles/ mappában vannak (view3d-*: a 3D-s nézet, shell-*: a kártya alapstílusa,
// fullscreen-*: a teljes képernyő); itt fűződnek össze a megfelelő sorrendben.
import { VIEW3D_BASE_CSS } from "./styles/view3d-base.js";
import { VIEW3D_LOOK_CSS } from "./styles/view3d-look.js";
import { VIEW3D_MARKERS_CSS } from "./styles/view3d-markers.js";
import { VIEW3D_POPUPS_CSS } from "./styles/view3d-popups.js";
import { VIEW3D_ROOM_CSS } from "./styles/view3d-room.js";
import { VIEW3D_VACUUM_TV_CSS } from "./styles/view3d-vacuum-tv.js";
import { VIEW3D_CAMERA_CSS } from "./styles/view3d-camera.js";
import { VIEW3D_CAMERA_LOG_CSS } from "./styles/view3d-camera-log.js";
import { SHELL_BASE_CSS } from "./styles/shell-base.js";
import { shellDraftsCss } from "./styles/shell-drafts.js";
import { SHELL_VACUUM_3D_CSS } from "./styles/shell-vacuum-3d.js";
import { SHELL_VACUUM_POPUP_CSS } from "./styles/shell-vacuum-popup.js";
import { SHELL_TV_POPUP_CSS } from "./styles/shell-tv-popup.js";
import { SHELL_CAMERA_LOG_CSS } from "./styles/shell-camera-log.js";
import { SHELL_VACUUM_WEAR_CSS } from "./styles/shell-vacuum-wear.js";
import { SHELL_ROOM_CAMERA_CSS } from "./styles/shell-room-camera.js";
import { SHELL_LAYERS_CSS } from "./styles/shell-layers.js";
import { SHELL_TRASH_CSS } from "./styles/shell-trash.js";
import { SHELL_MARKERS_CSS } from "./styles/shell-markers.js";
import { SHELL_POPUP_MOTION_CSS } from "./styles/shell-popup-motion.js";
import { SHELL_POPUP_TOKENS_CSS } from "./styles/shell-popup-tokens.js";
import { shellRoomPopupCss } from "./styles/shell-room-popup.js";
import { shellControlsCss } from "./styles/shell-controls.js";
import { shellTilesCss } from "./styles/shell-tiles.js";
import { SHELL_CAMERA_MARKERS_CSS } from "./styles/shell-camera-markers.js";
import { SHELL_CAMERA_POPUP_CSS } from "./styles/shell-camera-popup.js";
import { SHELL_FRAME_CSS } from "./styles/shell-frame.js";
import { FULLSCREEN_BASE_CSS } from "./styles/fullscreen-base.js";
import { FULLSCREEN_CONTROLS_CSS } from "./styles/fullscreen-controls.js";

// koppintás-visszajelzést kapó elemek az ablakokban és a teljes képernyőn (bindTapFx): a TV-alkalmazás, a Mozi mód, a szobaablak Poros-ikonja és a
// napló gombjai (sáv, lapkák, Élőkép, panel alja, Mind megnézve) is kapnak hullámot; a 2026-os HD / 4K váltó gombokból áll (.hq button); a
// lámpacsempe esti fény-módgombja (.mdsel) a sajátját kapja, nem a csempéét
export const TAP_FX_SELECTOR = ".rp-btn, .rp-pill, .rp-tile .mdsel, .rp-tile, .vseg button, .vrooms button, .ccb, .pb, .fsb, .lgb2, .hq span, .hq button, " +
  ".tvap button, .tvmz, .rp-ico.vc[data-vpop], .lgbar button, .lgchips button, .lgcb, .lgpf button, .lgall"; // a bezáró (.x) és a vissza (.bk) mozgása a közös keretből (common/popup-chrome.js)
// A 3D-s nézet saját stílusa: a _renderShell a kártya alapstílusa után teszi be (azonos erősségnél ez dönt).
export const VIEW_3D_CSS = VIEW3D_BASE_CSS +
  VIEW3D_LOOK_CSS +
  VIEW3D_MARKERS_CSS +
  VIEW3D_POPUPS_CSS +
  VIEW3D_ROOM_CSS +
  VIEW3D_VACUUM_TV_CSS +
  VIEW3D_CAMERA_CSS +
  VIEW3D_CAMERA_LOG_CSS;
// A nézet alapstílusa (a _renderShell teszi a shadowRoot elejére, a VIEW_3D_CSS elé). Csak a keret alatti mód (bare, place, height:
// fill, image_radius: 0) érvényes – az önálló kártya-mód szintválasztó sávja, térképgombjai és színskálája nincs benne.
export const shellCss = () => SHELL_BASE_CSS +
  shellDraftsCss() +
  SHELL_VACUUM_3D_CSS +
  SHELL_VACUUM_POPUP_CSS +
  SHELL_TV_POPUP_CSS +
  SHELL_CAMERA_LOG_CSS +
  SHELL_VACUUM_WEAR_CSS +
  SHELL_ROOM_CAMERA_CSS +
  SHELL_LAYERS_CSS +
  SHELL_TRASH_CSS +
  SHELL_MARKERS_CSS +
  SHELL_POPUP_MOTION_CSS +
  SHELL_POPUP_TOKENS_CSS +
  shellRoomPopupCss() +
  shellControlsCss() +
  shellTilesCss() +
  SHELL_CAMERA_MARKERS_CSS +
  SHELL_CAMERA_POPUP_CSS +
  SHELL_FRAME_CSS;
// A teljes képernyős kamerakép stílusa (a document.body-ba kerülő saját shadowRootban).
export const FULLSCREEN_CSS = FULLSCREEN_BASE_CSS +
  FULLSCREEN_CONTROLS_CSS;
