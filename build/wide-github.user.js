"use strict";

// ==UserScript==
// @name        Wide GitHub
// @namespace   https://github.com/xthexder/wide-github
// @description Change all GitHub repository and gist pages to be full width and dynamically sized.
// @author      xthexder
// @copyright   2013-2026, xthexder (https://github.com/xthexder)
// @contributor Jason Frey (https://github.com/Fryguy)
// @contributor Marti Martz (https://github.com/Martii)
// @contributor Paul "Joey" Clark (https://github.com/joeytwiddle)
// @contributor Robert Laverty (https://github.com/roblav96)
// @contributor Amir Meimari (https://github.com/amirmeimari)
// @license     MIT; https://raw.githubusercontent.com/xthexder/wide-github/master/LICENSE
// @version     1.7.3
// @icon        https://raw.githubusercontent.com/xthexder/wide-github/master/icons/icon.png
// @homepageURL https://github.com/xthexder/wide-github
// @supportURL  https://github.com/xthexder/wide-github/issues
// @match       https://github.com/*
// @match       https://gist.github.com/*
// @grant       none
// @run-at      document-start
// ==/UserScript==

var styleSheet = "" +
// General full-page container
"body:not(.wgh-disabled) .application-main .container-xl {" +
  "max-width: none !important;" +
"}" +
// General content sub-container
"body:not(.wgh-disabled) .application-main .container-lg  {" +
  "max-width: none !important;" +
  "margin-left: 0px !important;" +
"}" +

/* Repository home and rendered Markdown files (Dec 2026): the same containers, now under
   "main#ui-service-main-content instead of .application-main */
"body:not(.wgh-disabled) #ui-service-main-content .container-xl {" +
  "max-width: none !important;" +
"}" +
"body:not(.wgh-disabled) #ui-service-main-content .container-lg {" +
  "max-width: none !important;" +
  "margin-left: 0px !important;" +
"}" +

// Repository home sidebar
"body:not(.wgh-disabled) .react-repos-overview-margin {" +
  "margin-right: 0;" +
"}" +

// Commit History and Branches page
"body:not(.wgh-disabled) #js-repo-pjax-container div[style^=\"--sticky-pane-height:\"] > div[class^='Box-sc-']:first-child {" +
  "max-width: none;" +
"}" +

// Repository Tags page
"body:not(.wgh-disabled) .application-main .col-11  {" +
  "width: 100%;" +
"}" +

// Issue list Assignee alignment
"body:not(.wgh-disabled) #js-repo-pjax-container .js-issue-row .text-right {" +
  "max-width: 303px !important;" +
"}" +

// New React layout (2024)

// Issues list page
"body:not(.wgh-disabled) .application-main div[style^=\"--sticky-pane-height:\"] > div[class^='Box-sc-'] > div[class^='Box-sc-'] > div[class^='Box-sc-'] > div[class^='Box-sc-']:nth-child(2) > div[class^='Box-sc-'] {" +
  "max-width: none;" +
"}" +

// Issue page
"body:not(.wgh-disabled) #js-repo-pjax-container div[data-target=\"react-app.reactRoot\"] > div[class^='Box-sc-'] > div[class^='Box-sc-'] > div[class^='Box-sc-'] > div[class^='Box-sc-'] {" +
  "max-width: none;" +
"}" +

// New React layout (2025)

// Issues list page
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='prc-PageLayout-Content-'] > div[class^='Box-sc-'] {" +
  "max-width: none;" +
"}" +
// Issues list page (July 2025)
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='ThreePanesLayout-module__ThreePanesLayoutMiddleOnlyPane-'] {" +
  "max-width: none;" +
"}" +
// Issues list page (Feb 2026)
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='ThreePanesLayout-module__ThreePanesLayoutMiddleOnlyPane__'] {" +
  "max-width: none;" +
"}" +

// Issue page
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] > div[class^='Box-sc-'] > div[class^='Box-sc-'] > div[class^='Box-sc-'] > div[class^='Box-sc-'] {" +
  "max-width: none;" +
"}" +
// Issue page (July 2025)
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='IssueViewer-module__issueViewerContainer-'] > div[class^='Box-sc-'] {" +
  "max-width: none;" +
"}" +
// Issue page (Jan 2026)
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='ContentWrapper-module__contentContainer--'] {" +
  "max-width: none;" +
"}" +
// Issue page (Feb 2026)
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='prc-PageLayout-Content-'] {" +
  "max-width: none;" +
"}" +
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='ContentWrapper-module__contentContainer__'] {" +
  "max-width: none;" +
"}" +

/* Issue page (Dec 2026): rendered under main#ui-service-main-content, outside .application-main,
   "with CSS module classes like ContentWrapper-module_HASH_contentContainer */
"body:not(.wgh-disabled) div[class*='ContentWrapper-module'][class*='contentContainer'] {" +
  "max-width: none;" +
"}" +

// Issues list page (Dec 2026): Primer PageLayout content capped at 1280px
"body:not(.wgh-disabled) #ui-service-main-content div[class^='prc-PageLayout-Content-'] {" +
  "max-width: none;" +
"}" +
// Issue and pull request list headers (Dec 2026): title, search and New button
"body:not(.wgh-disabled) div[class^='prc-PageLayout-HeaderContent-'] > div[class^='HeaderInner__'] {" +
  "max-width: none;" +
"}" +

// New issue page
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='IssueCreatePage-module__createPaneContainer-'] {" +
  "max-width: none;" +
"}" +

// Commit list page
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='prc-PageLayout-PageLayoutWrapper-'] {" +
  "max-width: none;" +
"}" +

// PR Page (May 2026)
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class^='prc-PageLayout-ContentWrapper'] {" +
  "max-width: none;" +
"}" +

// PR header (Dec 2026)
"body:not(.wgh-disabled) .application-main div[data-target=\"react-app.reactRoot\"] div[class*='constrainedHeader__'] {" +
  "max-width: none;" +
"}" +

// PR files actions
"body:not(.wgh-disabled) .wgh-pr-action-bar {" +
  "display: flex;" +
  "gap: 8px;" +
  "flex-wrap: wrap;" +
  "align-items: center;" +
  "margin-left: auto;" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-action-button {" +
  "padding: 5px 12px;" +
  "border: 1px solid var(--button-default-borderColor-rest, var(--borderColor-default, #d0d7de));" +
  "border-radius: 6px;" +
  "background: var(--button-default-bgColor-rest, var(--bgColor-default, #ffffff));" +
  "color: var(--fgColor-default, #1f2328);" +
  "font: 500 12px/20px -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif;" +
  "white-space: nowrap;" +
  "cursor: pointer;" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-action-button:hover:not(:disabled) {" +
  "background: var(--button-default-bgColor-hover, #f3f4f6);" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-action-button:disabled {" +
  "opacity: 0.6;" +
  "cursor: not-allowed;" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-action-button.is-busy {" +
  "cursor: wait;" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-categories {" +
  "position: relative;" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-categories summary {" +
  "max-width: 260px;" +
  "overflow: hidden;" +
  "text-overflow: ellipsis;" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-category-options {" +
  "position: absolute;" +
  "z-index: 100;" +
  "top: 100%;" +
  "left: 0;" +
  "min-width: 210px;" +
  "max-height: min(70vh, 640px);" +
  "overflow-y: auto;" +
  "margin: 4px 0 0;" +
  "padding: 8px 12px;" +
  "border: 1px solid var(--borderColor-default, #d0d7de);" +
  "border-radius: 6px;" +
  "background: var(--bgColor-default, #ffffff);" +
  "color: var(--fgColor-default, #1f2328);" +
  "box-shadow: var(--shadow-floating-small, 0 4px 12px #0002);" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-category-options label {" +
  "display: flex;" +
  "align-items: center;" +
  "gap: 8px;" +
  "padding: 4px 0;" +
  "cursor: pointer;" +
  "white-space: nowrap;" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-category-group + .wgh-pr-category-group {" +
  "margin-top: 8px;" +
  "padding-top: 8px;" +
  "border-top: 1px solid var(--borderColor-muted, #d8dee4);" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-category-heading {" +
  "color: var(--fgColor-muted, #59636e);" +
  "font-size: 12px;" +
  "font-weight: 600;" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-preview," +
"body:not(.wgh-disabled) .wgh-pr-progress," +
"body:not(.wgh-disabled) .wgh-pr-result-details {" +
  "font-size: 12px;" +
"}" +

"body:not(.wgh-disabled) .wgh-pr-result-details ul {" +
  "max-height: 240px;" +
  "max-width: min(720px, 90vw);" +
  "overflow: auto;" +
  "overflow-wrap: anywhere;" +
"}" +

"";

(function () {
  var s = document.createElement('style');
  s.type = "text/css";
  s.innerHTML = styleSheet;
  (document.head || document.documentElement).appendChild(s);
})();
