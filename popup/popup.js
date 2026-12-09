/**
 * Voidwalker - Popup Dashboard Controller (popup/popup.js)
 */

document.addEventListener('DOMContentLoaded', async () => {
  const toggleMaster = document.getElementById('toggleMaster');
  const modConsent = document.getElementById('modConsent');
  const modCookie = document.getElementById('modCookie');
  const modTelemetry = document.getElementById('modTelemetry');
  const modFingerprint = document.getElementById('modFingerprint');
  const modFpCanvas = document.getElementById('modFpCanvas');
  const modFpWebGL = document.getElementById('modFpWebGL');
  const modFpAudio = document.getElementById('modFpAudio');
  const modFpScreen = document.getElementById('modFpScreen');
  const modFpHardware = document.getElementById('modFpHardware');
  const modChaff = document.getElementById('modChaff');

  const btnToggleFpDrawer = document.getElementById('btnToggleFpDrawer');
  const fpSubDrawer = document.getElementById('fpSubDrawer');
  const btnToggleExclude = document.getElementById('btnToggleExclude');
  const exclusionHeaderToggle = document.getElementById('exclusionHeaderToggle');
  const exclusionCountBadge = document.getElementById('exclusionCountBadge');
  const btnToggleExclusionDrawer = document.getElementById('btnToggleExclusionDrawer');
  const exclusionDrawer = document.getElementById('exclusionDrawer');
  const inputExcludeDomain = document.getElementById('inputExcludeDomain');
  const btnAddExcludeDomain = document.getElementById('btnAddExcludeDomain');
  const exclusionListItems = document.getElementById('exclusionListItems');
  const btnPresetGoogle = document.getElementById('btnPresetGoogle');
  const btnPresetMicrosoft = document.getElementById('btnPresetMicrosoft');
  const btnPresetMedia = document.getElementById('btnPresetMedia');
  const btnPresetWork = document.getElementById('btnPresetWork');

  const PRESET_PACKS = {
    google: ['google.com', 'google.fi', 'googleusercontent.com', 'gstatic.com', 'googleapis.com', 'youtube.com'],
    microsoft: ['microsoft.com', 'office.com', 'live.com', 'microsoftonline.com', 'sharepoint.com', 'office365.com'],
    media: ['youtube.com', 'twitch.tv', 'netflix.com', 'spotify.com'],
    work: ['teams.microsoft.com', 'zoom.us', 'slack.com', 'meet.google.com', 'webex.com']
  };

  const updateDot = document.getElementById('updateDot');
  const updateBanner = document.getElementById('updateBanner');
  const newVersionTag = document.getElementById('newVersionTag');
  const btnGetUpdate = document.getElementById('btnGetUpdate');
  const currentVersionBadge = document.getElementById('currentVersionBadge');

  try {
    const manifest = chrome.runtime.getManifest();
    if (currentVersionBadge && manifest && manifest.version) {
      currentVersionBadge.textContent = 'v' + manifest.version;
      currentVersionBadge.style.cursor = 'pointer';
      currentVersionBadge.title = 'Click to check GitHub for updates now';
      currentVersionBadge.addEventListener('click', () => {
        const origText = currentVersionBadge.textContent;
        currentVersionBadge.textContent = 'Checking...';
        chrome.runtime.sendMessage({ action: 'CHECK_UPDATE_NOW' }, (res) => {
          setTimeout(() => {
            currentVersionBadge.textContent = origText;
            if (res && res.updateInfo) {
              refreshState();
            }
          }, 400);
        });
      });
    }
  } catch (_) {}

  function openReleaseUrl() {
    const targetUrl = (btnGetUpdate && btnGetUpdate.getAttribute('href')) || 'https://github.com/honkamies/voidwalker/releases/latest';
    chrome.tabs.create({ url: targetUrl });
  }

  if (btnGetUpdate) {
    btnGetUpdate.addEventListener('click', (e) => {
      e.preventDefault();
      openReleaseUrl();
    });
  }

  if (updateDot) {
    updateDot.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openReleaseUrl();
    });
  }

  const activeDomainEl = document.getElementById('activeDomain');
  const detectedCmpText = document.getElementById('detectedCmpText');
  const statWalls = document.getElementById('statWalls');
  const statCookies = document.getElementById('statCookies');
  const statTelemetry = document.getElementById('statTelemetry');
  const statFingerprints = document.getElementById('statFingerprints');
  const reinjectCountBadge = document.getElementById('reinjectCountBadge');
  const cookieLedgerList = document.getElementById('cookieLedgerList');
  const ledgerHeaderToggle = document.getElementById('ledgerHeaderToggle');
  const btnToggleLedger = document.getElementById('btnToggleLedger');
  const btnToggleLog = document.getElementById('btnToggleLog');
  const logFeed = document.getElementById('logFeed');

  const btnRotatePoison = document.getElementById('btnRotatePoison');
  const btnClearLog = document.getElementById('btnClearLog');
  const fightbackSection = document.getElementById('fightbackSection');
  const fightbackCountBadge = document.getElementById('fightbackCountBadge');
  const fightbackFeed = document.getElementById('fightbackFeed');
  const btnCopyDiagnostic = document.getElementById('btnCopyDiagnostic');

  let activeTab = null;
  let activeHost = '';
  let lastRenderedState = null;
  let lastFightbackKey = '';
  let disabledDomains = [];
  let isLedgerExpanded = false;
  let isLogExpanded = false;
  let isFpDrawerOpen = false;
  let isExclusionDrawerOpen = false;
  const openCookieDetails = new Set(); // Tracks which cookie rows the user clicked to inspect
  let lastLedgerKey = '';
  let lastLogKey = '';

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    let candidate = tabs && tabs[0] ? tabs[0] : null;
    // On mobile browsers (Firefox Android, Kiwi, Lemur, Orion iOS), the popup opens as a full tab,
    // so tabs[0] is the extension popup itself. Find the active/most recent web tab instead:
    if (!candidate || !candidate.url || /^(chrome-extension|moz-extension|safari-web-extension):/i.test(candidate.url)) {
      const allTabs = await chrome.tabs.query({});
      const webTabs = (allTabs || []).filter((t) => t.url && /^https?:/i.test(t.url));
      if (webTabs.length > 0) {
        candidate = webTabs.sort((a, b) => (b.lastAccessed || b.index || 0) - (a.lastAccessed || a.index || 0))[0];
      }
    }
    activeTab = candidate;
  } catch (_) {}

  if (activeTab && activeTab.url) {
    try {
      const u = new URL(activeTab.url);
      activeHost = (u.hostname || '').toLowerCase().replace(/^www\./, '');
      activeDomainEl.textContent = u.hostname || u.protocol;
    } catch (_) {
      activeDomainEl.textContent = 'Local / System Tab';
    }
  }

  if (btnToggleFpDrawer && fpSubDrawer) {
    btnToggleFpDrawer.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      isFpDrawerOpen = !isFpDrawerOpen;
      fpSubDrawer.classList.toggle('open', isFpDrawerOpen);
      btnToggleFpDrawer.textContent = isFpDrawerOpen ? 'Layers \u25B4' : 'Layers \u25BE';
    });
  }

  function normalizeDomainInput(str) {
    if (!str) return '';
    let cleaned = str.trim().toLowerCase();
    cleaned = cleaned.replace(/^[a-zA-Z]+:\/\//, '');
    cleaned = cleaned.split('/')[0];
    cleaned = cleaned.split(':')[0];
    cleaned = cleaned.replace(/^www\./, '');
    return cleaned;
  }

  function isCurrentSiteExcluded() {
    if (!activeHost || !Array.isArray(disabledDomains)) return false;
    return disabledDomains.some((d) => {
      const cleanD = normalizeDomainInput(d);
      return cleanD && (activeHost === cleanD || activeHost.endsWith('.' + cleanD));
    });
  }

  function updateExclusionUI() {
    const isExcluded = isCurrentSiteExcluded();
    if (btnToggleExclude) {
      if (!activeHost) {
        btnToggleExclude.style.display = 'none';
      } else {
        btnToggleExclude.style.display = 'inline-block';
        btnToggleExclude.classList.toggle('excluded', isExcluded);
        btnToggleExclude.textContent = isExcluded ? '\u2713 Excluded' : '+ Exclude Site';
        btnToggleExclude.title = isExcluded
          ? 'Site is excluded from Voidwalker. Click to re-enable protection.'
          : `Click to exclude ${activeHost} so history, preferences & logins work untouched.`;
      }
    }
    if (activeDomainEl) {
      activeDomainEl.classList.toggle('paused', isExcluded);
    }
    if (exclusionCountBadge) {
      const count = (disabledDomains || []).length;
      exclusionCountBadge.textContent = `${count} excluded`;
    }
    if (exclusionListItems) {
      if (!disabledDomains || disabledDomains.length === 0) {
        exclusionListItems.innerHTML = '<div class="log-empty">No domains excluded yet.</div>';
      } else {
        exclusionListItems.innerHTML = '';
        disabledDomains.forEach((domain) => {
          const chip = document.createElement('div');
          chip.className = 'exclusion-chip';

          const nameSpan = document.createElement('span');
          nameSpan.textContent = domain;
          chip.appendChild(nameSpan);

          const removeBtn = document.createElement('button');
          removeBtn.className = 'exclusion-remove-btn';
          removeBtn.textContent = '\u2715';
          removeBtn.title = `Remove ${domain} from exclusion list`;
          removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            removeExcludedDomain(domain);
          });
          chip.appendChild(removeBtn);

          exclusionListItems.appendChild(chip);
        });
      }
    }

    function updatePresetBtn(btn, packKey, label, desc) {
      if (!btn) return;
      const pack = PRESET_PACKS[packKey];
      if (!pack) return;
      const isActive = pack.every((d) => disabledDomains.includes(d));
      btn.classList.toggle('active', isActive);
      btn.textContent = isActive ? `\u2713 ${label}` : `+ ${label}`;
      btn.title = isActive ? `Click to remove ${desc} from whitelist` : `Add ${desc} to whitelist`;
    }

    updatePresetBtn(btnPresetGoogle, 'google', 'Google', 'Google Suite (Photos, Drive, Gmail, Docs, Accounts)');
    updatePresetBtn(btnPresetMicrosoft, 'microsoft', 'Microsoft', 'Microsoft 365, Teams, Outlook, Azure, SharePoint');
    updatePresetBtn(btnPresetMedia, 'media', 'Media', 'YouTube, Twitch, Netflix, Spotify');
    updatePresetBtn(btnPresetWork, 'work', 'Work', 'Teams, Zoom, Slack, Meet, Webex');
  }

  function addExcludedDomain(domainStr) {
    const clean = normalizeDomainInput(domainStr);
    if (!clean) return;
    if (!disabledDomains.includes(clean)) {
      disabledDomains.push(clean);
      updateExclusionUI();
      saveConfig(() => {
        refreshState();
      });
    }
  }

  function removeExcludedDomain(domainStr) {
    const clean = normalizeDomainInput(domainStr);
    disabledDomains = disabledDomains.filter((d) => normalizeDomainInput(d) !== clean);
    updateExclusionUI();
    saveConfig(() => {
      refreshState();
    });
  }

  function toggleExclusionDrawer(e) {
    if (e) e.stopPropagation();
    isExclusionDrawerOpen = !isExclusionDrawerOpen;
    if (exclusionDrawer) {
      exclusionDrawer.style.display = isExclusionDrawerOpen ? 'flex' : 'none';
    }
    if (btnToggleExclusionDrawer) {
      btnToggleExclusionDrawer.textContent = isExclusionDrawerOpen ? 'Close \u25B4' : 'Manage \u25BE';
    }
  }

  function toggleLedgerExpand(e) {
    if (e) e.stopPropagation();
    isLedgerExpanded = !isLedgerExpanded;
    cookieLedgerList.classList.toggle('expanded', isLedgerExpanded);
    lastLedgerKey = '';
    refreshState();
  }

  if (ledgerHeaderToggle) {
    ledgerHeaderToggle.addEventListener('click', toggleLedgerExpand);
  }

  if (btnToggleLog) {
    btnToggleLog.addEventListener('click', () => {
      isLogExpanded = !isLogExpanded;
      logFeed.classList.toggle('expanded', isLogExpanded);
      btnToggleLog.textContent = isLogExpanded ? 'Collapse \u25B4' : 'Expand \u25BE';
      lastLogKey = '';
      refreshState();
    });
  }

  function renderUI(state) {
    if (!state) return;
    const { config, tabStats, updateInfo } = state;

    if (updateInfo) {
      const hasUpdate = Boolean(updateInfo.hasUpdate);
      if (updateDot) updateDot.style.display = hasUpdate ? 'flex' : 'none';
      if (updateBanner) updateBanner.style.display = hasUpdate ? 'flex' : 'none';
      if (newVersionTag && updateInfo.latestVersion) {
        newVersionTag.textContent = updateInfo.latestVersion;
      }
      if (btnGetUpdate && updateInfo.releaseUrl) {
        btnGetUpdate.href = updateInfo.releaseUrl;
      }
    }

    if (config) {
      toggleMaster.checked = Boolean(config.enabled);
      modConsent.checked = Boolean(config.consentSpoofer);
      modCookie.checked = Boolean(config.cookieMutator);
      modTelemetry.checked = Boolean(config.telemetryPoisoner);
      modFingerprint.checked = Boolean(config.fingerprintSpoofer);
      if (modFpCanvas) modFpCanvas.checked = config.fpCanvas !== false;
      if (modFpWebGL) modFpWebGL.checked = config.fpWebGL !== false;
      if (modFpAudio) modFpAudio.checked = config.fpAudio !== false;
      if (modFpScreen) modFpScreen.checked = config.fpScreen !== false;
      if (modFpHardware) modFpHardware.checked = config.fpHardware !== false;
      modChaff.checked = Boolean(config.chaffGenerator);
      disabledDomains = Array.isArray(config.disabledDomains) ? [...config.disabledDomains] : [];
      updateExclusionUI();
    }

    if (tabStats) {
      if (!config || !config.enabled) {
        detectedCmpText.textContent = 'Protection Disabled';
        detectedCmpText.style.color = '#94a3b8';
        detectedCmpText.title = 'Voidwalker master toggle is disabled';
      } else if (isCurrentSiteExcluded()) {
        detectedCmpText.textContent = 'Site Excluded (All Protection Bypassed)';
        detectedCmpText.style.color = '#38bdf8';
        detectedCmpText.title = 'Voidwalker is completely disabled on this domain (Native behavior preserved)';
      } else if (tabStats.wallsDefeated > 0 || (tabStats.detectedCmp && tabStats.detectedCmp !== 'Scanning...' && tabStats.detectedCmp !== 'Active & Monitoring')) {
        detectedCmpText.textContent = 'Consent Wall Bypassed (Active)';
        detectedCmpText.style.color = '#10b981';
        detectedCmpText.title = tabStats.detectedCmp ? `Framework intercepted: ${tabStats.detectedCmp}` : 'Consent wall bypassed';
      } else {
        detectedCmpText.textContent = 'Active & Guarding';
        detectedCmpText.style.color = '#10b981';
        detectedCmpText.title = 'Sniffer active & monitoring page';
      }
      statWalls.textContent = tabStats.wallsDefeated || 0;
      const totalCookieActions = (tabStats.cookiesMutated || 0) + (tabStats.reInjectionsBlocked || 0);
      statCookies.textContent = totalCookieActions;
      statTelemetry.textContent = tabStats.telemetryPoisoned || 0;
      statFingerprints.textContent = (tabStats.fingerprintsSpoofed || 0) + (tabStats.chaffSent || 0);

      if (reinjectCountBadge) {
        reinjectCountBadge.textContent = `${tabStats.reInjectionsBlocked || 0} blocked`;
      }

      if (cookieLedgerList) {
        const trackedMap = tabStats.trackedCookies || {};
        const trackedEntries = Object.values(trackedMap);
        const totalTracked = trackedEntries.length;

        if (btnToggleLedger) {
          btnToggleLedger.textContent = isLedgerExpanded
            ? 'Collapse \u25B4'
            : totalTracked > 2
              ? `All (${totalTracked}) \u25BE`
              : 'Expand \u25BE';
        }

        if (totalTracked > 0) {
          const visibleItems = isLedgerExpanded ? trackedEntries : trackedEntries.slice(0, 2);
          const currentLedgerKey = `${isLedgerExpanded ? 'exp' : 'col'}:${totalTracked}:${Array.from(openCookieDetails).sort().join(',')}:${visibleItems
            .map((i) => `${i.name}|${i.poisonedValue}|${i.reInjectionsBlocked || 0}`)
            .join(';')}`;

          if (currentLedgerKey !== lastLedgerKey) {
            lastLedgerKey = currentLedgerKey;
            cookieLedgerList.innerHTML = '';

            for (const item of visibleItems) {
              const wrap = document.createElement('div');
              const isOpen = openCookieDetails.has(item.name);
              wrap.className = `ledger-item-wrap${isOpen ? ' open' : ''}`;

              const row = document.createElement('div');
              row.className = 'ledger-row';
              row.setAttribute('role', 'button');
              row.setAttribute('tabindex', '0');
              row.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
              row.title = `Click to ${isOpen ? 'collapse' : 'inspect'} shadow ledger details for ${item.name}`;

              const nameSpan = document.createElement('span');
              nameSpan.className = 'ledger-name';
              nameSpan.title = item.name;

              const chevron = document.createElement('span');
              chevron.className = 'ledger-chevron';
              chevron.textContent = '\u25B8';

              const nameText = document.createElement('span');
              nameText.className = 'ledger-name-text';
              nameText.textContent = item.name;

              nameSpan.appendChild(chevron);
              nameSpan.appendChild(nameText);

              const valSpan = document.createElement('span');
              valSpan.className = 'ledger-val';
              const rawVal = String(item.poisonedValue || '');
              valSpan.textContent = rawVal.length > 16 ? rawVal.slice(0, 16) + '\u2026' : rawVal;
              valSpan.title = rawVal;

              const statusSpan = document.createElement('span');
              statusSpan.className = 'ledger-status';
              const blockedCount = item.reInjectionsBlocked || 0;
              statusSpan.textContent = blockedCount > 0 ? `Locked (${blockedCount}x)` : 'Locked';

              row.appendChild(nameSpan);
              row.appendChild(valSpan);
              row.appendChild(statusSpan);

              const details = document.createElement('div');
              details.className = 'ledger-details';

              const line1 = document.createElement('div');
              line1.className = 'detail-line';
              const lbl1 = document.createElement('span');
              lbl1.className = 'detail-label';
              lbl1.textContent = 'Locked Fake ID:';
              const code1 = document.createElement('span');
              code1.className = 'detail-code';
              code1.textContent = item.poisonedValue || '';
              line1.appendChild(lbl1);
              line1.appendChild(code1);

              const line2 = document.createElement('div');
              line2.className = 'detail-line';
              const lbl2 = document.createElement('span');
              lbl2.className = 'detail-label';
              lbl2.textContent = 'Intercept Layer:';
              const span2 = document.createElement('span');
              span2.textContent = `${item.source || 'JS'} Shadow Ledger`;
              line2.appendChild(lbl2);
              line2.appendChild(span2);

              const line3 = document.createElement('div');
              line3.className = 'detail-line';
              const lbl3 = document.createElement('span');
              lbl3.className = 'detail-label';
              lbl3.textContent = 'Protection:';
              const span3 = document.createElement('span');
              span3.textContent =
                blockedCount > 0
                  ? `Blocked ${blockedCount} overwrite/version-bump attempt(s)`
                  : 'Pinned & monitoring for overwrite attempts';
              line3.appendChild(lbl3);
              line3.appendChild(span3);

              details.appendChild(line1);
              details.appendChild(line2);
              details.appendChild(line3);

              const toggleOpen = () => {
                if (openCookieDetails.has(item.name)) {
                  openCookieDetails.delete(item.name);
                  wrap.classList.remove('open');
                  row.setAttribute('aria-expanded', 'false');
                } else {
                  openCookieDetails.add(item.name);
                  wrap.classList.add('open');
                  row.setAttribute('aria-expanded', 'true');
                }
                lastLedgerKey = `${isLedgerExpanded ? 'exp' : 'col'}:${totalTracked}:${Array.from(openCookieDetails).sort().join(',')}:${visibleItems
                  .map((i) => `${i.name}|${i.poisonedValue}|${i.reInjectionsBlocked || 0}`)
                  .join(';')}`;
              };

              row.addEventListener('click', toggleOpen);
              row.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleOpen();
                }
              });

              wrap.appendChild(row);
              wrap.appendChild(details);
              cookieLedgerList.appendChild(wrap);
            }

            if (!isLedgerExpanded && totalTracked > 2) {
              const moreBtn = document.createElement('div');
              moreBtn.className = 'more-pill';
              moreBtn.textContent = `+ ${totalTracked - 2} more locked cookie(s) \u2014 click to show all`;
              moreBtn.addEventListener('click', toggleLedgerExpand);
              cookieLedgerList.appendChild(moreBtn);
            }
          }
        } else {
          if (lastLedgerKey !== '__empty__') {
            lastLedgerKey = '__empty__';
            cookieLedgerList.innerHTML =
              '<div class="log-empty">No manipulated cookies tracked on this tab yet.</div>';
          }
        }
      }

      if (fightbackFeed && fightbackCountBadge) {
        const signals = Array.isArray(tabStats.fightbackSignals) ? tabStats.fightbackSignals : [];
        const fbCount = signals.length;
        fightbackCountBadge.textContent = fbCount === 1 ? '1 alert' : `${fbCount} alerts`;
        fightbackCountBadge.classList.toggle('has-alerts', fbCount > 0);
        if (fightbackSection) {
          fightbackSection.classList.toggle('alert-active', fbCount > 0);
        }
        const currentFbKey = fbCount > 0 ? signals.map((s) => `${s.time}|${s.vector}|${s.summary}`).join(';') : '__empty__';
        if (currentFbKey !== lastFightbackKey) {
          lastFightbackKey = currentFbKey;
          if (fbCount === 0) {
            fightbackFeed.innerHTML = '<div class="log-empty">No anti-spoof probes or site fightback detected.</div>';
          } else {
            fightbackFeed.innerHTML = '';
            for (const sig of signals.slice(0, 8)) {
              const div = document.createElement('div');
              div.className = `fightback-item sev-${sig.severity || 'warn'}`;
              const timeSpan = document.createElement('span');
              timeSpan.className = 'log-time';
              timeSpan.textContent = `[${sig.time}]`;
              const textSpan = document.createElement('span');
              textSpan.textContent = sig.summary;
              div.appendChild(timeSpan);
              div.appendChild(textSpan);
              fightbackFeed.appendChild(div);
            }
          }
        }
      }

      if (logFeed) {
        if (Array.isArray(tabStats.logs) && tabStats.logs.length > 0) {
          const visibleLogs = isLogExpanded ? tabStats.logs : tabStats.logs.slice(0, 3);
          const currentLogKey = `${isLogExpanded ? 'exp' : 'col'}:${tabStats.logs.length}:${visibleLogs
            .map((l) => `${l.time}|${l.summary}`)
            .join(';')}`;

          if (currentLogKey !== lastLogKey) {
            lastLogKey = currentLogKey;
            logFeed.innerHTML = '';
            for (const item of visibleLogs) {
              const div = document.createElement('div');
              div.className = 'log-item';
              const timeSpan = document.createElement('span');
              timeSpan.className = 'log-time';
              timeSpan.textContent = `[${item.time}]`;
              const textSpan = document.createElement('span');
              textSpan.textContent = item.summary;
              div.appendChild(timeSpan);
              div.appendChild(textSpan);
              logFeed.appendChild(div);
            }
          }
        } else {
          if (lastLogKey !== '__empty__') {
            lastLogKey = '__empty__';
            logFeed.innerHTML =
              '<div class="log-empty">No tracking attempts intercepted on this tab yet.</div>';
          }
        }
      }
    }
  }

  let hasRequestedUpdateCheck = false;
  function refreshState() {
    chrome.runtime.sendMessage(
      {
        action: 'GET_TAB_STATE',
        tabId: activeTab ? activeTab.id : null
      },
      (res) => {
        if (res) {
          lastRenderedState = res;
          renderUI(res);
          if (!hasRequestedUpdateCheck && (!res.updateInfo || !res.updateInfo.lastChecked)) {
            hasRequestedUpdateCheck = true;
            chrome.runtime.sendMessage({ action: 'CHECK_UPDATE_NOW' }, (checkRes) => {
              if (checkRes && checkRes.updateInfo) {
                renderUI({ ...res, updateInfo: checkRes.updateInfo });
              }
            });
          }
        }
      }
    );
  }

  function saveConfig(cb) {
    const newConfig = {
      enabled: toggleMaster.checked,
      consentSpoofer: modConsent.checked,
      cookieMutator: modCookie.checked,
      telemetryPoisoner: modTelemetry.checked,
      fingerprintSpoofer: modFingerprint.checked,
      fpCanvas: modFpCanvas ? modFpCanvas.checked : true,
      fpWebGL: modFpWebGL ? modFpWebGL.checked : true,
      fpAudio: modFpAudio ? modFpAudio.checked : true,
      fpScreen: modFpScreen ? modFpScreen.checked : true,
      fpHardware: modFpHardware ? modFpHardware.checked : true,
      chaffGenerator: modChaff.checked,
      disabledDomains: [...disabledDomains],
      whitelistSeeded: true
    };
    chrome.storage.local.set({ vwConfig: newConfig }, () => {
      if (typeof cb === 'function') cb();
    });
  }

  if (btnToggleExclude) {
    btnToggleExclude.addEventListener('click', () => {
      if (!activeHost) return;
      if (isCurrentSiteExcluded()) {
        removeExcludedDomain(activeHost);
      } else {
        addExcludedDomain(activeHost);
      }
    });
  }

  if (exclusionHeaderToggle) {
    exclusionHeaderToggle.addEventListener('click', toggleExclusionDrawer);
  }

  if (btnToggleExclusionDrawer) {
    btnToggleExclusionDrawer.addEventListener('click', toggleExclusionDrawer);
  }

  if (btnAddExcludeDomain && inputExcludeDomain) {
    btnAddExcludeDomain.addEventListener('click', () => {
      const val = inputExcludeDomain.value;
      if (val) {
        addExcludedDomain(val);
        inputExcludeDomain.value = '';
      }
    });

    inputExcludeDomain.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const val = inputExcludeDomain.value;
        if (val) {
          addExcludedDomain(val);
          inputExcludeDomain.value = '';
        }
      }
    });
  }

  function togglePresetPack(packKey) {
    const pack = PRESET_PACKS[packKey];
    if (!pack) return;
    const allPresent = pack.every((d) => disabledDomains.includes(d));
    if (allPresent) {
      disabledDomains = disabledDomains.filter((d) => !pack.includes(d));
    } else {
      pack.forEach((d) => {
        if (!disabledDomains.includes(d)) disabledDomains.push(d);
      });
    }
    updateExclusionUI();
    saveConfig(() => {
      refreshState();
    });
  }

  if (btnPresetGoogle) {
    btnPresetGoogle.addEventListener('click', () => togglePresetPack('google'));
  }

  if (btnPresetMicrosoft) {
    btnPresetMicrosoft.addEventListener('click', () => togglePresetPack('microsoft'));
  }

  if (btnPresetMedia) {
    btnPresetMedia.addEventListener('click', () => togglePresetPack('media'));
  }

  if (btnPresetWork) {
    btnPresetWork.addEventListener('click', () => togglePresetPack('work'));
  }

  [
    toggleMaster,
    modConsent,
    modCookie,
    modTelemetry,
    modFingerprint,
    modFpCanvas,
    modFpWebGL,
    modFpAudio,
    modFpScreen,
    modFpHardware,
    modChaff
  ]
    .filter(Boolean)
    .forEach((el) => {
      el.addEventListener('change', saveConfig);
    });

  btnRotatePoison.addEventListener('click', () => {
    if (!activeTab) return;
    btnRotatePoison.textContent = '\u26A1 Poisoning IDs...';
    chrome.runtime.sendMessage(
      {
        action: 'SCRUB_AND_POISON_NOW',
        tabId: activeTab.id,
        url: activeTab.url || ''
      },
      () => {
        setTimeout(() => {
          btnRotatePoison.textContent = '\uD83D\uDD04 Rotate Fake ID Now (Auto: 2h)';
          refreshState();
        }, 350);
      }
    );
  });

  btnClearLog.addEventListener('click', () => {
    if (!activeTab || !activeTab.id) return;
    chrome.runtime.sendMessage({ action: 'CLEAR_TAB_LOGS', tabId: activeTab.id }, () => {
      refreshState();
    });
  });

  if (btnCopyDiagnostic) {
    btnCopyDiagnostic.addEventListener('click', async () => {
      try {
        const manifest = chrome.runtime.getManifest();
        const st = (lastRenderedState && lastRenderedState.tabStats) || {};
        const report = {
          voidwalkerVersion: (manifest && manifest.version) || 'unknown',
          capturedAt: new Date().toISOString(),
          domain: activeHost || (activeDomainEl ? activeDomainEl.textContent : 'unknown'),
          excluded: isCurrentSiteExcluded(),
          detectedCmp: st.detectedCmp || 'none',
          counters: {
            wallsDefeated: st.wallsDefeated || 0,
            cookiesMutated: st.cookiesMutated || 0,
            reInjectionsBlocked: st.reInjectionsBlocked || 0,
            telemetryPoisoned: st.telemetryPoisoned || 0,
            fingerprintsSpoofed: st.fingerprintsSpoofed || 0,
            chaffSent: st.chaffSent || 0,
            fightbackCount: st.fightbackCount || 0
          },
          trackedCookieNames: st.trackedCookies ? Object.keys(st.trackedCookies) : [],
          fightbackSignals: Array.isArray(st.fightbackSignals) ? st.fightbackSignals : [],
          recentEvents: Array.isArray(st.logs) ? st.logs.slice(0, 15) : []
        };
        await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
        const orig = btnCopyDiagnostic.textContent;
        btnCopyDiagnostic.textContent = '\u2713 Copied!';
        setTimeout(() => {
          btnCopyDiagnostic.textContent = orig;
        }, 1400);
      } catch (_) {}
    });
  }

  refreshState();
  setInterval(refreshState, 1200);
});
