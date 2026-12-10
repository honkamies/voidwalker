# 📜 Voidwalker Changelog

All notable changes to the Voidwalker browser extension are documented in this file.

---

## [v1.1.6] - 2026-12-10

### 🐛 Fixed
- **Eliminated Impossible Hardware/OS Contradictions & Cross-Frame Desync (Anti-Bot Bypass Fix):**
  - **OS-Consistent GPU & Architecture Pool:** Filtered WebGL GPU vendor/renderer, `platformVersion`, and CPU `architecture` by the host OS so Windows never spoofs `Apple M2 / OpenGL 4.1` or `arm` on `Win64; x64`, and macOS never spoofs `Direct3D11`.
  - **Physically Valid Screen Geometry:** Constrained spoofed `window.screen` dimensions so `screen.width >= window.innerWidth` and `screen.height >= window.innerHeight` always holds (preventing anti-bot flags from `1366x768` screens inside `1920px` browser windows).
  - **Cross-Frame Persona & Cookie Ledger Sync (`sessionStorage`):** Synchronized `FAKE_PERSONA` and poisoned cookie values across the main frame and all same-origin / `about:blank` iframes so iframes report the exact same GPU, Canvas seed, and cookie IDs without double-mutating cookies.
  - **Signed API Preservation:** Skipped URL/body ledger scrubbing on non-tracker requests containing cryptographic signature parameters (`sign=`, `signature=`, `hmac=`, `/h5/mtop.`) so signed e-commerce/banking API calls (such as AliExpress product data endpoints) never fail server-side HMAC verification.

---

## [v1.1.5] - 2026-12-09

### 🐛 Fixed
- **AliExpress Product Page Loading (AWSC Signed Envelopes):**
  - Exempted Alibaba's signed AWSC anti-bot envelopes (`isg`, `umidToken`, `tfstk`) from raw cookie mutation in `SAFE_KEY_PATTERNS` and `SAFE_COOKIE_NAMES`. Because `awsc.js` signs our already-spoofed Canvas, WebGL, Audio, and Battery fingerprints inside `isg`, leaving the signed envelope intact lets AliExpress product pages load cleanly while still feeding Alibaba a fake hardware profile and poisoned `cna` / `ali_apache_id` tracking cookies.

---

## [v1.1.4] - 2026-12-09

### 🐛 Fixed
- **AliExpress / Alibaba Product Page "Illegal Request" Compatibility (Without Disabling Protection):**
  - Exempted Alibaba MTOP cryptographic HMAC request-signing & session cookies (`_m_h5_tk`, `_m_h5_tk_enc`, `_tb_token_`, `x5sec`, `x5secdata`, `acs_usuc_t`, `aep_usuc_f`, `aep_common_f`, `xman_t`, `xman_f`, `xman_us_f`, `intl_locale`, `ali_us_f`) in `SAFE_KEY_PATTERNS` and `SAFE_COOKIE_NAMES` so product detail API calls no longer fail server-side HMAC verification (`Uncaught (in promise) Object` / illegal request errors).
  - Explicitly added AliExpress's pure tracking identifiers (`cna`, `ali_apache_track`, `ali_apache_id`, `_bl_uid`) to `TRACKER_KEY_PATTERNS` and `TRACKER_COOKIE_NAMES` so tracking cookies, silent audio, Canvas, WebGL, and hardware fingerprints remain 100% poisoned on AliExpress.

---

## [v1.1.3] - 2026-12-09

### 🚀 Added
- **Full Silent Audio, `OffscreenCanvas`, and WebGL 3D `readPixels` Coverage:**
  - Hooked `AudioBuffer.prototype.copyFromChannel` (deduplicated with `getChannelData`) plus all remaining `AnalyserNode` readbacks (`getByteFrequencyData`, `getFloatTimeDomainData`, `getByteTimeDomainData`) to defeat AliExpress-style silent oscillator audio fingerprinting across every Web Audio readback method.
  - Hooked `OffscreenCanvas.prototype.convertToBlob`, `OffscreenCanvasRenderingContext2D.prototype.getImageData`, and `OffscreenCanvasRenderingContext2D.prototype.measureText`.
  - Hooked `WebGLRenderingContext.prototype.readPixels` and `WebGL2RenderingContext.prototype.readPixels` to randomize 3D shader pixel output while safely ignoring PBO numeric offsets.
- **Stealth Hardening Against Anti-Spoof "Lie Detectors":**
  - Added `cloakNative()` (`Function.prototype.toString` cloaking via `WeakMap`) so all hooked Canvas, WebGL, Audio, Network, and Hardware APIs return `function <name>() { [native code] }`.
  - Added `"match_about_blank": true` and `"match_origin_as_fallback": true` to `manifest.json` so hidden `about:blank` and `srcdoc` iframes spawned by fingerprinting scripts are hooked at `document_start`.
- **In-Extension Fightback Radar & One-Click Site Diagnostic Report:**
  - Detects and surfaces site fightback signals in real time: `.toString()` anti-spoof probes, cookie re-injection wars (`>=5` overwrite attempts), repeated CMP wall re-locks, and emerging tracking probes (`navigator.gpu.requestAdapter` WebGPU & `RTCPeerConnection.createOffer` WebRTC).
  - Added a **Fightback Radar** panel and **📋 Copy Report** button in the popup that copies a privacy-safe JSON diagnostic snapshot for the active tab.
- **Adversarial Lie-Detector Suite & Weekly GitHub Actions Canary:**
  - Upgraded `test-lab.html` with an automated adversarial stealth benchmark (`window.__VW_RUN_ADVERSARIAL_SUITE__`).
  - Added `.github/workflows/canary.yml` to run Voidwalker inside real Chromium on every push and on a weekly schedule, automatically opening a GitHub Issue if any stealth check or Chromium behavior regresses.

---

## [v1.1.2] - 2026-11-12

### 🐛 Fixed
- **Resolved Canvas2D Readback Warning & Extension Error Flag:**
  - Fixed Chromium extension error (`Canvas2D: Multiple readback operations using getImageData are faster with the willReadFrequently attribute set to true`) triggered on websites with aggressive bot/fraud telemetry and login flows (such as OP Financial Group / `op.fi`).
  - **Zero-Readback Canvas Perturbation:** Refactored `injectCanvasPixelNoise` from synchronous `origGetImageData` / `origPutImageData` readbacks to write-only micro-draw operations (`ctx.fillRect`), completely eliminating GPU readback stalls and preventing Chromium from flagging repeated readback operations in `chrome://extensions -> Errors`.
  - **Canvas Noise Deduplication:** Added `WeakSet` tracking to guarantee that once a canvas element has noise injected, subsequent `toDataURL()` or `toBlob()` calls on the same canvas never trigger repeated perturbations.
  - **Automatic `willReadFrequently: true` Context Injection:** Hooked `HTMLCanvasElement.prototype.getContext` and `OffscreenCanvas.prototype.getContext` to inject `{ willReadFrequently: true }` on 2D rendering contexts whenever `fpCanvas` protection is active, ensuring all native and third-party `getImageData` calls use CPU-backed memory and stay completely silent without console warnings.

---

## [v1.1.1] - 2026-11-02

### 🐛 Fixed
- **Resolved Google Services "Cookie Mismatch" & Authentication Lockout:**
  - Added zero-latency built-in protection (`GOOGLE_DOMAIN_REGEX`) covering all Google properties (`google.com`, `google.fi`, `accounts.google.*`, `mail.google.*`, `drive.google.*`, `photos.google.*`, `googleusercontent.com`, `gstatic.com`, `googleapis.com`, `googlevideo.com`, `youtube.com`, `youtu.be`, `g.co`, `goo.gl`).
  - Implemented synchronous 0.00ms early defense in `src/page-hook.js` so Google services are immediately bypassed at `document_start` before asynchronous storage sync, preventing any initial cookie scrambling or canvas noise.
  - Whitelisted all 35 Google and SSO session/authentication tokens in `SAFE_KEY_PATTERNS` and `SAFE_COOKIE_NAMES` (`SAPISID`, `APISID`, `SSID`, `HSID`, `SID`, `SIDCC`, `NID`, `AEC`, `GAPS`, `LSID`, `OTZ`, `SOCS`, `CONSENT`, `1P_JAR`, `LOGIN_INFO`, `YSC`, `__Secure-.*`, `__Host-.*`, `SECURE_CROSS_ACCOUNT_AUTH_TOKEN`, etc.) so they are never flagged by entropy heuristics or mutated on third-party sites using Google Sign-In.
  - Guarded `writeCookieAcrossDomainScopes` to prevent duplicate or conflicting `.google.com` domain cookies that caused session collision errors.
  - Expanded default whitelists and preset buttons in popup and onboarding welcome pages to include regional domains (`google.fi`) and APIs (`googleapis.com`).

---

## [v1.1.0] - 2026-10-26

### 🚀 Added
- **One-Click Google Ecosystem Whitelist Preset (`+ Google`):**
  - Added dedicated preset pack targeting Google web properties: `google.com`, `googleusercontent.com`, and `gstatic.com`.
  - Fixes breakage on Google Photos (`photos.google.com`), Google Drive (`drive.google.com`), and Gmail where canvas/WebGL noise or tracking cookie mutation prevented image preview rendering, photo editing, and authentication token validation.
  - Automatically covers all subdomains and Google CDN media hosts (`*.googleusercontent.com`, `*.gstatic.com`).
- **One-Click Microsoft 365 & Corporate Whitelist Preset (`+ Microsoft`):**
  - Added dedicated corporate preset pack: `microsoft.com`, `office.com`, `live.com`, `microsoftonline.com`, `sharepoint.com`, and `office365.com`.
  - Guarantees seamless single sign-on (SSO via Microsoft Entra ID / `microsoftonline.com`), SharePoint document libraries, Outlook on the Web, and Teams/Office suites without authentication redirect loops or enterprise policy friction.
- **Enhanced Whitelist Drawer & Onboarding UI:**
  - Integrated Google and Microsoft quick-add preset buttons directly into the popup exclusion drawer (`popup/popup.html`) with responsive flex-wrapping.
  - Expanded first-install welcome and pinning guide (`welcome/welcome.html`) with a 4-card interactive preset pack matrix and live state toggle synchronization.

---

## [v1.0.9] - 2026-10-25

### 🐛 Fixed
- **Fixed Flexbox Squashing on Followed Cookie Ledger Rows in Constrained Viewports:**
  - Resolved root cause where the extension popup bubble in Microsoft Edge and Chromium (constrained to 600px max height) squeezed flex items. Because `.ledger-item-wrap` had `overflow: hidden`, the CSS flexbox specification defaulted its minimum height to `0` instead of `auto`, causing the entire row to collapse into a tight black sliver with invisible text.
  - Added strict `flex-shrink: 0;` across all `.app` sections, `.ledger-section`, `.ledger-feed`, `.ledger-item-wrap`, and `.ledger-row` so they can never be compressed below their intended dimensions.
  - Added explicit `min-height: 36px;` on `.ledger-item-wrap` and `height: 34px; line-height: 34px;` on `.ledger-row`.
  - Configured `body` with `max-height: 600px; overflow-y: auto; overflow-x: hidden;`, allowing smooth, natural vertical scrolling through all defense modules while guaranteeing every ledger row and detail card opens to full height.

---

## [v1.0.8] - 2026-10-25

### 🐛 Fixed
- **Fixed Broken Row Heights & Text Clipping in Followed Cookie Ledger:**
  - Resolved row layout distortion where table rows in `#cookieLedgerList` collapsed to ~22px height with no explicit `line-height`, causing letters, ascenders/descenders, and status badges to clip vertically ("showing only a little part of the text").
  - Re-engineered `.ledger-row` with a comfortable `min-height: 34px`, `padding: 7px 10px`, and explicit `line-height: 1.4` (18px content bounds) for full vertical breathing room.
  - Added `.ledger-name-text` with `overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;` ensuring long or hyphenated cookie names never wrap or break rows.
  - Replaced plain text status tags with a styled, non-wrapping emerald micro-pill badge (`padding: 3px 7px; background: rgba(16, 185, 129, 0.12); border-radius: 4px;`) displaying blocked attempt counts cleanly without wrapping.
  - Enhanced `.ledger-details` with 10.5px typography, 1.5 line height, and a divider border when open.
  - Increased `.ledger-feed.expanded` maximum height from 190px to 250px with custom scrollbars for comfortable multi-item inspection.
- **Eliminated UI Layout Shifts & DOM Thrashing:**
  - Added cache-keyed rendering for both the cookie ledger and intercept activity logs (`lastLedgerKey` and `lastLogKey`).
  - Stopped unconditional `innerHTML = ''` DOM destruction every 1.2 seconds, preserving DOM node references, hover states, keyboard focus, and scroll position when viewing expanded items.
- **Enhanced Accessibility:**
  - Added `role="button"`, `tabindex="0"`, `aria-expanded`, and keyboard `Enter`/`Space` listeners to ledger rows.

---

## [v1.0.7] - 2026-10-25

### 🚀 Added
- **Interactive First-Install Welcome & Pinning Guide (`welcome/welcome.html`):**
  - Automatically opens a dedicated cyber-dark onboarding tab upon first installation (`chrome.runtime.onInstalled`).
  - **Browser-Specific Pinning Guidance:** Auto-detects the browser and displays step-by-step instructions for **Microsoft Edge** (Show in toolbar 👁️), **Google Chrome / Brave** (Pin icon 📌), and **Firefox** (Pin to Toolbar).
  - **Live Defense Overview:** Summarizes the 0.00ms consent spoofer, stateful cookie ledger, 6-surface hardware cloaking, and 2-hour automated identity rotation.
- **One-Click Whitelist Presets (Welcome Page & Popup Drawer):**
  - **`+ Media Pack`:** One-click whitelist toggle for YouTube, Twitch, Netflix, and Spotify to protect video watch history and recommendations.
  - **`+ Work Pack`:** One-click whitelist toggle for Google Meet, Microsoft Teams, and Zoom to ensure mic/webcam hardware IDs and SSO logins work smoothly.
  - Integrated directly inside the extension popup's **Exclusion List (Whitelist)** drawer and the new welcome setup tab.

---

## [v1.0.6] - 2026-10-25

### 🐛 Fixed
- **Eliminated Edge & Chromium CSP Extension Error:**
  - Removed the legacy 15ms DOM `<script>` injection fallback in `content.js` that triggered Content Security Policy (CSP) violations on strict sites (e.g., Edge/Chrome flagging an "Error" on the extension card).
  - Modern Chromium and Firefox browsers natively execute `page-hook.js` via `world: MAIN` at `document_start`, making DOM injection obsolete.
- **Enhanced Extension Stealth:**
  - Removed `web_accessible_resources` exposure from `manifest.json`, preventing third-party tracking scripts from fingerprinting the extension's internal file paths via fetch probes.

---

## [v1.0.5] - 2026-10-25

### 🚀 Added
- **One-Click Site Exclusion List (Whitelist):**
  - Added a one-click `+ Exclude Site` / `✓ Excluded` button in the popup header next to the active domain.
  - Added an expandable **`EXCLUSION LIST (WHITELIST)`** drawer showing live count badges, interactive domain chips, manual domain input (`+ Add`), and `✕` removal buttons.
  - Automatically cleans domain inputs, handling URLs (`https://`), trailing slashes, and `www.` prefixes.
- **Pre-Seeded `youtube.com` Protection Out-of-the-Box:**
  - `youtube.com` is automatically whitelisted by default (and auto-migrated for existing users), ensuring that video playback progress, watch history, account playlists, and resume points work 100% natively without cookie mutation or telemetry interception.
- **Synchronous `0.00ms` Execution Guard:**
  - Persists exclusion state in origin `localStorage` (`__vw_is_excluded__`), allowing `page-hook.js` to initialize in complete passthrough mode at `0.00ms` before any page scripts load.
- **Background Event Filtering:**
  - Background Service Worker now skips HTTP cookie mutations, clears toolbar badges, and ignores beacon telemetry on excluded domains.

---

## [v1.0.4] - 2026-10-25

### 🚀 Added
- **Automated 2-Hour Persona Rotation (Hands-Off Defense):**
  - Identities and fake UUIDs now refresh automatically every 2 hours without requiring manual button clicks.
  - Added background lifecycle watchdog on tab visibility changes and periodic alarms.
  - Automatically purges expired tracking ledger entries from browser memory.
- **On-Demand Update Check Button:**
  - Clicking the version badge in the popup header now instantly queries GitHub for releases, bypassing the network cooldown.
- **UI Clarifications:**
  - Added visual subtitle in the popup explaining the 2-hour automated rotation cycle.

---

## [v1.0.3] - 2026-10-25

### 🧹 Removed
- **Dead Code Cleanup:**
  - Removed unused experimental clean news reader view and 312 lines of legacy DOM parsing code from `content.js` to keep the extension lean, fast, and focused purely on anti-tracking and consent defense.
- **UI Refinement:**
  - Simplified sniffer status banner to clean human-readable messaging (`Active & Guarding` vs technical IAB TCF strings).

---

## [v1.0.2] - 2026-10-25

### 🚀 Added
- **In-Extension GitHub Update Notification System:**
  - Background service worker polls GitHub Releases API on a configurable cooldown.
  - Added animated glowing amber alert dot (`!`) over the shield icon and a banner linking directly to the latest release assets when a newer version is available.
- **Toolbar Badge Indicator:**
  - Displays a subtle `!` badge when an update is available.

---

## [v1.0.1] - 2026-10-25

### 🛡️ Optimized
- **Advanced Publisher & CMP Countermeasures:**
  - Added targeted defenses for Alma Media / il.fi tracking stacks (Sammio, Gravito, ISO timestamp formats).
  - Filtered diagnostic probes and refined Shannon entropy cookie categorization.

---

## [v1.0.0] - 2026-10-25

### 🎉 Initial Release
- **Universal-Encoding Consent Wall Spoofer (`0.00ms`):** Spoofs IAB TCF v2.2 (`__tcfapi`), Sourcepoint, OneTrust, Cookiebot, and Didomi across UTF-8, Latin-1, Windows-1252, and mojibake encodings.
- **Stateful Shadow Cookie Ledger:** Pins fake IDs into cookies and blocks overwrite/re-injection attempts across parent and host-only domains.
- **In-Memory Variable Network Scrubber:** Replaces raw tracking IDs in outgoing `fetch`, `XHR`, and `sendBeacon` calls before packets leave the browser.
- **6-Surface Hardware Privacy Layer:** Spoofs Canvas 2D, WebGL GPU vendor/renderer, AudioContext waveforms, screen dimensions, CPU/RAM specs, and battery status.
- **Cross-Browser Support:** Chromium (Chrome, Brave, Edge, Kiwi, Lemur, Orion) and Firefox (Desktop, Android, LibreWolf, Zen, Waterfox).
