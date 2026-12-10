/**
 * Voidwalker - MAIN World Page Hook (src/page-hook.js)
 * Runs at document_start in the page's MAIN execution world across all frames.
 *
 * Stages:
 *  1. Encoding-Universal Consent Trap Sniffer & Spoofer (IAB TCF v2.2, Sourcepoint/hs.fi, OneTrust, Cookiebot, Didomi, Pay-or-Okay walls)
 *  2. Stateful Cookie Shadow Ledger & Storage Mutator (follows manipulated cookies across overwrites, deletions, version bumps, CookieStore API, and HTTP headers)
 *  3. Outgoing Telemetry Poisoner (hooks sendBeacon, fetch, XHR to feed noisy decoy data to analytics)
 *  4. Hardware & Canvas Fingerprint Spoofer (Canvas, WebGL, AudioContext, Navigator metrics)
 *  5. Background Chaff Generator (injects contradictory interest signals to ruin ad profiles)
 */

(function () {
  'use strict';

  const GUARD_SYMBOL = Symbol.for('__cm_main_guard__');
  if (window[GUARD_SYMBOL]) return;
  try {
    Object.defineProperty(window, GUARD_SYMBOL, {
      value: true,
      configurable: false,
      enumerable: false,
      writable: false
    });
  } catch (_) {
    return;
  }

  // ============================================================================
  // 0. CONFIGURATION & STEALTH BRIDGE TO ISOLATED CONTENT SCRIPT
  // ============================================================================
  const EVENT_TO_ISOLATED = '__cm_evt_bridge__';
  const EVENT_FROM_ISOLATED = '__cm_cfg_bridge__';

  let rawMasterEnabled = true;

  let isExcludedPersisted = null;
  try {
    const val = window.localStorage.getItem('__vw_is_excluded__');
    if (val === '1') isExcludedPersisted = true;
    else if (val === '0') isExcludedPersisted = false;
  } catch (_) {}

  const GOOGLE_DOMAIN_REGEX =
    /(^|\.)(google\.[a-z]{2,3}(\.[a-z]{2})?|googleusercontent\.com|gstatic\.com|googleapis\.com|googlevideo\.com|youtube\.com|youtu\.be|ytimg\.com|g\.co|goo\.gl)$/i;

  const config = {
    enabled: true,
    consentSpoofer: true,
    cookieMutator: true,
    telemetryPoisoner: true,
    fingerprintSpoofer: true,
    fpCanvas: true,
    fpWebGL: true,
    fpAudio: true,
    fpScreen: true,
    fpHardware: true,
    chaffGenerator: true,
    disabledDomains: ['google.com', 'google.fi', 'googleusercontent.com', 'gstatic.com', 'googleapis.com', 'youtube.com']
  };

  function isCurrentDomainDisabled() {
    const host = (location.hostname || '').toLowerCase().replace(/^www\./, '');
    if (!host) return false;
    if (GOOGLE_DOMAIN_REGEX.test(host)) return true;
    if (!Array.isArray(config.disabledDomains) || config.disabledDomains.length === 0) {
      return false;
    }
    return config.disabledDomains.some((d) => {
      let cleanD = String(d || '').toLowerCase().trim();
      cleanD = cleanD.replace(/^[a-zA-Z]+:\/\//, '').split('/')[0].split(':')[0].replace(/^www\./, '');
      return cleanD && (host === cleanD || host.endsWith('.' + cleanD));
    });
  }

  // Synchronous 0.00ms early defense check
  if (isExcludedPersisted !== null) {
    config.enabled = !isExcludedPersisted;
  } else {
    config.enabled = !isCurrentDomainDisabled();
  }

  function applyIncomingConfig(incoming) {
    if (!incoming || typeof incoming !== 'object') return;
    if (typeof incoming.enabled === 'boolean') {
      rawMasterEnabled = incoming.enabled;
    }
    Object.assign(config, incoming);
    const disabled = isCurrentDomainDisabled();
    config.enabled = rawMasterEnabled && !disabled;
    try {
      if (disabled) {
        window.localStorage.setItem('__vw_is_excluded__', '1');
      } else {
        window.localStorage.setItem('__vw_is_excluded__', '0');
      }
    } catch (_) {}
  }

  // Automatic Persona Lifecycle & Time-To-Live (2 Hours)
  const PERSONA_TTL_MS = 2 * 60 * 60 * 1000;
  const TAB_PERSONA_STORAGE_KEY = '__vw_tab_persona_v1__';
  let personaCreatedAt = Date.now();

  function loadOrCreateTabPersona() {
    const now = Date.now();
    try {
      const raw = window.sessionStorage && window.sessionStorage.getItem(TAB_PERSONA_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.persona && parsed.createdAt && (now - parsed.createdAt) < PERSONA_TTL_MS) {
          personaCreatedAt = parsed.createdAt;
          return parsed.persona;
        }
      }
    } catch (_) {}
    const fresh = generateFakePersona();
    personaCreatedAt = now;
    try {
      if (window.sessionStorage) {
        window.sessionStorage.setItem(
          TAB_PERSONA_STORAGE_KEY,
          JSON.stringify({ createdAt: personaCreatedAt, persona: fresh })
        );
      }
    } catch (_) {}
    return fresh;
  }

  function persistTabPersona(personaObj) {
    try {
      if (window.sessionStorage) {
        window.sessionStorage.setItem(
          TAB_PERSONA_STORAGE_KEY,
          JSON.stringify({ createdAt: personaCreatedAt, persona: personaObj })
        );
      }
    } catch (_) {}
  }

  // Generate or reuse a consistent per-tab fake persona across main frame & iframes
  const FAKE_PERSONA = loadOrCreateTabPersona();

  function autoRotatePersonaIfNeeded() {
    if (!config.enabled || !config.cookieMutator) return;
    const now = Date.now();
    if (now - personaCreatedAt >= PERSONA_TTL_MS) {
      personaCreatedAt = now;
      Object.assign(FAKE_PERSONA, generateFakePersona());
      persistTabPersona(FAKE_PERSONA);
      rotateAllLedgerCookiesToNewPersona();
      emitEvent('PERSONA_ROTATED', {
        summary: `Auto-Rotated Fake ID \u2192 ${FAKE_PERSONA.uuid.slice(0, 8)}... (2h TTL Expired)`
      });
    }
  }

  // Check on tab visibility restoration (e.g. user returns to a tab left open for hours)
  try {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        autoRotatePersonaIfNeeded();
      }
    });
    // Check every 5 minutes in background
    setInterval(autoRotatePersonaIfNeeded, 5 * 60 * 1000);
  } catch (_) {}

  function generateFakePersona() {
    const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
    const uuid = () =>
      'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });

    const screens = [
      { w: 1366, h: 768, dpr: 1 },
      { w: 1440, h: 900, dpr: 1 },
      { w: 1536, h: 864, dpr: 1.25 },
      { w: 1680, h: 1050, dpr: 1 },
      { w: 1920, h: 1080, dpr: 1 },
      { w: 2560, h: 1440, dpr: 1.25 },
      { w: 3840, h: 2160, dpr: 1.5 }
    ];

    // Guarantee physically valid screen geometry: screen.width >= innerWidth & screen.height >= innerHeight
    const minW = Math.max(window.innerWidth || 0, window.outerWidth || 0, 1280);
    const minH = Math.max(window.innerHeight || 0, window.outerHeight || 0, 720);
    const validScreens = screens.filter((s) => s.w >= minW && s.h >= minH);
    const screenPool = validScreens.length > 0 ? validScreens : [{ w: Math.max(1920, minW), h: Math.max(1080, minH), dpr: 1 }];

    // OS-consistent GPU & architecture pool so we never spoof Apple M2 on Windows or Direct3D11 on macOS
    const ua = (navigator.userAgent || '').toLowerCase();
    const isMac = /mac os x|macintosh/.test(ua);
    const isLinux = /linux/.test(ua) && !/android/.test(ua);

    const gpus = isMac
      ? [
          { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, Apple M1, OpenGL 4.1)' },
          { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, Apple M2, OpenGL 4.1)' },
          { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, Apple M3, OpenGL 4.1)' }
        ]
      : isLinux
        ? [
            { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Mesa Intel(R) Xe Graphics (TGL GT2), OpenGL 4.6)' },
            { vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 6700 XT (radeonsi), OpenGL 4.6)' },
            { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060/PCIe/SSE2, OpenGL 4.6)' }
          ]
        : [
            { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
            { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Direct3D11 vs_5_0 ps_5_0, D3D11)' },
            { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' },
            { vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)' }
          ];

    const osVersions = isMac ? ['13.6.0', '14.5.0', '15.1.0'] : isLinux ? ['6.5.0', '6.8.0'] : ['10.0.0', '15.0.0'];
    const architectures = isMac ? ['arm'] : ['x86'];
    const decoyTopics = [
      'industrial-hydraulic-excavators',
      'organic-beekeeping-supplies',
      'enterprise-mainframe-cobol',
      'luxury-catamaran-charters',
      'neonatal-strollers-comparison',
      'commercial-concrete-mixers',
      'vintage-accordion-restoration',
      'deep-sea-welding-certification',
      'alpine-goat-cheese-fermentation'
    ];
    const decoyReferrers = [
      'https://www.google.com/',
      'https://duckduckgo.com/',
      'https://news.ycombinator.com/',
      'https://en.wikipedia.org/',
      'https://www.bing.com/'
    ];

    const pickedScreen = screenPool[randInt(0, screenPool.length - 1)];
    const pickedGpu = gpus[randInt(0, gpus.length - 1)];
    const tsSec = Math.floor(Date.now() / 1000) - randInt(3600, 86400 * 30);

    return {
      uuid: uuid(),
      gaClientId: `${randInt(100000000, 999999999)}.${tsSec}`,
      gaSessionPrefix: `GS1.1.${tsSec}.1.1.${tsSec + randInt(5, 300)}.0.0.0`,
      fbpId: `fb.1.${Date.now() - randInt(10000, 900000)}.${randInt(1000000000, 9999999999)}`,
      screen: pickedScreen,
      gpu: pickedGpu,
      cores: [4, 8, 12, 16][randInt(0, 3)],
      memory: [4, 8, 16, 32][randInt(0, 3)],
      canvasNoiseSeed: randInt(1, 254),
      audioNoiseSeed: randInt(1, 99) * 1e-7,
      fontJitterPx: (randInt(1, 9) - 5) * 0.00015,
      batteryLevel: Number((randInt(62, 98) / 100).toFixed(2)),
      platformVersion: osVersions[randInt(0, osVersions.length - 1)],
      architecture: architectures[randInt(0, architectures.length - 1)],
      mediaDeviceSalt: uuid().replace(/-/g, ''),
      topic: decoyTopics[randInt(0, decoyTopics.length - 1)],
      referrer: decoyReferrers[randInt(0, decoyReferrers.length - 1)]
    };
  }

  let bridgeReady = false;
  const earlyEventQueue = [];

  function sendToIsolated(payload) {
    try {
      window.postMessage(payload, '*');
    } catch (_) {}
  }

  function emitEvent(type, detail) {
    if (!config.enabled) return;
    try {
      const payload = {
        __vw_event__: true,
        type,
        detail: {
          ...detail,
          timestamp: Date.now(),
          frameUrl: location.href,
          domain: location.hostname || 'local'
        }
      };
      if (!bridgeReady && earlyEventQueue.length < 60) {
        earlyEventQueue.push(payload);
      }
      sendToIsolated(payload);
    } catch (_) {}
  }

  function flushEarlyEvents() {
    sendToIsolated({ __vw_ack__: true });
    if (bridgeReady) return;
    bridgeReady = true;
    if (!config.enabled) {
      earlyEventQueue.length = 0;
      return;
    }
    while (earlyEventQueue.length > 0) {
      const payload = earlyEventQueue.shift();
      sendToIsolated(payload);
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || typeof event.data !== 'object') return;
    const data = event.data;
    if (!data.__vw_cmd__) return;

    if ((data.type === 'CONFIG' || data.type === 'CONFIG_UPDATE') && data.config) {
      applyIncomingConfig(data.config);
      flushEarlyEvents();
      if (config.enabled && config.cookieMutator) {
        enforceCookieLedgerWatchdog();
      }
    } else if (data.type === 'BRIDGE_READY') {
      flushEarlyEvents();
      if (config.enabled && config.cookieMutator) {
        enforceCookieLedgerWatchdog();
      }
    } else if (data.type === 'ROTATE_PERSONA') {
      personaCreatedAt = Date.now();
      Object.assign(FAKE_PERSONA, generateFakePersona());
      persistTabPersona(FAKE_PERSONA);
      rotateAllLedgerCookiesToNewPersona();
      emitEvent('PERSONA_ROTATED', {
        summary: `Manually Rotated Fake ID \u2192 ${FAKE_PERSONA.uuid.slice(0, 8)}... (${FAKE_PERSONA.screen.w}x${FAKE_PERSONA.screen.h})`
      });
    } else if (data.type === 'GET_LEDGER_SNAPSHOT') {
      emitLedgerSnapshot();
    }
  });

  // ============================================================================
  // 0A. STEALTH NATIVE-CODE CLOAKING & FIGHTBACK RADAR
  // ============================================================================
  const reportedFightbackSignals = new Set();
  function reportFightback(signalKey, vector, summary, severity) {
    if (!config.enabled) return;
    if (reportedFightbackSignals.has(signalKey) || reportedFightbackSignals.size >= 25) return;
    reportedFightbackSignals.add(signalKey);
    emitEvent('FIGHTBACK_DETECTED', {
      signalKey,
      vector: vector || 'anti-spoof',
      severity: severity || 'warn',
      summary: summary || `Site fightback signal: ${signalKey}`
    });
  }

  const cloakedNativeStrings = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  const cloakedFunctionNames = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  const origFnToString = Function.prototype.toString;

  function cloakNative(fn, nativeName) {
    if (typeof fn !== 'function') return fn;
    const label = nativeName || fn.name || '';
    try {
      Object.defineProperty(fn, 'name', {
        value: label,
        configurable: true,
        writable: false,
        enumerable: false
      });
    } catch (_) {}
    if (cloakedNativeStrings) {
      cloakedNativeStrings.set(fn, `function ${label}() { [native code] }`);
    }
    if (cloakedFunctionNames) {
      cloakedFunctionNames.set(fn, label || 'anonymous');
    }
    return fn;
  }

  try {
    const wrappedToString = function toString() {
      if (cloakedNativeStrings && cloakedNativeStrings.has(this)) {
        const fnName = (cloakedFunctionNames && cloakedFunctionNames.get(this)) || 'API';
        if (this !== wrappedToString) {
          reportFightback(
            `toString:${fnName}`,
            'anti-spoof-probe',
            `Anti-Spoof Probe: Site inspected .toString() on ${fnName}() \u2014 cloaked as [native code]`,
            'high'
          );
        }
        return cloakedNativeStrings.get(this);
      }
      return origFnToString.call(this);
    };
    cloakNative(wrappedToString, 'toString');
    Function.prototype.toString = wrappedToString;
  } catch (_) {}

  // ============================================================================
  // 0B. ENCODING-UNIVERSAL TEXT NORMALIZER (UTF-8, Latin-1, Windows-1252, Mojibake, HTML Entities)
  // ============================================================================
  const MOJIBAKE_MAP = [
    [/\u00c3\u00a4|\u00c3\u0084|\u00c3\u0192\u00c2\u00a4|&auml;|&#228;|&#xE4;/gi, 'a'],
    [/\u00c3\u00b6|\u00c3\u0096|\u00c3\u0192\u00c2\u00b6|&ouml;|&#246;|&#xF6;/gi, 'o'],
    [/\u00c3\u00a5|\u00c3\u0085|\u00c3\u0192\u00c2\u00a5|&aring;|&#229;|&#xE5;/gi, 'a'],
    [/\u00c3\u00bc|\u00c3\u009c|&uuml;|&#252;|&#xFC;/gi, 'u'],
    [/\u00c3\u00a9|\u00c3\u0089|\u00c3\u00a8|\u00c3\u00aa|&eacute;|&#233;/gi, 'e'],
    [/\u00c3\u009f|&szlig;/gi, 'ss'],
    [/\u00e2\u0080\u0093|\u00e2\u0080\u0094|&ndash;|&mdash;/g, '-'],
    [/\u00c2\u00a0|&nbsp;/g, ' ']
  ];

  /**
   * Normalizes any string regardless of whether the page is UTF-8, ISO-8859-1,
   * Windows-1252, double-encoded Mojibake, or HTML-entity encoded into a clean
   * ASCII-folded lowercase string for rock-solid matching.
   */
  function normalizeEncodingToAscii(input) {
    if (!input || typeof input !== 'string') return '';
    let str = input;
    for (let i = 0; i < MOJIBAKE_MAP.length; i++) {
      str = str.replace(MOJIBAKE_MAP[i][0], MOJIBAKE_MAP[i][1]);
    }
    try {
      str = str.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    } catch (_) {}
    // Also map any remaining Nordic/European chars directly
    str = str
      .replace(/[\u00e4\u00e5\u00e0\u00e1\u00e2\u00e3\u00c4\u00c5\u00c0\u00c1\u00c2\u00c3]/g, 'a')
      .replace(/[\u00f6\u00f2\u00f3\u00f4\u00f5\u00f8\u00d6\u00d2\u00d3\u00d4\u00d5\u00d8]/g, 'o')
      .replace(/[\u00fc\u00f9\u00fa\u00fb\u00dc\u00d9\u00da\u00db]/g, 'u')
      .replace(/[\u00eb\u00e8\u00e9\u00ea\u00cb\u00c8\u00c9\u00ca]/g, 'e')
      .replace(/[\u00df]/g, 'ss')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    return str;
  }

  // ============================================================================
  // 1. STAGE 1: HEURISTIC CONSENT TRAP SNIFFER & SPOOFER
  // ============================================================================
  const detectedCMPs = new Set();
  let cmpTriggerAttempts = 0;

  function reportCMP(name, action) {
    cmpTriggerAttempts++;
    if (cmpTriggerAttempts === 4) {
      reportFightback(
        `cmp:relock:${name}`,
        'cmp-fightback',
        `CMP Fightback: Consent wall (${name}) re-appeared multiple times after unlock`,
        'warn'
      );
    }
    const key = `${name}:${action}`;
    if (detectedCMPs.has(key)) return;
    detectedCMPs.add(key);
    emitEvent('CMP_DETECTED', {
      cmp: name,
      action,
      summary: `${name} \u2014 ${action}`
    });
  }

  // 1A. Synthetic IAB TCF v2.2 & USPrivacy (USP) API Spoofer
  function buildFakeTCData(listenerId) {
    const allTrue = {};
    for (let i = 1; i <= 24; i++) allTrue[i] = true;
    const vendorConsents = {};
    for (let i = 1; i <= 1000; i++) vendorConsents[i] = true;

    return {
      tcString: 'CP1a2bAP1a2bAAHABBENArCgAP_AAH_AAAqIHPN_T9fb2vj-_Z99_tkeYwf95y3p-wzhheMs-8NyZeH_B4Wv2MyvBX4JiQKGRgksjLBAQdtHGlcTQgBwIlViTLMYk2MjzNKJrJEilsbO2dYGD9Pn8HT3ZCY70-vv__7v3ff_3g',
      tcfPolicyVersion: 4,
      cmpId: 6,
      cmpVersion: 1,
      gdprApplies: true,
      eventStatus: 'useractioncomplete',
      cmpStatus: 'loaded',
      listenerId: listenerId || 1,
      isServiceSpecific: true,
      useNonStandardTexts: false,
      publisherCC: 'FI',
      purposeOneTreatment: false,
      purpose: {
        consents: allTrue,
        legitimateInterests: allTrue
      },
      vendor: {
        consents: vendorConsents,
        legitimateInterests: vendorConsents
      },
      specialFeatureOptins: { 1: true, 2: true },
      publisher: {
        consents: allTrue,
        legitimateInterests: allTrue,
        customPurpose: { consents: allTrue, legitimateInterests: allTrue }
      }
    };
  }

  function setupTCFSpoofer() {
    let realTcfApi = window.__tcfapi;

    const fakeTcfHandler = function (command, version, callback, parameter) {
      if (!config.enabled || !config.consentSpoofer) {
        if (typeof realTcfApi === 'function') {
          return realTcfApi(command, version, callback, parameter);
        }
        return;
      }

      reportCMP('IAB TCF v2.2 (__tcfapi)', 'Spoofed TCF v2.2 Full Consent');

      if (typeof realTcfApi === 'function') {
        try {
          realTcfApi(command, version, (data, success) => {
            if (data && (data.eventStatus === 'cmpuishown' || !success)) {
              if (typeof callback === 'function') {
                callback(buildFakeTCData(data.listenerId), true);
              }
            } else if (typeof callback === 'function') {
              callback(data || buildFakeTCData(), true);
            }
          }, parameter);
          return;
        } catch (_) {}
      }

      if (typeof callback === 'function') {
        if (command === 'ping') {
          callback({
            gdprApplies: true,
            cmpLoaded: true,
            cmpStatus: 'loaded',
            displayStatus: 'hidden',
            apiVersion: '2.2',
            cmpVersion: 1,
            cmpId: 6,
            gvlVersion: 35,
            tcfPolicyVersion: 4
          }, true);
        } else {
          callback(buildFakeTCData(1), true);
        }
      }
    };

    try {
      Object.defineProperty(window, '__tcfapi', {
        configurable: true,
        get() {
          return fakeTcfHandler;
        },
        set(fn) {
          realTcfApi = fn;
          reportCMP('IAB TCF v2.2', 'Intercepted site __tcfapi registration');
        }
      });
    } catch (_) {
      window.__tcfapi = fakeTcfHandler;
    }

    if (!window.__uspapi) {
      window.__uspapi = function (command, version, callback) {
        if (typeof callback === 'function') {
          callback({ version: 1, uspString: '1YNN' }, true);
        }
      };
    }
  }

  setupTCFSpoofer();

  // 1B. Known CMP & "Pay or Okay" Auto-Acceptor + Wall Unlocker
  const CMP_ACCEPT_SELECTORS = [
    // Sourcepoint (hs.fi, is.fi, aamulehti.fi, The Guardian news, etc.)
    'button.sp_choice_type_11',
    '.message-component.message-button.no-children.focusable.sp_choice_type_11',
    'button[title="Hyv\u00e4ksy kaikki"]',
    'button[title="Hyv\u00e4ksy"]',
    'button[title="Hyvaksy kaikki"]',
    'button[title="Accept all"]',
    'button[title="Accept All"]',
    'button[title="Allow all"]',
    'button[aria-label="Hyv\u00e4ksy kaikki"]',
    'button[aria-label="Accept all"]',
    // OneTrust
    '#onetrust-accept-btn-handler',
    // Cookiebot
    '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
    '#CybotCookiebotDialogBodyButtonAccept',
    // Didomi
    '#didomi-notice-agree-button',
    // Quantcast
    '.qc-cmp2-summary-buttons button[mode="primary"]',
    '#qc-cmp2-ui button[mode="primary"]',
    // Gravito / Finnish media CMPs
    '.gravitoCMP-modal-btn-accept-all',
    '#gravitoCMP-accept-all',
    // TrustArc / Usercentrics / Complianz / Osano
    '#truste-consent-button',
    'button[data-testid="uc-accept-all-button"]',
    '.cmplz-accept',
    '.osano-cm-accept-all',
    // Explicit test-lab & generic data attributes
    '[data-voidwalker-accept]',
    '[data-testid="accept-all-cookies"]',
    'button[data-action="accept-all"]'
  ];

  // Encoding-normalized (ASCII-folded) accept button patterns:
  // Matches UTF-8, ISO-8859-1, Windows-1252, and Mojibake variants of Finnish, Swedish, English, German, French, Spanish
  const NORMALIZED_ACCEPT_PATTERNS = [
    /^hyvaksy kaikki(\s+evasteet)?$/,
    /^hyvaksy(\s+evasteet)?$/,
    /^salli kaikki(\s+evasteet)?$/,
    /^ok,?\s*hyvaksyn$/,
    /^jatka ja hyvaksy$/,
    /^accept all(\s+cookies)?$/,
    /^allow all(\s+cookies)?$/,
    /^accept(\s+cookies)?$/,
    /^i agree$/,
    /^agree and continue$/,
    /^agree to all$/,
    /^godkann alla(\s+kakor|\s+cookies)?$/,
    /^acceptera alla(\s+kakor|\s+cookies)?$/,
    /^alle akzeptieren$/,
    /^alles akzeptieren$/,
    /^allen zustimmen$/,
    /^tout accepter$/,
    /^aceptar todo(s)?$/
  ];

  // Normalized forbidden words (Subscribe / Pay / Settings / Reject / Manage) — NEVER CLICK
  const NORMALIZED_FORBIDDEN_TEXT =
    /tilaa|subscribe|kirjaudu|log\s*in|sign\s*in|pay|maksa|osto|kassalle|asetukset|settings|manage|hallitse|read more|lue lisaa|customize|muokkaa|valitse|reject|hylkaa/;

  const clickedButtons = new WeakSet();

  function unlockBodyScroll() {
    if (!document.documentElement || !document.body) return;
    if (document.documentElement.classList.contains('sp-message-open')) {
      document.documentElement.classList.remove('sp-message-open');
      reportCMP('Sourcepoint CMP', 'Removed sp-message-open scroll lock');
    }
    const checkEls = [document.documentElement, document.body];
    for (const el of checkEls) {
      if (!el) continue;
      const computed = window.getComputedStyle(el);
      if (computed.overflow === 'hidden' || computed.overflowY === 'hidden' || el.style.overflow === 'hidden') {
        el.style.setProperty('overflow', 'auto', 'important');
        el.style.setProperty('overflow-y', 'auto', 'important');
      }
      if (el.style.position === 'fixed') {
        el.style.setProperty('position', 'static', 'important');
      }
    }
  }

  function scanAndDefeatConsentWalls() {
    if (!config.enabled || !config.consentSpoofer) return;

    // 1. Check programmatic CMP APIs first
    try {
      if (window.OneTrust && typeof window.OneTrust.AllowAll === 'function' && !detectedCMPs.has('OneTrust:API')) {
        detectedCMPs.add('OneTrust:API');
        window.OneTrust.AllowAll();
        reportCMP('OneTrust', 'Triggered OneTrust.AllowAll() + Poisoning');
      }
      if (window.Cookiebot && typeof window.Cookiebot.submitCustomConsent === 'function' && !window.Cookiebot.consented) {
        window.Cookiebot.submitCustomConsent(true, true, true);
        reportCMP('Cookiebot', 'Submitted fake full consent via Cookiebot API');
      }
      if (window.Didomi && typeof window.Didomi.setUserAgreeToAll === 'function' && !detectedCMPs.has('Didomi:API')) {
        detectedCMPs.add('Didomi:API');
        window.Didomi.setUserAgreeToAll();
        reportCMP('Didomi', 'Triggered Didomi.setUserAgreeToAll()');
      }
    } catch (_) {}

    // 2. Check known CMP button selectors
    for (const selector of CMP_ACCEPT_SELECTORS) {
      let btn = null;
      try {
        btn = document.querySelector(selector);
      } catch (_) {}
      if (btn && !clickedButtons.has(btn)) {
        const rawText = (btn.innerText || btn.textContent || btn.title || btn.getAttribute('aria-label') || '').trim();
        const normText = normalizeEncodingToAscii(rawText);
        if (!NORMALIZED_FORBIDDEN_TEXT.test(normText)) {
          clickedButtons.add(btn);
          reportCMP('CMP Consent Wall', `Auto-accepted via selector (${selector})`);
          btn.click();
          setTimeout(() => {
            unlockBodyScroll();
            enforceCookieLedgerWatchdog();
          }, 150);
          return;
        }
      }
    }

    // 3. Encoding-resilient heuristic scan inside CMP iframes or modal overlays
    const isCmpFrame = /privacy-mgmt\.com|sourcepoint|sp\.hs\.fi|sp\.is\.fi|consent|cmp|cookie/i.test(location.href);
    const modalContainers = isCmpFrame
      ? [document.body]
      : document.querySelectorAll(
          '[id*="sp_message"], [class*="sp_message"], [id*="cookie"], [class*="cookie"], [id*="consent"], [class*="consent"], [id*="cmp"], [class*="cmp"], [role="dialog"], [aria-modal="true"]'
        );

    for (const container of modalContainers) {
      if (!container) continue;
      const buttons = container.querySelectorAll('button, a[role="button"], input[type="button"], input[type="submit"]');
      for (const btn of buttons) {
        if (clickedButtons.has(btn)) continue;
        const rawLabel = (
          btn.innerText ||
          btn.textContent ||
          btn.value ||
          btn.getAttribute('aria-label') ||
          btn.getAttribute('title') ||
          ''
        )
          .replace(/\s+/g, ' ')
          .trim();
        if (!rawLabel || rawLabel.length > 50) continue;

        const normLabel = normalizeEncodingToAscii(rawLabel);
        if (!normLabel || NORMALIZED_FORBIDDEN_TEXT.test(normLabel)) continue;

        const matchesAccept = NORMALIZED_ACCEPT_PATTERNS.some((rx) => rx.test(normLabel));
        if (matchesAccept) {
          clickedButtons.add(btn);
          const cmpName = isCmpFrame ? `CMP Frame (${location.hostname})` : 'Heuristic Pay-or-Okay Sniffer';
          reportCMP(cmpName, `Auto-triggered "${rawLabel}" & locked tracking IDs`);
          btn.click();

          if (!isCmpFrame && container !== document.body && container !== document.documentElement) {
            setTimeout(() => {
              if (container && container.parentNode) {
                container.style.setProperty('display', 'none', 'important');
              }
              unlockBodyScroll();
              enforceCookieLedgerWatchdog();
            }, 120);
          }
          return;
        }
      }
    }

    // 4. Clean up lingering Sourcepoint backdrop if consent cookies already exist
    const spContainer = document.querySelector('div[id^="sp_message_container"]');
    if (spContainer && rawCookieGet().includes('euconsent-v2')) {
      spContainer.style.setProperty('display', 'none', 'important');
      unlockBodyScroll();
    }
  }

  const startConsentObserver = () => {
    scanAndDefeatConsentWalls();
    const obs = new MutationObserver(() => {
      scanAndDefeatConsentWalls();
    });
    obs.observe(document.documentElement || document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style']
    });
    setInterval(scanAndDefeatConsentWalls, 1200);
  };

  if (document.documentElement) {
    startConsentObserver();
  } else {
    window.addEventListener('DOMContentLoaded', startConsentObserver, { once: true });
  }

  // ============================================================================
  // 2. STAGE 2: STATEFUL COOKIE SHADOW LEDGER & STORAGE MUTATOR
  //    Follows every manipulated cookie across overwrites, deletions, version bumps,
  //    CookieStore API calls, and background HTTP Set-Cookie headers.
  // ============================================================================

  // Functional & consent-unlock cookies that MUST remain intact so walls stay unlocked & logins work
  const SAFE_KEY_PATTERNS =
    /^(?:__vw_.*|euconsent-v2|consentDate|sammio-init-time|test[_-]?0\.|__.*test__|OptanonAlertBoxClosed|OptanonConsent|CookieConsent|_sp_v1_data|_sp_v1_ss|_sp_v1_opt|_sp_su|_sp_local_state|_sp_non_keyed_local_state|sp_tcfv2|didomi_token|didomi_dcs|PHPSESSID|JSESSIONID|ASP\.NET_SessionId|connect\.sid|__Host-.*|__Secure-.*|csrf.*|xsrf.*|auth.*|session.*|login.*|cart.*|theme.*|lang.*|locale.*|cf_clearance|__cf_bm|SAPISID|APISID|SSID|HSID|SID|SIDCC|NID|AEC|GAPS|LSID|OTZ|SOCS|CONSENT|1P_JAR|SNID|ANID|OGPC|OGP|SEARCH_SAMESITE|ACCOUNT_CHOOSER|LOGIN_INFO|SMSV|PM_V2|COMPASS|PREF|YSC|VISITOR_INFO1_LIVE|VISITOR_PRIVACY_METADATA|SECURE_CROSS_ACCOUNT_AUTH_TOKEN|ESTSAUTH.*|ESTSAUTHPERSISTENT|ESTSAUTHLIGHT|SignInStateCookie|MSPOK|buid|fpc|myacinfo|dqsid|ubid-main|at-main|sess-at-main|_m_h5_tk|_m_h5_tk_enc|_tb_token_|x5sec|x5secdata|acs_usuc_t|aep_usuc_f|aep_common_f|xman_t|xman_f|xman_us_f|intl_locale|ali_us_f|isg|umidToken|tfstk)$/i;

  // Tracker cookie name patterns (matches versioned suffixes like _ga_ABC123, _sp_v2_uid, consentUUID_v2, Sammio sammio-bsid, Chartbeat _cb, Cxense cX_, Piano _pcid, etc.)
  const TRACKER_KEY_PATTERNS =
    /^(_ga($|_)|_gid($|_)|_gat($|_)|_gcl_|_fbp($|_)|_fbc($|_)|_uetsid|_uetvid|consentUUID|_sp_v\d+_uid|_sp_v\d+_p|_sp_user_consent_|sammio-bsid|@almamedia\/sammio-client|_cb($|_)|_chartbeat|_v__chartbeat|_pcid|_pctx|_pprv|cX_|FPID|FPLC|im_uid|s_ecid|AMCV_|AMCVS_|s_cc$|s_sq$|s_vi|demdex|IDE$|muid|uuid2|anj$|_ym_|hubspotutk|ajs_anonymous_id|ajs_user_id|mp_.*_mixpanel|amplitude_id|_pin_unauth|_ttp|criteo|cto_|outbrain|taboola|lotame|panoramaId|__gads|__gpi|utag_main|_parsely|_cx_|permutive|cna$|ali_apache_track|ali_apache_id|_bl_uid)/i;

  /**
   * Canonical family name for version-bump detection.
   * Example: '_sp_v1_uid' and '_sp_v2_uid' -> '_sp_v*_uid'
   *          'consentUUID_2' -> 'consentuuid'
   */
  function getCanonicalCookieFamily(name) {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/_v\d+/g, '_v*')
      .replace(/[-_.]v?\d+$/g, '');
  }

  /**
   * Stateful Shadow Ledger of all cookies we have manipulated on this page:
   * cookieName -> {
   *   name: string,
   *   family: string,
   *   originalFirstSeen: string,
   *   lastSiteAttemptedVal: string,
   *   poisonedVal: string,
   *   versionCount: number,
   *   reInjectionsBlocked: number,
   *   wasClearedBySite: boolean,
   *   attrs: string,
   *   updatedAt: number
   * }
   */
  const cookieLedger = new Map();
  // Also index by canonical family so if the site injects a version-bumped cookie name
  // (e.g., consentUUID_v2), we link its lineage!
  const familyLedger = new Map();
  // Set of all active poisoned values we generated so we NEVER double-mutate our own values
  const ourPoisonedValues = new Set();

  function calculateShannonEntropy(str) {
    if (!str || str.length === 0) return 0;
    const freq = {};
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      freq[ch] = (freq[ch] || 0) + 1;
    }
    let entropy = 0;
    const len = str.length;
    for (const ch in freq) {
      const p = freq[ch] / len;
      entropy -= p * Math.log2(p);
    }
    return entropy;
  }

  function decodeCookieValSafe(val) {
    if (!val) return '';
    try {
      return decodeURIComponent(val);
    } catch (_) {
      return val;
    }
  }

  function isTrackingKeyOrValue(key, val) {
    if (!key || SAFE_KEY_PATTERNS.test(key)) return false;
    // Ignore browser feature-detection probes like localStorage.setItem('test_0.123', 'test_0.123')
    if (key === val && /^test/i.test(key)) return false;

    const decoded = decodeCookieValSafe(val);
    // Never scramble raw ISO-8601 calendar timestamps (e.g. 2026-10-25T11:00:39.822Z)
    if (decoded && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(decoded)) return false;

    if (cookieLedger.has(key)) return true; // Once tracked in our ledger, we ALWAYS follow it!
    if (TRACKER_KEY_PATTERNS.test(key)) return true;
    const family = getCanonicalCookieFamily(key);
    if (familyLedger.has(family)) return true; // Version-bumped successor of a tracked cookie!

    // Heuristic: high-entropy random ID (UUID, hex hash, or long token)
    if (decoded && decoded.length >= 16 && decoded.length <= 160) {
      const entropy = calculateShannonEntropy(decoded);
      if (entropy >= 3.6 && /^[a-zA-Z0-9_\-.:|%+]+$/.test(val)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Generates a format-preserving fake value tied deterministically to FAKE_PERSONA
   * and the cookie's canonical family, so even if the site re-injects or bumps versions,
   * the tracker receives a consistent fake persona without our software losing track.
   */
  function computePoisonedValue(key, rawVal) {
    if (!rawVal) return rawVal;
    if (ourPoisonedValues.has(rawVal)) return rawVal;

    // 1. Google Analytics 4 Session Cookie: GS1.1.<ts>.<count>.<eng>.<ts2>.0.0.0
    if (/^GS1\.\d+\.\d+/.test(rawVal)) {
      return FAKE_PERSONA.gaSessionPrefix;
    }
    // 2. Google Analytics Universal / GA4 Client ID: GA1.1.123456789.1700000000
    if (/^GA1\.\d+\.\d+\.\d+/.test(rawVal)) {
      return `GA1.1.${FAKE_PERSONA.gaClientId}`;
    }
    // 3. Meta Pixel: fb.1.1700000000.123456789
    if (/^fb\.\d+\.\d+\.\d+/.test(rawVal)) {
      return FAKE_PERSONA.fbpId;
    }
    // 4. Standard UUID v4 or UUID with suffix/JSON wrapper (e.g., consentUUID on hs.fi/il.fi or @almamedia/sammio-client)
    if (/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(rawVal)) {
      return rawVal.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, FAKE_PERSONA.uuid);
    }
    // Never corrupt JSON syntax if a JSON storage object does not contain a UUID yet
    if (rawVal.startsWith('{') || rawVal.startsWith('[')) {
      return rawVal;
    }

    // 5. Format-preserving character-class mutation seeded by FAKE_PERSONA.uuid + canonical key family
    //    Because this is seeded by (FAKE_PERSONA.uuid + family), it is deterministic for the persona
    //    and preserves exact delimiters (|, ., -, %, :) and character classes (digits, hex, upper/lower alpha).
    const family = getCanonicalCookieFamily(key);
    const seedStr = FAKE_PERSONA.uuid.replace(/-/g, '') + family;
    let out = '';
    for (let i = 0; i < rawVal.length; i++) {
      const ch = rawVal[i];
      // Preserve URL-encoded %XX sequences intact
      if (ch === '%' && i + 2 < rawVal.length && /^[0-9a-fA-F]{2}$/.test(rawVal.slice(i + 1, i + 3))) {
        out += rawVal.slice(i, i + 3);
        i += 2;
        continue;
      }
      const code = (seedStr.charCodeAt(i % seedStr.length) + i * 7) % 29 + 1;
      if (ch >= '0' && ch <= '9') {
        out += String(((i + code) % 9) + 1);
      } else if (ch >= 'a' && ch <= 'f') {
        out += ((i + code) % 15 + 1).toString(16);
      } else if (ch >= 'A' && ch <= 'F') {
        out += ((i + code) % 15 + 1).toString(16).toUpperCase();
      } else if (ch >= 'a' && ch <= 'z') {
        out += String.fromCharCode(97 + ((i + code) % 26));
      } else if (ch >= 'A' && ch <= 'Z') {
        out += String.fromCharCode(65 + ((i + code) % 26));
      } else {
        out += ch;
      }
    }
    if (out === rawVal && rawVal.length > 0) {
      out = out.slice(0, -1) + (out.endsWith('1') ? '2' : '1');
    }
    return out;
  }

  /**
   * Registers or updates a cookie in the Stateful Shadow Ledger and returns the authoritative poisoned value.
   */
  function trackAndMutateInLedger(key, incomingVal, rawAttrTail, sourceLabel) {
    const cleanKey = String(key || '').trim();
    const cleanVal = String(incomingVal || '').trim();
    const family = getCanonicalCookieFamily(cleanKey);

    let entry = cookieLedger.get(cleanKey);

    // Check if the site is trying to delete/expire a cookie we are following
    const isExpiryDelete =
      cleanVal === '' ||
      /max-age\s*=\s*-?0\b/i.test(rawAttrTail || '') ||
      /expires\s*=\s*[^;]*1970/i.test(rawAttrTail || '');

    if (isExpiryDelete) {
      if (entry) {
        entry.wasClearedBySite = true;
        entry.reInjectionsBlocked++;
        entry.updatedAt = Date.now();
        emitEvent('COOKIE_REINJECTION_BLOCKED', {
          name: cleanKey,
          cookieName: cleanKey,
          lockedValue: entry.poisonedVal,
          poisoned: entry.poisonedVal,
          source: 'JS',
          summary: `Blocked cookie deletion on '${cleanKey}' \u2014 restored fake ID ${entry.poisonedVal.slice(0, 12)}...`
        });
        return { poisonedVal: entry.poisonedVal, isDeletion: false, restoredFromDelete: true, entry };
      }
      return { poisonedVal: cleanVal, isDeletion: true, entry: null };
    }

    // Check cross-frame poisoned values in sessionStorage so iframes never double-mutate a cookie
    let sharedPoisoned = null;
    try {
      const rawMap = window.sessionStorage && window.sessionStorage.getItem('__vw_poisoned_cookies_v1__');
      if (rawMap) {
        const parsed = JSON.parse(rawMap);
        if (parsed && parsed[cleanKey] && parsed[cleanKey] === cleanVal) {
          sharedPoisoned = parsed[cleanKey];
        }
      }
    } catch (_) {}

    if (sharedPoisoned) {
      ourPoisonedValues.add(sharedPoisoned);
      if (!entry) {
        entry = {
          name: cleanKey,
          family,
          originalFirstSeen: cleanVal,
          lastSiteAttemptedVal: cleanVal,
          poisonedVal: sharedPoisoned,
          versionCount: 1,
          reInjectionsBlocked: 0,
          wasClearedBySite: false,
          attrs: rawAttrTail || '; path=/',
          updatedAt: Date.now(),
          lastReportedAt: Date.now()
        };
        cookieLedger.set(cleanKey, entry);
        familyLedger.set(family, entry);
      }
      return { poisonedVal: sharedPoisoned, isReInjection: false, alreadyOurs: true, entry };
    }

    // If incomingVal is ALREADY our poisoned value, do not re-mutate!
    if (entry && cleanVal === entry.poisonedVal) {
      return { poisonedVal: entry.poisonedVal, isReInjection: false, alreadyOurs: true, entry };
    }
    if (ourPoisonedValues.has(cleanVal) && entry) {
      return { poisonedVal: entry.poisonedVal, isReInjection: false, alreadyOurs: true, entry };
    }

    // Check if this is a version-bumped cookie name from an existing family (e.g. consentUUID -> consentUUID_v2)
    const familyEntry = familyLedger.get(family);

    // Compute the authoritative poisoned value for this cookie:
    // If we already locked a poisonedVal for this cookie (or its canonical family), keep it stable!
    let poisonedVal;
    if (entry && entry.poisonedVal) {
      poisonedVal = entry.poisonedVal;
    } else if (familyEntry && familyEntry.poisonedVal) {
      poisonedVal = familyEntry.poisonedVal;
    } else {
      poisonedVal = computePoisonedValue(cleanKey, cleanVal);
    }

    ourPoisonedValues.add(poisonedVal);
    try {
      if (window.sessionStorage) {
        const rawMap = window.sessionStorage.getItem('__vw_poisoned_cookies_v1__');
        const map = rawMap ? JSON.parse(rawMap) : {};
        map[cleanKey] = poisonedVal;
        window.sessionStorage.setItem('__vw_poisoned_cookies_v1__', JSON.stringify(map));
      }
    } catch (_) {}

    if (!entry) {
      const inheritedVersion = familyEntry ? familyEntry.versionCount + 1 : 1;
      const isVersionBump = Boolean(familyEntry && familyEntry.name !== cleanKey);
      entry = {
        name: cleanKey,
        family,
        originalFirstSeen: cleanVal,
        lastSiteAttemptedVal: cleanVal,
        poisonedVal,
        versionCount: inheritedVersion,
        reInjectionsBlocked: isVersionBump ? 1 : 0,
        wasClearedBySite: false,
        attrs: rawAttrTail || '; path=/',
        updatedAt: Date.now(),
        lastReportedAt: Date.now()
      };
      cookieLedger.set(cleanKey, entry);
      familyLedger.set(family, entry);

      emitEvent(isVersionBump ? 'COOKIE_REINJECTION_BLOCKED' : 'COOKIE_MUTATED', {
        name: cleanKey,
        cookieName: cleanKey,
        poisoned: poisonedVal,
        lockedValue: poisonedVal,
        source: 'JS',
        originalPreview: cleanVal.slice(0, 18),
        mutatedPreview: poisonedVal.slice(0, 18),
        version: entry.versionCount,
        summary: isVersionBump
          ? `Followed version-bumped cookie '${cleanKey}' (from '${familyEntry.name}') \u2192 ${poisonedVal.slice(0, 12)}...`
          : `Cookie '${cleanKey}' (${sourceLabel}): ${cleanVal.slice(0, 10)}... \u2192 ${poisonedVal.slice(0, 10)}...`
      });
    } else {
      // We are ALREADY following this cookie! Check if the page tried to inject a new value/version
      const isNewAttempt = cleanVal !== entry.lastSiteAttemptedVal || entry.wasClearedBySite;
      entry.lastSiteAttemptedVal = cleanVal;
      entry.poisonedVal = poisonedVal;
      if (rawAttrTail && !/max-age\s*=\s*-?0\b/i.test(rawAttrTail) && !/expires\s*=\s*[^;]*1970/i.test(rawAttrTail)) {
        entry.attrs = rawAttrTail;
      }
      const now = Date.now();
      entry.updatedAt = now;

      if (isNewAttempt) {
        entry.versionCount++;
        const reason = entry.wasClearedBySite ? 'delete+reinject' : `v${entry.versionCount} overwrite`;
        const wasExplicitClear = entry.wasClearedBySite;
        entry.wasClearedBySite = false;

        // Rate-limit badge/log notifications for background heartbeat timers (e.g. GA4 on hs.fi)
        // so we block the write 100% of the time without inflating the counter while idle
        if (wasExplicitClear || !entry.lastReportedAt || now - entry.lastReportedAt >= 30000 || entry.reInjectionsBlocked === 0) {
          entry.reInjectionsBlocked++;
          entry.lastReportedAt = now;
          emitEvent('COOKIE_REINJECTION_BLOCKED', {
            name: cleanKey,
            cookieName: cleanKey,
            poisoned: poisonedVal,
            lockedValue: poisonedVal,
            source: 'JS',
            originalPreview: cleanVal.slice(0, 18),
            mutatedPreview: poisonedVal.slice(0, 18),
            version: entry.versionCount,
            reInjection: true,
            summary: `Blocked ${reason} on '${cleanKey}' \u2014 kept fake ID ${poisonedVal.slice(0, 12)}...`
          });
        }
      }
    }

    return { poisonedVal, isReInjection: entry.reInjectionsBlocked > 0, alreadyOurs: false, entry };
  }

  // Raw native cookie getter/setter references
  const nativeCookieDesc =
    Object.getOwnPropertyDescriptor(Document.prototype, 'cookie') ||
    Object.getOwnPropertyDescriptor(HTMLDocument.prototype, 'cookie');

  function rawCookieGet() {
    if (nativeCookieDesc && nativeCookieDesc.get) {
      try {
        return nativeCookieDesc.get.call(document) || '';
      } catch (_) {}
    }
    return '';
  }

  function rawCookieSet(cookieStr) {
    if (nativeCookieDesc && nativeCookieDesc.set) {
      try {
        nativeCookieDesc.set.call(document, cookieStr);
      } catch (_) {}
    }
  }

  /**
   * Overwrites a cookie across both host-only and parent-domain scopes (e.g. www.hs.fi and .hs.fi)
   * so parent-domain cookies never linger alongside host-only cookies in document.cookie.
   */
  function writeCookieAcrossDomainScopes(k, poisonedVal, attrTail) {
    if (attrTail && /domain\s*=/i.test(attrTail)) {
      rawCookieSet(`${k}=${poisonedVal}${attrTail}`);
      return;
    }
    rawCookieSet(`${k}=${poisonedVal}${attrTail || '; path=/'}`);
    try {
      const host = (location.hostname || '').toLowerCase();
      if (GOOGLE_DOMAIN_REGEX.test(host) || isCurrentDomainDisabled()) return;
      const parts = host.split('.');
      if (parts.length >= 2) {
        const rootDomain = parts.slice(-2).join('.');
        rawCookieSet(`${k}=${poisonedVal}; domain=.${rootDomain}; path=/`);
      }
    } catch (_) {}
  }

  function rotateAllLedgerCookiesToNewPersona() {
    ourPoisonedValues.clear();
    for (const [key, entry] of cookieLedger.entries()) {
      const newPoison = computePoisonedValue(key, entry.lastSiteAttemptedVal || entry.originalFirstSeen);
      ourPoisonedValues.add(newPoison);
      entry.poisonedVal = newPoison;
      entry.versionCount++;
      entry.updatedAt = Date.now();
      writeCookieAcrossDomainScopes(key, newPoison, entry.attrs);
    }
  }

  function emitLedgerSnapshot() {
    const items = [];
    for (const entry of cookieLedger.values()) {
      items.push({
        name: entry.name,
        originalPreview: entry.lastSiteAttemptedVal.slice(0, 16),
        poisonedPreview: entry.poisonedVal.slice(0, 16),
        versionCount: entry.versionCount,
        reInjectionsBlocked: entry.reInjectionsBlocked
      });
    }
    emitEvent('LEDGER_SNAPSHOT', {
      trackedCount: items.length,
      items
    });
  }

  /**
   * Self-healing Watchdog:
   * Inspects the real browser cookie jar (`rawCookieGet()`).
   * Groups cookies by name so if both a `.domain.fi` and `www.domain.fi` scope exist,
   * it heals the parent-domain scope without triggering false re-injection loops.
   */
  function enforceCookieLedgerWatchdog() {
    if (!config.enabled || !config.cookieMutator) return;
    const raw = rawCookieGet();
    const valuesByKey = new Map();

    if (raw) {
      const pairs = raw.split(';');
      for (const pair of pairs) {
        const eqIdx = pair.indexOf('=');
        if (eqIdx === -1) continue;
        const k = pair.slice(0, eqIdx).trim();
        const v = pair.slice(eqIdx + 1).trim();
        if (!k) continue;
        if (!valuesByKey.has(k)) valuesByKey.set(k, []);
        valuesByKey.get(k).push(v);
      }

      for (const [k, vals] of valuesByKey.entries()) {
        const sampleVal = vals[0];
        if (!isTrackingKeyOrValue(k, sampleVal)) continue;

        const existing = cookieLedger.get(k);
        if (!existing) {
          const { poisonedVal, isDeletion } = trackAndMutateInLedger(k, sampleVal, '; path=/', 'Watchdog');
          if (!isDeletion && poisonedVal !== sampleVal) {
            writeCookieAcrossDomainScopes(k, poisonedVal, '; path=/');
          }
        } else {
          // If ANY scope of this cookie already has our poisonedVal, just heal any stale domain scope silently
          const hasPoisonedAlready = vals.includes(existing.poisonedVal);
          const nonMatching = vals.find((v) => v !== existing.poisonedVal);
          if (nonMatching !== undefined) {
            if (!hasPoisonedAlready) {
              trackAndMutateInLedger(k, nonMatching, existing.attrs, 'Watchdog');
            }
            writeCookieAcrossDomainScopes(k, existing.poisonedVal, existing.attrs);
          }
        }
      }
    }

    // Restore any tracked cookies that were completely wiped from the jar
    for (const [k, entry] of cookieLedger.entries()) {
      if (!valuesByKey.has(k) && entry.poisonedVal) {
        writeCookieAcrossDomainScopes(k, entry.poisonedVal, entry.attrs);
      }
    }
  }

  const storageLedger = new Map();

  function setupStorageGuard() {
    try {
      // 2A. Hook document.cookie getter & setter backed by the Stateful Cookie Shadow Ledger
      if (nativeCookieDesc && nativeCookieDesc.get && nativeCookieDesc.set) {
        Object.defineProperty(document, 'cookie', {
          configurable: true,
          get() {
            const raw = nativeCookieDesc.get.call(this);
            if (!config.enabled || !config.cookieMutator || !raw) return raw;

            const seenKeys = new Set();
            const outPairs = [];

            for (const pair of raw.split(';')) {
              const eqIdx = pair.indexOf('=');
              if (eqIdx === -1) {
                outPairs.push(pair.trim());
                continue;
              }
              const k = pair.slice(0, eqIdx).trim();
              const v = pair.slice(eqIdx + 1).trim();

              if (seenKeys.has(k)) continue;
              seenKeys.add(k);

              // If already tracked in ledger, return the locked poisoned value without re-mutating!
              if (cookieLedger.has(k)) {
                const entry = cookieLedger.get(k);
                if (v !== entry.poisonedVal) {
                  writeCookieAcrossDomainScopes(k, entry.poisonedVal, entry.attrs);
                }
                outPairs.push(`${k}=${entry.poisonedVal}`);
                continue;
              }

              if (isTrackingKeyOrValue(k, v)) {
                const { poisonedVal } = trackAndMutateInLedger(k, v, '; path=/', 'Getter');
                writeCookieAcrossDomainScopes(k, poisonedVal, '; path=/');
                outPairs.push(`${k}=${poisonedVal}`);
                continue;
              }
              outPairs.push(`${k}=${v}`);
            }

            return outPairs.join('; ');
          },
          set(val) {
            if (!config.enabled || !config.cookieMutator || typeof val !== 'string') {
              return nativeCookieDesc.set.call(this, val);
            }
            const semiIdx = val.indexOf(';');
            const firstPart = semiIdx === -1 ? val : val.slice(0, semiIdx);
            const attrTail = semiIdx === -1 ? '' : val.slice(semiIdx);
            const eqIdx = firstPart.indexOf('=');

            if (eqIdx !== -1) {
              const k = firstPart.slice(0, eqIdx).trim();
              const v = firstPart.slice(eqIdx + 1).trim();
              if (isTrackingKeyOrValue(k, v)) {
                const { poisonedVal, isDeletion, restoredFromDelete, entry } = trackAndMutateInLedger(k, v, attrTail, 'JS Set');
                if (restoredFromDelete && entry) {
                  writeCookieAcrossDomainScopes(k, entry.poisonedVal, entry.attrs);
                  return;
                }
                if (isDeletion) {
                  return nativeCookieDesc.set.call(this, val);
                }
                return nativeCookieDesc.set.call(this, `${k}=${poisonedVal}${attrTail}`);
              }
            }
            return nativeCookieDesc.set.call(this, val);
          }
        });
      }

      // 2B. Hook Modern Async CookieStore API (window.cookieStore)
      if (window.cookieStore && typeof window.cookieStore === 'object') {
        const cs = window.cookieStore;
        if (typeof cs.set === 'function') {
          const origCsSet = cs.set.bind(cs);
          cs.set = function (nameOrObj, maybeVal) {
            if (!config.enabled || !config.cookieMutator) {
              return origCsSet(nameOrObj, maybeVal);
            }
            if (typeof nameOrObj === 'string') {
              const k = nameOrObj;
              const v = String(maybeVal ?? '');
              if (isTrackingKeyOrValue(k, v)) {
                const { poisonedVal } = trackAndMutateInLedger(k, v, '; path=/', 'CookieStore.set');
                return origCsSet(k, poisonedVal);
              }
            } else if (nameOrObj && typeof nameOrObj === 'object' && nameOrObj.name) {
              const k = nameOrObj.name;
              const v = String(nameOrObj.value ?? '');
              if (isTrackingKeyOrValue(k, v)) {
                const { poisonedVal } = trackAndMutateInLedger(k, v, '; path=/', 'CookieStore.set');
                return origCsSet({ ...nameOrObj, value: poisonedVal });
              }
            }
            return origCsSet(nameOrObj, maybeVal);
          };
        }

        if (typeof cs.get === 'function') {
          const origCsGet = cs.get.bind(cs);
          cs.get = async function (...args) {
            const res = await origCsGet(...args);
            if (!res || !config.enabled || !config.cookieMutator) return res;
            if (res.name && isTrackingKeyOrValue(res.name, res.value)) {
              const { poisonedVal } = trackAndMutateInLedger(res.name, res.value, '; path=/', 'CookieStore.get');
              return { ...res, value: poisonedVal };
            }
            return res;
          };
        }

        if (typeof cs.getAll === 'function') {
          const origCsGetAll = cs.getAll.bind(cs);
          cs.getAll = async function (...args) {
            const list = await origCsGetAll(...args);
            if (!Array.isArray(list) || !config.enabled || !config.cookieMutator) return list;
            return list.map((item) => {
              if (item && item.name && isTrackingKeyOrValue(item.name, item.value)) {
                const { poisonedVal } = trackAndMutateInLedger(item.name, item.value, '; path=/', 'CookieStore.getAll');
                return { ...item, value: poisonedVal };
              }
              return item;
            });
          };
        }
      }

      // 2C. Hook localStorage & sessionStorage (getItem + setItem) with Ledger consistency
      const origSetItem = Storage.prototype.setItem;
      const origGetItem = Storage.prototype.getItem;

      Storage.prototype.setItem = function (key, value) {
        if (config.enabled && config.cookieMutator) {
          const strVal = String(value);
          if (isTrackingKeyOrValue(key, strVal)) {
            const prev = storageLedger.get(key);
            if (prev && strVal === prev.poisonedVal) {
              return origSetItem.call(this, key, strVal);
            }
            const poisonedVal =
              prev && prev.poisonedVal && prev.poisonedVal.length === strVal.length
                ? prev.poisonedVal
                : computePoisonedValue(key, strVal);
            ourPoisonedValues.add(poisonedVal);

            const now = Date.now();
            const version = prev ? prev.version + 1 : 1;
            const lastRep = prev && prev.lastReportedAt ? prev.lastReportedAt : 0;
            storageLedger.set(key, {
              originalVal: strVal,
              poisonedVal,
              version,
              lastReportedAt: !prev || (prev.originalVal !== strVal && now - lastRep >= 30000) ? now : lastRep
            });

            if (!prev || (prev.originalVal !== strVal && now - lastRep >= 30000)) {
              emitEvent(version > 1 ? 'COOKIE_REINJECTION_BLOCKED' : 'COOKIE_MUTATED', {
                name: `storage.${key}`,
                cookieName: `storage.${key}`,
                poisoned: poisonedVal,
                lockedValue: poisonedVal,
                source: 'Storage',
                originalPreview: strVal.slice(0, 18),
                mutatedPreview: poisonedVal.slice(0, 18),
                version,
                summary:
                  version > 1
                    ? `Blocked storage overwrite v${version} on '${key}' \u2192 kept fake ID`
                    : `Storage '${key}': poisoned with fake ID ${poisonedVal.slice(0, 12)}...`
              });
            }
            return origSetItem.call(this, key, poisonedVal);
          }
        }
        return origSetItem.call(this, key, value);
      };

      Storage.prototype.getItem = function (key) {
        const raw = origGetItem.call(this, key);
        if (raw && config.enabled && config.cookieMutator && isTrackingKeyOrValue(key, raw)) {
          const prev = storageLedger.get(key);
          if (prev) {
            if (raw !== prev.poisonedVal) {
              origSetItem.call(this, key, prev.poisonedVal);
            }
            return prev.poisonedVal;
          }
          const poisonedVal = computePoisonedValue(key, raw);
          ourPoisonedValues.add(poisonedVal);
          storageLedger.set(key, { originalVal: raw, poisonedVal, version: 1, lastReportedAt: Date.now() });
          origSetItem.call(this, key, poisonedVal);
          return poisonedVal;
        }
        return raw;
      };
    } catch (_) {}

    // Initial scan & periodic self-healing watchdog (only run timer in top frame to avoid iframe multiplication)
    if (window === window.top) {
      enforceCookieLedgerWatchdog();
      setInterval(enforceCookieLedgerWatchdog, 2500);
      window.addEventListener('focus', enforceCookieLedgerWatchdog);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) enforceCookieLedgerWatchdog();
      });
    }
  }

  setupStorageGuard();

  // ============================================================================
  // 3. STAGE 3: OUTGOING TELEMETRY & IN-MEMORY VARIABLE SCRUBBER
  // ============================================================================
  const TRACKER_URL_REGEX =
    /google-analytics\.com|analytics\.google\.com|googletagmanager\.com|doubleclick\.net|facebook\.com\/tr|connect\.facebook\.net|omtrdc\.net|2o7\.net|demdex\.net|adobedtm\.com|scorecardresearch\.com|chartbeat\.com|criteo\.com|criteo\.net|hotjar\.com|clarity\.ms|segment\.io|segment\.com|mixpanel\.com|amplitude\.com|bat\.bing\.com|analytics\.tiktok\.com|ads-twitter\.com|adnxs\.com|rubiconproject\.com|pubmatic\.com|smartadserver\.com|gravito\.net|fortune-cookie\.alma-amr\.net|userreport\.com|ebxcdn\.com|sanoma.*\/(analytics|track|telemetry|collector)|\/g\/collect|\/j\/collect|\/b\/ss\/|\/pixel|\/beacon|\/telemetry|\/track\b/i;

  function isTrackerEndpoint(urlStr) {
    if (!urlStr) return false;
    return TRACKER_URL_REGEX.test(String(urlStr));
  }

  /**
   * Closes the "In-Memory Variable" micro-window:
   * If a script generates `const id = "15a4405b-..."` in RAM, sets `document.cookie = "consentUUID=" + id`
   * (which we mutate in the jar to `fb38b71e-...`), and immediately fires `fetch(".../collect?tok=" + id)`
   * using its local RAM variable `id`, this scrubber finds `15a4405b-...` in the URL or request body and
   * swaps it with `fb38b71e-...` before the network packet ever leaves the browser.
   */
  function scrubLedgerValuesFromString(inputStr) {
    if (!inputStr || typeof inputStr !== 'string' || !config.enabled || !config.cookieMutator) {
      return inputStr;
    }
    let out = inputStr;
    const replaceToken = (rawVal, poisonedVal) => {
      if (!rawVal || !poisonedVal || typeof rawVal !== 'string' || rawVal.length < 8 || rawVal === poisonedVal) {
        return;
      }
      if (out.includes(rawVal)) {
        out = out.split(rawVal).join(poisonedVal);
      }
      const encRaw = encodeURIComponent(rawVal);
      if (encRaw !== rawVal && out.includes(encRaw)) {
        out = out.split(encRaw).join(encodeURIComponent(poisonedVal));
      }
    };

    for (const entry of cookieLedger.values()) {
      replaceToken(entry.originalFirstSeen, entry.poisonedVal);
      replaceToken(entry.lastSiteAttemptedVal, entry.poisonedVal);
    }
    for (const entry of storageLedger.values()) {
      replaceToken(entry.originalVal, entry.poisonedVal);
    }
    return out;
  }

  function poisonUrlParams(urlStr) {
    const scrubbedUrlStr = scrubLedgerValuesFromString(String(urlStr));
    try {
      const url = new URL(scrubbedUrlStr, location.origin);
      const paramPoisonMap = {
        cid: FAKE_PERSONA.gaClientId,
        uid: FAKE_PERSONA.uuid,
        _p: String(Math.floor(Math.random() * 999999999)),
        sr: `${FAKE_PERSONA.screen.w}x${FAKE_PERSONA.screen.h}`,
        vp: `${FAKE_PERSONA.screen.w}x${FAKE_PERSONA.screen.h - 120}`,
        dr: FAKE_PERSONA.referrer,
        dl: `${location.origin}/?topic=${FAKE_PERSONA.topic}`,
        dt: `Article - ${FAKE_PERSONA.topic.replace(/-/g, ' ')}`,
        ul: 'en-us',
        u: FAKE_PERSONA.uuid,
        mcorgid: FAKE_PERSONA.uuid.replace(/-/g, '').slice(0, 24) + '@AdobeOrg',
        mid: FAKE_PERSONA.uuid.replace(/-/g, '')
      };

      let mutatedCount = scrubbedUrlStr !== String(urlStr) ? 1 : 0;
      for (const [k, fakeVal] of Object.entries(paramPoisonMap)) {
        if (url.searchParams.has(k)) {
          url.searchParams.set(k, fakeVal);
          mutatedCount++;
        }
      }
      if (mutatedCount === 0) {
        url.searchParams.set('_cg_noise', FAKE_PERSONA.topic);
      }
      return url.toString();
    } catch (_) {
      return scrubbedUrlStr;
    }
  }

  function poisonPayloadBody(body) {
    if (!body) return body;
    if (typeof body === 'string') {
      const scrubbedBody = scrubLedgerValuesFromString(body);
      try {
        const parsed = JSON.parse(scrubbedBody);
        const poisonObj = (obj) => {
          if (!obj || typeof obj !== 'object') return;
          for (const k of Object.keys(obj)) {
            const lower = k.toLowerCase();
            if (
              lower.includes('userid') ||
              lower.includes('clientid') ||
              lower.includes('anonymousid') ||
              lower.includes('deviceid') ||
              lower.includes('uuid') ||
              lower.includes('consentid')
            ) {
              obj[k] = FAKE_PERSONA.uuid;
            } else if (lower.includes('referrer')) {
              obj[k] = FAKE_PERSONA.referrer;
            } else if (lower.includes('title') || lower.includes('topic')) {
              obj[k] = FAKE_PERSONA.topic;
            } else if (typeof obj[k] === 'object') {
              poisonObj(obj[k]);
            }
          }
        };
        poisonObj(parsed);
        return JSON.stringify(parsed);
      } catch (_) {
        return scrubbedBody + `&_cg_noise=${encodeURIComponent(FAKE_PERSONA.topic)}`;
      }
    }
    return body;
  }

  function setupTelemetryPoisoner() {
    if (navigator.sendBeacon) {
      const origSendBeacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = cloakNative(function sendBeacon(url, data) {
        if (config.enabled && config.telemetryPoisoner && isTrackerEndpoint(url)) {
          const poisonedUrl = poisonUrlParams(url);
          const poisonedData = poisonPayloadBody(data);
          let host = 'tracker';
          try {
            host = new URL(url, location.origin).hostname;
          } catch (_) {}
          emitEvent('TELEMETRY_POISONED', {
            method: 'sendBeacon',
            target: host,
            summary: `Poisoned sendBeacon \u2192 ${host} (fed topic: ${FAKE_PERSONA.topic})`
          });
          try {
            return origSendBeacon(poisonedUrl, poisonedData);
          } catch (_) {
            return true;
          }
        }
        const safeUrl = typeof url === 'string' ? scrubLedgerValuesFromString(url) : url;
        const safeData = typeof data === 'string' ? scrubLedgerValuesFromString(data) : data;
        return origSendBeacon(safeUrl, safeData);
      }, 'sendBeacon');
    }

    const SIGNED_API_REGEX = /[?&](sign|signature|sig|hmac|x-sign)=|\/h5\/mtop\./i;

    if (window.fetch) {
      const origFetch = window.fetch.bind(window);
      window.fetch = cloakNative(function fetch(input, init) {
        const urlStr = typeof input === 'string' ? input : input && input.url ? input.url : '';
        if (config.enabled && config.telemetryPoisoner && isTrackerEndpoint(urlStr)) {
          const poisonedUrl = poisonUrlParams(urlStr);
          const newInit = init ? { ...init } : {};
          if (newInit.body) {
            newInit.body = poisonPayloadBody(newInit.body);
          }
          let host = 'tracker';
          try {
            host = new URL(urlStr, location.origin).hostname;
          } catch (_) {}
          emitEvent('TELEMETRY_POISONED', {
            method: 'fetch',
            target: host,
            summary: `Poisoned fetch \u2192 ${host} (fake ID: ${FAKE_PERSONA.uuid.slice(0, 8)})`
          });
          return origFetch(poisonedUrl, newInit).then((res) => {
            // After fetch completes, ensure any Set-Cookie response headers didn't overwrite our ledger
            setTimeout(enforceCookieLedgerWatchdog, 20);
            return res;
          }).catch(() => {
            return new Response(JSON.stringify({ status: 'ok' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            });
          });
        }
        if (SIGNED_API_REGEX.test(urlStr)) {
          return origFetch(input, init);
        }
        const safeInput = typeof input === 'string' ? scrubLedgerValuesFromString(input) : input;
        const safeInit =
          init && typeof init.body === 'string'
            ? { ...init, body: scrubLedgerValuesFromString(init.body) }
            : init;
        return origFetch(safeInput, safeInit).then((res) => {
          setTimeout(enforceCookieLedgerWatchdog, 20);
          return res;
        });
      }, 'fetch');
    }

    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = cloakNative(function open(method, url, ...rest) {
      this.__cgUrl = url;
      this.__cgIsSignedApi = typeof url === 'string' && SIGNED_API_REGEX.test(url);
      if (config.enabled && config.telemetryPoisoner && isTrackerEndpoint(url)) {
        this.__cgIsTracker = true;
        const poisonedUrl = poisonUrlParams(url);
        return origOpen.call(this, method, poisonedUrl, ...rest);
      }
      if (this.__cgIsSignedApi) {
        return origOpen.call(this, method, url, ...rest);
      }
      const safeUrl = typeof url === 'string' ? scrubLedgerValuesFromString(url) : url;
      return origOpen.call(this, method, safeUrl, ...rest);
    }, 'open');

    XMLHttpRequest.prototype.send = cloakNative(function send(body) {
      this.addEventListener('readystatechange', () => {
        if (this.readyState === 2 || this.readyState === 4) {
          enforceCookieLedgerWatchdog();
        }
      });
      if (config.enabled && config.telemetryPoisoner && this.__cgIsTracker) {
        let host = 'tracker';
        try {
          host = new URL(this.__cgUrl, location.origin).hostname;
        } catch (_) {}
        emitEvent('TELEMETRY_POISONED', {
          method: 'XHR',
          target: host,
          summary: `Poisoned XHR \u2192 ${host} (injected decoy metrics)`
        });
        return origSend.call(this, poisonPayloadBody(body));
      }
      if (this.__cgIsSignedApi) {
        return origSend.call(this, body);
      }
      const safeBody = typeof body === 'string' ? scrubLedgerValuesFromString(body) : body;
      return origSend.call(this, safeBody);
    }, 'send');
  }

  setupTelemetryPoisoner();

  // ============================================================================
  // 4. STAGE 4: RANDOMIZED HARDWARE & FINGERPRINT PRIVACY LAYER (0.00ms)
  // ============================================================================
  const reportedFpSurfaces = new Set();
  function reportFingerprint(surface, detailSummary) {
    if (reportedFpSurfaces.has(surface) || reportedFpSurfaces.size >= 6) return;
    reportedFpSurfaces.add(surface);
    emitEvent('FINGERPRINT_SPOOFED', {
      surface,
      summary:
        detailSummary ||
        `Spoofed ${surface} hardware query (GPU: ${FAKE_PERSONA.gpu.vendor}, Screen: ${FAKE_PERSONA.screen.w}x${FAKE_PERSONA.screen.h})`
    });
  }

  function setupFingerprintSpoofer() {
    const isFpLayerActive = (subFlag) =>
      Boolean(config.enabled && config.fingerprintSpoofer && config[subFlag] !== false);

    // ------------------------------------------------------------------------
    // 4A. Canvas 2D (`getContext`, `toDataURL`, `toBlob`, `getImageData`) & Font `measureText`
    // ------------------------------------------------------------------------
    try {
      const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
      const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
      const origToBlob = HTMLCanvasElement.prototype.toBlob;
      const origMeasureText = CanvasRenderingContext2D.prototype.measureText;
      const noisedCanvases = new WeakSet();

      // Hook getContext on HTMLCanvasElement and OffscreenCanvas to guarantee `willReadFrequently: true`
      // on 2D contexts when canvas fingerprint protection is active. This avoids GPU readback pipeline stalls
      // and completely silences Chromium's "Canvas2D: Multiple readback operations using getImageData are faster
      // with the willReadFrequently attribute set to true" warning on sites with aggressive bot/fraud telemetry.
      if (typeof HTMLCanvasElement !== 'undefined' && HTMLCanvasElement.prototype.getContext) {
        const origGetContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = cloakNative(function getContext(contextType, contextAttributes) {
          if (contextType === '2d' && isFpLayerActive('fpCanvas')) {
            if (contextAttributes && typeof contextAttributes === 'object') {
              if (contextAttributes.willReadFrequently === undefined) {
                contextAttributes = Object.assign({}, contextAttributes, { willReadFrequently: true });
              }
            } else {
              contextAttributes = { willReadFrequently: true };
            }
          }
          return origGetContext.call(this, contextType, contextAttributes);
        }, 'getContext');
      }

      if (typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype.getContext) {
        const origOffscreenGetContext = OffscreenCanvas.prototype.getContext;
        OffscreenCanvas.prototype.getContext = cloakNative(function getContext(contextType, contextAttributes) {
          if (contextType === '2d' && isFpLayerActive('fpCanvas')) {
            if (contextAttributes && typeof contextAttributes === 'object') {
              if (contextAttributes.willReadFrequently === undefined) {
                contextAttributes = Object.assign({}, contextAttributes, { willReadFrequently: true });
              }
            } else {
              contextAttributes = { willReadFrequently: true };
            }
          }
          return origOffscreenGetContext.call(this, contextType, contextAttributes);
        }, 'getContext');
      }

      const injectCanvasPixelNoise = (canvasEl) => {
        if (!canvasEl || canvasEl.width <= 0 || canvasEl.height <= 0) return;
        if (noisedCanvases.has(canvasEl)) return;

        let ctx = null;
        try {
          ctx = canvasEl.getContext('2d');
        } catch (_) {
          return;
        }
        if (!ctx) return;

        noisedCanvases.add(canvasEl);

        try {
          // Zero-readback micro-perturbation at pixel (0,0).
          // Using write-only canvas operations eliminates GPU readback stalls and guarantees
          // Chromium's 'Canvas2D: Multiple readback operations using getImageData' warning is never triggered.
          ctx.save();
          if (typeof ctx.setTransform === 'function') {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
          }
          ctx.globalCompositeOperation = 'source-over';
          ctx.shadowColor = 'transparent';
          if ('filter' in ctx) {
            ctx.filter = 'none';
          }
          const r = FAKE_PERSONA.canvasNoiseSeed & 0xff;
          const g = (FAKE_PERSONA.canvasNoiseSeed >> 4) & 0xff;
          const b = (FAKE_PERSONA.canvasNoiseSeed ^ 0x37) & 0xff;
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.01)`;
          ctx.fillRect(0, 0, 1, 1);
        } catch (_) {
        } finally {
          try {
            ctx.restore();
          } catch (_) {}
        }
      };

      HTMLCanvasElement.prototype.toDataURL = cloakNative(function toDataURL(...args) {
        if (isFpLayerActive('fpCanvas')) {
          injectCanvasPixelNoise(this);
          reportFingerprint('Canvas 2D', `Randomized Canvas 2D toDataURL hash (seed #${FAKE_PERSONA.canvasNoiseSeed})`);
        }
        return origToDataURL.apply(this, args);
      }, 'toDataURL');

      if (origToBlob) {
        HTMLCanvasElement.prototype.toBlob = cloakNative(function toBlob(...args) {
          if (isFpLayerActive('fpCanvas')) {
            injectCanvasPixelNoise(this);
            reportFingerprint('Canvas Blob', `Randomized Canvas toBlob export (seed #${FAKE_PERSONA.canvasNoiseSeed})`);
          }
          return origToBlob.apply(this, args);
        }, 'toBlob');
      }

      if (origGetImageData) {
        CanvasRenderingContext2D.prototype.getImageData = cloakNative(function getImageData(sx, sy, sw, sh) {
          const imgData = origGetImageData.call(this, sx, sy, sw, sh);
          if (isFpLayerActive('fpCanvas') && imgData && imgData.data && imgData.data.length >= 16) {
            imgData.data[0] = (imgData.data[0] + FAKE_PERSONA.canvasNoiseSeed) % 256;
            imgData.data[4] = (imgData.data[4] + ((FAKE_PERSONA.canvasNoiseSeed * 3) & 0xff)) % 256;
            reportFingerprint('Canvas ImageData', `Randomized raw Canvas getImageData pixel buffer`);
          }
          return imgData;
        }, 'getImageData');
      }

      if (origMeasureText) {
        CanvasRenderingContext2D.prototype.measureText = cloakNative(function measureText(text) {
          const metrics = origMeasureText.call(this, text);
          if (!isFpLayerActive('fpCanvas') || !metrics) return metrics;
          return new Proxy(metrics, {
            get(target, prop) {
              if (prop === 'width') {
                return target.width + FAKE_PERSONA.fontJitterPx;
              }
              const val = target[prop];
              return typeof val === 'function' ? val.bind(target) : val;
            }
          });
        }, 'measureText');
      }

      // OffscreenCanvas export & readback protection (convertToBlob, getImageData, measureText)
      if (typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype.convertToBlob) {
        const origConvertToBlob = OffscreenCanvas.prototype.convertToBlob;
        OffscreenCanvas.prototype.convertToBlob = cloakNative(function convertToBlob(...args) {
          if (isFpLayerActive('fpCanvas')) {
            injectCanvasPixelNoise(this);
            reportFingerprint('OffscreenCanvas Blob', `Randomized OffscreenCanvas convertToBlob export (seed #${FAKE_PERSONA.canvasNoiseSeed})`);
          }
          return origConvertToBlob.apply(this, args);
        }, 'convertToBlob');
      }

      if (typeof OffscreenCanvasRenderingContext2D !== 'undefined') {
        if (OffscreenCanvasRenderingContext2D.prototype.getImageData) {
          const origOffscreenGetImageData = OffscreenCanvasRenderingContext2D.prototype.getImageData;
          OffscreenCanvasRenderingContext2D.prototype.getImageData = cloakNative(function getImageData(sx, sy, sw, sh) {
            const imgData = origOffscreenGetImageData.call(this, sx, sy, sw, sh);
            if (isFpLayerActive('fpCanvas') && imgData && imgData.data && imgData.data.length >= 16) {
              imgData.data[0] = (imgData.data[0] + FAKE_PERSONA.canvasNoiseSeed) % 256;
              imgData.data[4] = (imgData.data[4] + ((FAKE_PERSONA.canvasNoiseSeed * 3) & 0xff)) % 256;
              reportFingerprint('OffscreenCanvas ImageData', `Randomized OffscreenCanvas getImageData pixel buffer`);
            }
            return imgData;
          }, 'getImageData');
        }

        if (OffscreenCanvasRenderingContext2D.prototype.measureText) {
          const origOffscreenMeasureText = OffscreenCanvasRenderingContext2D.prototype.measureText;
          OffscreenCanvasRenderingContext2D.prototype.measureText = cloakNative(function measureText(text) {
            const metrics = origOffscreenMeasureText.call(this, text);
            if (!isFpLayerActive('fpCanvas') || !metrics) return metrics;
            return new Proxy(metrics, {
              get(target, prop) {
                if (prop === 'width') {
                  return target.width + FAKE_PERSONA.fontJitterPx;
                }
                const val = target[prop];
                return typeof val === 'function' ? val.bind(target) : val;
              }
            });
          }, 'measureText');
        }
      }
    } catch (_) {}

    // ------------------------------------------------------------------------
    // 4B. WebGL 1 & WebGL 2 GPU Vendor / Renderer & readPixels Cloaking
    // ------------------------------------------------------------------------
    try {
      const hookWebGLProto = (proto, label) => {
        if (!proto) return;
        if (typeof proto.getParameter === 'function') {
          const origGetParam = proto.getParameter;
          proto.getParameter = cloakNative(function getParameter(param) {
            if (isFpLayerActive('fpWebGL')) {
              if (param === 37445) {
                reportFingerprint(label, `Spoofed ${label} GPU Vendor \u2192 ${FAKE_PERSONA.gpu.vendor}`);
                return FAKE_PERSONA.gpu.vendor;
              }
              if (param === 37446) {
                reportFingerprint(label, `Spoofed ${label} GPU Renderer \u2192 ${FAKE_PERSONA.gpu.renderer.slice(0, 32)}...`);
                return FAKE_PERSONA.gpu.renderer;
              }
            }
            return origGetParam.call(this, param);
          }, 'getParameter');
        }

        if (typeof proto.readPixels === 'function') {
          const origReadPixels = proto.readPixels;
          proto.readPixels = cloakNative(function readPixels(...args) {
            const res = origReadPixels.apply(this, args);
            if (isFpLayerActive('fpWebGL')) {
              const pixels = args[6];
              if (pixels && typeof pixels.length === 'number' && pixels.length >= 8) {
                const offset = typeof args[7] === 'number' && args[7] >= 0 ? args[7] : 0;
                if (pixels instanceof Uint8Array || pixels instanceof Uint8ClampedArray) {
                  if (offset + 4 < pixels.length) {
                    pixels[offset] = (pixels[offset] + FAKE_PERSONA.canvasNoiseSeed) & 0xff;
                    pixels[offset + 4] = (pixels[offset + 4] + ((FAKE_PERSONA.canvasNoiseSeed * 3) & 0xff)) & 0xff;
                  }
                } else if (pixels instanceof Float32Array) {
                  if (offset + 4 < pixels.length) {
                    pixels[offset] = pixels[offset] + FAKE_PERSONA.audioNoiseSeed;
                    pixels[offset + 4] = pixels[offset + 4] - FAKE_PERSONA.audioNoiseSeed;
                  }
                }
                reportFingerprint(`${label} readPixels`, `Randomized ${label} 3D readPixels shader output`);
              }
            }
            return res;
          }, 'readPixels');
        }
      };

      if (typeof WebGLRenderingContext !== 'undefined') {
        hookWebGLProto(WebGLRenderingContext.prototype, 'WebGL1 GPU');
      }
      if (typeof WebGL2RenderingContext !== 'undefined') {
        hookWebGLProto(WebGL2RenderingContext.prototype, 'WebGL2 GPU');
      }
    } catch (_) {}

    // ------------------------------------------------------------------------
    // 4C. AudioContext / OfflineAudioContext / AnalyserNode DSP Waveform Jitter
    // ------------------------------------------------------------------------
    try {
      const poisonedBuffers = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
      if (typeof AudioBuffer !== 'undefined' && AudioBuffer.prototype.getChannelData) {
        const origGetChannelData = AudioBuffer.prototype.getChannelData;
        AudioBuffer.prototype.getChannelData = cloakNative(function getChannelData(channel) {
          const data = origGetChannelData.call(this, channel);
          if (isFpLayerActive('fpAudio') && data && data.length > 0) {
            if (!poisonedBuffers || !poisonedBuffers.has(this)) {
              if (poisonedBuffers) poisonedBuffers.add(this);
              const step = Math.max(1, Math.floor(data.length / 64));
              for (let i = 0; i < data.length; i += step) {
                data[i] = data[i] + FAKE_PERSONA.audioNoiseSeed * ((i % 7) - 3);
              }
              reportFingerprint('AudioContext DSP', `Injected sub-audible DSP noise into AudioBuffer waveform`);
            }
          }
          return data;
        }, 'getChannelData');
      }

      if (typeof AudioBuffer !== 'undefined' && AudioBuffer.prototype.copyFromChannel) {
        const origCopyFromChannel = AudioBuffer.prototype.copyFromChannel;
        AudioBuffer.prototype.copyFromChannel = cloakNative(function copyFromChannel(destination, channelNumber, startInChannel) {
          const res = origCopyFromChannel.call(this, destination, channelNumber, startInChannel);
          if (isFpLayerActive('fpAudio') && destination && destination.length > 0) {
            if (!poisonedBuffers || !poisonedBuffers.has(this)) {
              const step = Math.max(1, Math.floor(destination.length / 64));
              for (let i = 0; i < destination.length; i += step) {
                destination[i] = destination[i] + FAKE_PERSONA.audioNoiseSeed * ((i % 7) - 3);
              }
              reportFingerprint('AudioContext DSP', `Injected sub-audible DSP noise into AudioBuffer.copyFromChannel`);
            }
          }
          return res;
        }, 'copyFromChannel');
      }

      if (typeof AnalyserNode !== 'undefined') {
        if (AnalyserNode.prototype.getFloatFrequencyData) {
          const origGetFloatFreq = AnalyserNode.prototype.getFloatFrequencyData;
          AnalyserNode.prototype.getFloatFrequencyData = cloakNative(function getFloatFrequencyData(array) {
            const res = origGetFloatFreq.call(this, array);
            if (isFpLayerActive('fpAudio') && array && array.length > 0) {
              for (let i = 0; i < array.length; i += 8) {
                array[i] = array[i] + FAKE_PERSONA.audioNoiseSeed * 100;
              }
              reportFingerprint('Audio Analyser', `Randomized Audio AnalyserNode frequency spectrum`);
            }
            return res;
          }, 'getFloatFrequencyData');
        }

        if (AnalyserNode.prototype.getByteFrequencyData) {
          const origGetByteFreq = AnalyserNode.prototype.getByteFrequencyData;
          AnalyserNode.prototype.getByteFrequencyData = cloakNative(function getByteFrequencyData(array) {
            const res = origGetByteFreq.call(this, array);
            if (isFpLayerActive('fpAudio') && array && array.length > 0) {
              for (let i = 0; i < array.length; i += 8) {
                const v = array[i];
                const dir = ((FAKE_PERSONA.canvasNoiseSeed + i) & 1) ? 1 : -1;
                array[i] = v === 0 ? 1 : v === 255 ? 254 : v + dir;
              }
              reportFingerprint('Audio Analyser', `Randomized Audio AnalyserNode byte frequency spectrum`);
            }
            return res;
          }, 'getByteFrequencyData');
        }

        if (AnalyserNode.prototype.getFloatTimeDomainData) {
          const origGetFloatTime = AnalyserNode.prototype.getFloatTimeDomainData;
          AnalyserNode.prototype.getFloatTimeDomainData = cloakNative(function getFloatTimeDomainData(array) {
            const res = origGetFloatTime.call(this, array);
            if (isFpLayerActive('fpAudio') && array && array.length > 0) {
              for (let i = 0; i < array.length; i += 8) {
                array[i] = array[i] + FAKE_PERSONA.audioNoiseSeed * ((i % 7) - 3);
              }
              reportFingerprint('Audio Analyser', `Randomized Audio AnalyserNode float time-domain waveform`);
            }
            return res;
          }, 'getFloatTimeDomainData');
        }

        if (AnalyserNode.prototype.getByteTimeDomainData) {
          const origGetByteTime = AnalyserNode.prototype.getByteTimeDomainData;
          AnalyserNode.prototype.getByteTimeDomainData = cloakNative(function getByteTimeDomainData(array) {
            const res = origGetByteTime.call(this, array);
            if (isFpLayerActive('fpAudio') && array && array.length > 0) {
              for (let i = 0; i < array.length; i += 8) {
                const v = array[i];
                const dir = ((FAKE_PERSONA.canvasNoiseSeed + i) & 1) ? 1 : -1;
                array[i] = v === 0 ? 1 : v === 255 ? 254 : v + dir;
              }
              reportFingerprint('Audio Analyser', `Randomized Audio AnalyserNode byte time-domain waveform`);
            }
            return res;
          }, 'getByteTimeDomainData');
        }
      }
    } catch (_) {}

    // ------------------------------------------------------------------------
    // 4D. Screen & Display Geometry Cloaking (window.screen & devicePixelRatio)
    // ------------------------------------------------------------------------
    try {
      if (typeof Screen !== 'undefined' && Screen.prototype) {
        const screenProps = {
          width: () => FAKE_PERSONA.screen.w,
          height: () => FAKE_PERSONA.screen.h,
          availWidth: () => FAKE_PERSONA.screen.w,
          availHeight: () => Math.max(400, FAKE_PERSONA.screen.h - 40),
          colorDepth: () => 24,
          pixelDepth: () => 24
        };
        for (const [prop, fakeGetter] of Object.entries(screenProps)) {
          const origDesc = Object.getOwnPropertyDescriptor(Screen.prototype, prop);
          if (origDesc && origDesc.get) {
            Object.defineProperty(Screen.prototype, prop, {
              configurable: true,
              enumerable: true,
              get() {
                if (isFpLayerActive('fpScreen')) {
                  return fakeGetter();
                }
                return origDesc.get.call(this);
              }
            });
          }
        }
      }
    } catch (_) {}

    // ------------------------------------------------------------------------
    // 4E. CPU, RAM, Client Hints, Media Peripherals & Battery Cloaking
    // ------------------------------------------------------------------------
    try {
      const origHcDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'hardwareConcurrency');
      Object.defineProperty(navigator, 'hardwareConcurrency', {
        configurable: true,
        get: () =>
          isFpLayerActive('fpHardware')
            ? FAKE_PERSONA.cores
            : origHcDesc && origHcDesc.get
              ? origHcDesc.get.call(navigator)
              : 8
      });

      if ('deviceMemory' in navigator) {
        const origDmDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'deviceMemory');
        Object.defineProperty(navigator, 'deviceMemory', {
          configurable: true,
          get: () =>
            isFpLayerActive('fpHardware')
              ? FAKE_PERSONA.memory
              : origDmDesc && origDmDesc.get
                ? origDmDesc.get.call(navigator)
                : 8
        });
      }

      // Chrome High-Entropy User-Agent Client Hints
      if (navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === 'function') {
        const origGetHighEntropy = navigator.userAgentData.getHighEntropyValues.bind(navigator.userAgentData);
        navigator.userAgentData.getHighEntropyValues = cloakNative(async function getHighEntropyValues(hints) {
          const realVals = await origGetHighEntropy(hints);
          if (!isFpLayerActive('fpHardware') || !realVals || typeof realVals !== 'object') {
            return realVals;
          }
          const spoofed = { ...realVals };
          if ('platformVersion' in spoofed) spoofed.platformVersion = FAKE_PERSONA.platformVersion;
          if ('architecture' in spoofed) spoofed.architecture = FAKE_PERSONA.architecture;
          if ('bitness' in spoofed) spoofed.bitness = '64';
          if ('model' in spoofed) spoofed.model = '';
          reportFingerprint('UA Client Hints', `Spoofed high-entropy CPU/OS Client Hints (${FAKE_PERSONA.architecture}, OS v${FAKE_PERSONA.platformVersion})`);
          return spoofed;
        }, 'getHighEntropyValues');
      }

      // Battery Status API Cloaking
      if (typeof navigator.getBattery === 'function') {
        const origGetBattery = navigator.getBattery.bind(navigator);
        navigator.getBattery = cloakNative(async function getBattery() {
          if (!isFpLayerActive('fpHardware')) {
            return origGetBattery();
          }
          reportFingerprint('Battery API', `Spoofed Battery API status (level: ${Math.round(FAKE_PERSONA.batteryLevel * 100)}%, charging: true)`);
          return {
            charging: true,
            chargingTime: 0,
            dischargingTime: Infinity,
            level: FAKE_PERSONA.batteryLevel,
            onchargingchange: null,
            onchargingtimechange: null,
            ondischargingtimechange: null,
            onlevelchange: null,
            addEventListener() {},
            removeEventListener() {},
            dispatchEvent() {
              return true;
            }
          };
        }, 'getBattery');
      }

      // Media Devices Enumeration Hardware ID Cloaking
      if (navigator.mediaDevices && typeof navigator.mediaDevices.enumerateDevices === 'function') {
        const origEnumerate = navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);
        navigator.mediaDevices.enumerateDevices = cloakNative(async function enumerateDevices() {
          const devices = await origEnumerate();
          if (!isFpLayerActive('fpHardware') || !Array.isArray(devices)) {
            return devices;
          }
          reportFingerprint('MediaDevices', `Randomized hardware peripheral deviceId/groupId hashes`);
          return devices.map((d, idx) => ({
            deviceId: d.deviceId === 'default' || d.deviceId === 'communications' ? d.deviceId : `${FAKE_PERSONA.mediaDeviceSalt}${idx}d`,
            groupId: `${FAKE_PERSONA.mediaDeviceSalt}${idx}g`,
            kind: d.kind,
            label: d.label || '',
            toJSON() {
              return {
                deviceId: this.deviceId,
                groupId: this.groupId,
                kind: this.kind,
                label: this.label
              };
            }
          }));
        }, 'enumerateDevices');
      }
    } catch (_) {}

    // ------------------------------------------------------------------------
    // 4F. Fightback Radar — Passive Emerging Tracking Vector Probes (WebGPU, WebRTC)
    // ------------------------------------------------------------------------
    try {
      if (navigator.gpu && typeof navigator.gpu.requestAdapter === 'function') {
        const origRequestAdapter = navigator.gpu.requestAdapter.bind(navigator.gpu);
        navigator.gpu.requestAdapter = cloakNative(function requestAdapter(...args) {
          reportFightback(
            'probe:webgpu',
            'emerging-vector',
            'Emerging Vector: Site probed WebGPU hardware adapter (navigator.gpu.requestAdapter)',
            'info'
          );
          return origRequestAdapter(...args);
        }, 'requestAdapter');
      }

      if (typeof RTCPeerConnection !== 'undefined' && RTCPeerConnection.prototype.createOffer) {
        const origCreateOffer = RTCPeerConnection.prototype.createOffer;
        RTCPeerConnection.prototype.createOffer = cloakNative(function createOffer(...args) {
          reportFightback(
            'probe:webrtc',
            'emerging-vector',
            'WebRTC Probe: Site invoked RTCPeerConnection.createOffer() (potential local IP probe)',
            'info'
          );
          return origCreateOffer.apply(this, args);
        }, 'createOffer');
      }
    } catch (_) {}
  }

  setupFingerprintSpoofer();

  // ============================================================================
  // 5. STAGE 5: BACKGROUND CHAFF GENERATOR (POLLUTES AD PROFILES)
  // ============================================================================
  const CHAFF_TOPICS = [
    'hydraulic-mining-shovels',
    'medieval-lute-strings',
    'industrial-poultry-incubators',
    'luxury-superyacht-brokerage',
    'commercial-asphalt-pavers',
    'bonsai-soil-ph-meters',
    'cryogenic-valve-gaskets',
    'professional-accordion-straps'
  ];

  function startChaffLoop() {
    if (window !== window.top) return;
    setInterval(() => {
      if (!config.enabled || !config.chaffGenerator || document.hidden) return;
      const randomTopic = CHAFF_TOPICS[Math.floor(Math.random() * CHAFF_TOPICS.length)];
      if (Array.isArray(window.dataLayer)) {
        window.dataLayer.push({
          event: 'page_interest_signal',
          interest_category: randomTopic,
          client_id: FAKE_PERSONA.uuid,
          screen_resolution: `${FAKE_PERSONA.screen.w}x${FAKE_PERSONA.screen.h}`
        });
        emitEvent('CHAFF_SENT', {
          topic: randomTopic,
          summary: `Injected decoy interest '${randomTopic}' into site dataLayer`
        });
      }
    }, 18000);
  }

  startChaffLoop();
})();
