import {MODULE_ID, TESTED_VERSIONS, isShown, t} from "./config.mjs";
import {openChoices} from "./choices-app.mjs";
import {registerDebug} from "./debug.mjs";
import {saveDebugFile} from "./debug-file.mjs";
import {compassTips} from "./compass-tips.mjs";
import {registerHubModule} from "./hub.mjs";
import {registerTips} from "./tips.mjs";
import {holdFeedback, openFeedback, syncFeedback} from "./feedback-app.mjs";
import {onCollapseSidebar, openCompass, placeOrb, refreshCompass, revealCompass} from "./gm-app.mjs";
import {applyModuleLanguage} from "./language.mjs";
import {openLines, refreshLines} from "./lines-app.mjs";
import {sharedItems} from "./lines.mjs";
import {registerTools} from "./menu.mjs";
import {registerSocket} from "./net.mjs";
import {myState, onMineChange, resendAll} from "./player.mjs";
import {openPlayerCompass, refreshPlayerCompass} from "./player-app.mjs";
import {holdPoll, releasePoll, syncPoll} from "./poll-app.mjs";
import {openResults} from "./results-app.mjs";
import {sampleWindows} from "./sample-windows.mjs";
import {noticeNewVersions, runSelfTest} from "./selftest.mjs";
import {changeLanguage, registerSettings} from "./settings.mjs";
import {choices, publicState} from "./state.mjs";
import * as tracker from "./tracker.mjs";
import {registerUsage} from "./usage.mjs";

/** The tool in the token controls. */
const TOOL = "stc-compass";

/** The last X card acknowledgement this client announced. */
let lastXAck = 0;

/** The last call for lines and veils this client saw. */
let lastLinesCall = 0;

Hooks.once("init", () => {
  registerHubModule({moduleId: MODULE_ID, tested: TESTED_VERSIONS});
  registerTips(MODULE_ID, compassTips({spotlightOn: () => game.settings.get(MODULE_ID, "spotlight")}));
  registerTools(MODULE_ID, {tools: [{control: TOOL, category: "table", order: 20, pin: "player"}]});
  registerSettings({
    language: value => changeLanguage(value, redraw),
    redraw,
    flush: () => {
      if ( game.user.isActiveGM ) tracker.refresh();
      redraw();
    },
    publicChanged: onPublicChanged,
    linesChanged: refreshLines,
    choicesChanged: () => {
      if ( game.user.isActiveGM ) tracker.refresh();
      refreshPlayerCompass();
    }
  });
  registerDebug();
  // Only what the GM starts or opens counts, never the X card, signals, votes, wishes or ratings of the players
  registerUsage(MODULE_ID, {
    features: ["sceneCheck", "feedbackRound", "newSession", "tableChoices", "pastResults", "compassPanel",
      "historyPanel", "spotlightPanel", "spotlightMark", "linesWindow", "linesCall", "linesOwn"],
    settings: ["gmView", "theme", "updateDelay", "spotlight"]
  });
  game.keybindings.register(MODULE_ID, "open", {
    name: "STC.Keybinding.open",
    hint: "STC.Keybinding.openHint",
    editable: [],
    onDown: () => {
      open();
      return true;
    }
  });
  Hooks.on("getSceneControlButtons", onGetSceneControlButtons);
  game.modules.get(MODULE_ID).api = {
    /** Open the window of this user: the GM's view for a GM, the players' window for a player. */
    open,
    /** Start a scene check (active GM). */
    startPoll: tracker.startPoll,
    /** Start and close the feedback round (active GM). */
    startRound: tracker.startRound,
    closeRound: tracker.closeRound,
    /** Start a new session (active GM). */
    newSession: tracker.newSession,
    /** What the GM's window shows: summaries only, no names. */
    view: tracker.view,
    /** The results of the feedback rounds kept on this GM client, and the window for them. */
    results: tracker.results,
    openResults,
    /** The spotlight view of the GM's window: per player minutes since the last time in the spotlight (GM). */
    spotlight: tracker.spotlightView,
    /** Mark a player as having had the spotlight just now (GM). */
    markSpotlight: tracker.markSpot,
    /** Lines and veils: the window, the shared list and the call to the table (GM). */
    openLines,
    lines: sharedItems,
    callLines: tracker.callLines,
    /** The history of the session on this GM client. */
    history: tracker.history,
    /** The scales, signals and wishes of the table, and the window to choose them (GM). */
    choices,
    openChoices,
    /** What everyone may know. */
    publicState,
    /** What this player said (kept in this browser). */
    myState,
    /** Open the form of a running feedback round again (player). */
    openFeedback,
    /** What the active GM holds, without tokens, for tests. */
    debugState: tracker.debugState,
    /** The windows filled with made-up votes, nothing saved (translators, testing; see samples.mjs). */
    samples: sampleWindows,
    /** Check the module (GM). */
    runSelfTest,
    /** Save the debug file of Sephral's modules (GM): about one chat message, or without an id the latest picture. */
    saveDebugFile: messageId => saveDebugFile(messageId ?? null, {moduleId: MODULE_ID})
  };
});

/** Applying a fixed module language loads its file; the rest of "ready" waits for it. */
let languageReady = Promise.resolve();

Hooks.once("i18nInit", () => {
  languageReady = applyModuleLanguage(game.settings.get(MODULE_ID, "uiLanguage"));
});

Hooks.once("ready", async () => {
  await languageReady;
  registerSocket({fromPlayer: tracker.receive, fromGM: onGMMessage});
  tracker.onViewChange(refreshCompass);
  tracker.onPlayerInput(revealCompass);
  onMineChange(refreshPlayerCompass);
  lastXAck = publicState().xAck ?? 0;
  lastLinesCall = publicState().lvCall ?? 0;
  Hooks.on("userConnected", onUserConnected);
  if ( game.user.isGM ) {
    Hooks.on("collapseSidebar", onCollapseSidebar);
    window.addEventListener("resize", foundry.utils.debounce(placeOrb, 150));
  }
  if ( game.user.isGM ) {
    if ( game.user.isActiveGM ) await tracker.startTracking();
    else game.socket.emit(`module.${MODULE_ID}`, {type: "snapshot-request"}, {recipients: [game.users.activeGM?.id].filter(Boolean)});
  }
  else {
    if ( game.users.activeGM ) resendAll();
    // Nothing opens by itself after a reload, also not what is already running
    holdPoll();
    holdFeedback();
  }
  noticeNewVersions();
});

/**
 * Open the window of this user.
 * @returns {Promise<ApplicationV2>}
 */
function open() {
  if ( game.user.isGM ) return openCompass();
  releasePoll();
  return openPlayerCompass();
}

/** Redraw every window of the module. */
function redraw() {
  refreshCompass();
  refreshPlayerCompass();
  for ( const id of ["stc-poll", "stc-feedback", "stc-results", "stc-lines"] ) {
    const app = foundry.applications.instances.get(id);
    if ( isShown(app) ) app.render();
  }
}

/**
 * The public state changed: redraw, open or close the scene check and the feedback round, and tell the players
 * when the GM acknowledged an X card.
 * @param {object} value
 */
function onPublicChanged(value) {
  refreshCompass();
  refreshPlayerCompass();
  syncPoll();
  syncFeedback();
  const ack = value?.xAck ?? 0;
  if ( ack > lastXAck ) {
    if ( !game.user.isGM ) ui.notifications.info(t("STC.XCard.acknowledged"));
    lastXAck = ack;
  }
  // The GM asked the table for its lines and veils: the window opens for the players
  const call = value?.lvCall ?? 0;
  if ( call > lastLinesCall ) {
    if ( !game.user.isGM ) openLines();
    lastLinesCall = call;
  }
}

/**
 * A message of a GM.
 * @param {object} message
 */
function onGMMessage(message) {
  if ( message.type === "resync" ) {
    if ( !game.user.isGM ) resendAll();
  }
  else if ( message.type === "snapshot-request" ) {
    if ( game.user.isActiveGM ) tracker.refresh();
  }
  else if ( message.type === "action" ) tracker.runAction(message);
  else if ( message.type === "input" ) revealCompass();
  else tracker.receiveFromGM(message);
}

/**
 * Hook "userConnected": the players' window says whether a GM is there, a new active GM takes over, a GM who is no
 * longer the active one stops collecting, and the GM's count of players stays right.
 */
function onUserConnected() {
  refreshPlayerCompass();
  if ( !game.user.isGM ) return;
  if ( !game.user.isActiveGM ) return tracker.stopTracking();
  tracker.startTracking();
  tracker.refresh();
}

/**
 * Hook "getSceneControlButtons": the compass in the token controls, for everyone.
 * @param {Record<string, object>|object[]} controls
 */
function onGetSceneControlButtons(controls) {
  const tokens = controls?.tokens ?? (Array.isArray(controls) ? controls.find(c => c.name === "token") : null);
  if ( !tokens ) return;
  const tool = {name: TOOL, title: "STC.Title", icon: "fa-solid fa-compass", button: true, visible: true,
    onChange: () => open()};
  if ( Array.isArray(tokens.tools) ) tokens.tools.push({...tool, onClick: tool.onChange});
  else {
    tool.order = Object.keys(tokens.tools ?? {}).length;
    tokens.tools[TOOL] = tool;
  }
}

