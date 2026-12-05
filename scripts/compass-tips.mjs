/**
 * The "Did you know?" tips of the GM window (see tips.mjs). The keys are the features the module counts. The window
 * menu entries are pointed at by opening the menu and letting the entry pulse.
 */

/**
 * "Show me" for an entry of the window menu: open the menu and let the entry pulse. Foundry 13 keeps the menu inside
 * the window (.controls-dropdown), Foundry 14 draws it as a context menu on the page (the entry is found by its label).
 * @param {string} action     The data-action of the entry
 * @param {string} labelKey   The i18n key of its label
 * @returns {(root: HTMLElement) => void}
 */
export function showMenuEntry(action, labelKey) {
  return root => {
    const toggle = root.querySelector("[data-action='toggleControls']");
    const dropdown = root.querySelector(".controls-dropdown");
    const label = game.i18n.localize(labelKey);
    const find = () => root.querySelector(`.controls-dropdown [data-action='${action}']`)
      ?? [...document.querySelectorAll("#context-menu .context-item")].find(item => item.textContent.trim() === label);
    const isOpen = () => (dropdown ? dropdown.classList.contains("expanded") : !!find());
    const opened = !isOpen();
    if ( opened ) toggle?.click();
    setTimeout(() => {
      const entry = find();
      if ( !entry ) return;
      entry.classList.remove("sephral-tip-pulse");
      void entry.offsetWidth;
      entry.classList.add("sephral-tip-pulse");
      // The menu covers the tip line, so it closes again by itself after the pulse
      setTimeout(() => {
        entry.classList.remove("sephral-tip-pulse");
        if ( !opened || !isOpen() ) return;
        if ( dropdown ) toggle?.click();
        else (globalThis.ui?.context?.close?.() ?? document.querySelector("#context-menu")?.remove());
      }, 2600);
    }, 150);
  };
}

/**
 * @param {{spotlightOn: () => boolean}} deps
 * @returns {object[]}
 */
export function compassTips({spotlightOn}) {
  return [
    {key: "spotlightMark", text: "STC.Tips.spotlight", gm: true, available: spotlightOn, highlight: "[data-view='spotlight']"},
    {key: "linesWindow", text: "STC.Tips.lines", show: showMenuEntry("openLines", "STC.GM.lines")},
    {key: "pastResults", text: "STC.Tips.results", show: showMenuEntry("lastResults", "STC.GM.lastResults")},
    {key: "tableChoices", text: "STC.Tips.choices", show: showMenuEntry("openSettings", "STC.GM.settings")},
    {key: "historyPanel", text: "STC.Tips.history", highlight: "[data-view='history']"},
    {key: "newSession", text: "STC.Tips.newSession", show: showMenuEntry("newSession", "STC.GM.newSession")}
  ];
}
