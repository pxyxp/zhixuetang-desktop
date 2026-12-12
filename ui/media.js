(request) => {
  'use strict';
  if (location.protocol !== 'https:' ||
      !(location.hostname === 'zhihu.com' || location.hostname.endsWith('.zhihu.com'))) return null;

  if (request.command === 'chat-history') {
    if (request.live) loadEarlierLiveChat();
    return null;
  }
  if (request.command?.startsWith('chat-')) return request.live ? writeOfficialChat(request.command, request.chatText) : null;
  if (document.zhikeFullscreenActive !== request.fullscreen) {
    document.zhikeWindowedCursor?.reset();
    document.zhikeFullscreenActive = request.fullscreen;
  }
  const chat = request.live ? readLiveChat() : null;
  const chatUpdate = chat?.revision === request.chatRevision ? undefined : chat;
  const now = performance.now();
  let changingQuality = document.zhikeQualityChange;
  if (changingQuality && now >= changingQuality.deadline) changingQuality = document.zhikeQualityChange = null;
  const changesPlayback = request.command === 'play' || request.command === 'toggle';
  function updateQualityPlaybackIntent() {
    changingQuality.playing = request.command === 'play' || !changingQuality.playing;
    changingQuality.attemptedAt = -Infinity;
    document.zhikePlayRequested = true;
  }

  function score(video) {
    const box = video.getBoundingClientRect();
    return box.width >= 180 && box.height >= 90 &&
      getComputedStyle(video).visibility === 'visible' ? box.width * box.height : 0;
  }

  const marked = document.querySelector('video[data-zhike-media]');
  const video = marked && score(marked) ? marked :
    [...document.querySelectorAll('video')].filter(score).sort((a, b) => score(b) - score(a))[0];
  if (!video) {
    if (changingQuality) {
      changingQuality.reloading = true;
      if (changesPlayback) updateQualityPlaybackIntent();
    }
    return { state: !navigator.onLine ? 'network' : changingQuality ? 'switching' : request.live ? 'live-waiting' : 'waiting', chat: chatUpdate };
  }
  const hasSource = Boolean(video.currentSrc || video.src || video.srcObject || video.querySelector('source[src]'));
  if (!hasSource && (request.live || request.waitForReplay)) {
    return { state: !navigator.onLine ? 'network' : request.live ? 'live-waiting' : 'waiting', chat: chatUpdate };
  }
  if (request.autoplay === false && !document.zhikePlayRequested && !changesPlayback) {
    if (video.autoplay) video.autoplay = false;
    if (!video.paused) video.pause();
  }

  if (video !== marked) {
    document.querySelectorAll('[data-zhike-ancestor], [data-zhike-surface], [data-zhike-media]').forEach(node => {
      node.removeAttribute('data-zhike-ancestor');
      node.removeAttribute('data-zhike-surface');
      node.removeAttribute('data-zhike-media');
    });
    const liveSurface = request.live && video.closest('[class*="index-module-playRoot_"]');
    const surface = video.closest('[class*="VideoPlayer-content-"], [class*="LivePlayer-content"], [data-testid="video-player"]') || liveSurface || video;
    surface.dataset.zhikeSurface = '';
    video.dataset.zhikeMedia = '';
    video.dataset.zhikeNativeControls = video.controls ? 'on' : 'off';
    for (let node = surface.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      node.dataset.zhikeAncestor = '';
    }
    if (!document.documentElement.hasAttribute('data-zhike-layout')) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(
        'html,body{margin:0!important;padding:0!important;overflow:hidden!important;background:#1e1e1e!important;}' +
        '[data-zhike-ancestor]{position:static!important;overflow:visible!important;transform:none!important;filter:none!important;perspective:none!important;contain:none!important;clip-path:none!important;}' +
        '[data-zhike-ancestor]>:not([data-zhike-ancestor]):not([data-zhike-surface]):not([data-zhike-fullscreen]):not([data-zhike-note-marker]):not([data-zhike-volume]){visibility:hidden!important;}' +
        '[data-zhike-surface]{position:fixed!important;inset:0!important;margin:0!important;padding:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;overflow:hidden!important;z-index:2147483646!important;background:#1e1e1e!important;border:0!important;transform:none!important;}' +
        'video[data-zhike-media]{width:100%!important;height:100%!important;object-fit:contain!important;background:#1e1e1e!important;}' +
        'html[data-zhike-cursor-hidden],html[data-zhike-cursor-hidden] *{cursor:none!important;}' +
        '[data-zhike-ancestor],[data-zhike-surface],[data-zhike-surface] :has(video[data-zhike-media]),video[data-zhike-media]{animation:none!important;transition:none!important;}' +
        'html[data-zhike-controls] [data-zhike-surface] [class*="Controls-root-"],html[data-zhike-note] [data-zhike-surface] [class*="NoteMark-root-"]{display:none!important;}' +
        'html[data-zhike-controls] [class*="ToolTip-tooltip-"]:has([class*="SwitchSource-tip-"],[class*="SwitchPlaybackRate-tip-"]){visibility:hidden!important;pointer-events:none!important;}'
      );
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      document.documentElement.dataset.zhikeLayout = '';
    }
  }

  const surface = document.querySelector('[data-zhike-surface]');
  const gated = [...surface.querySelectorAll('[class*="VideoPlayer-freeTrial-"], [class*="VideoPlayer-interactiveQARoot-"]')]
    .some(node => node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible');
  const hasOfficialControls = !!surface.querySelector('[class*="Controls-root-"]');
  const useClientControls = !gated && (!request.live || !hasOfficialControls);
  const canToggle = !gated && !video.error && hasSource;
  const canAdjustVolume = canToggle && (useClientControls || request.live);
  if (canToggle && useClientControls && !request.live && video.getAttribute('preload') === 'true') {
    video.preload = 'auto';
  }
  document.documentElement.toggleAttribute('data-zhike-controls', useClientControls);
  document.documentElement.toggleAttribute('data-zhike-toggle', canToggle);
  document.documentElement.toggleAttribute('data-zhike-audio', canAdjustVolume);
  document.documentElement.toggleAttribute('data-zhike-live', request.live);
  if (!document.documentElement.hasAttribute('data-zhike-player-input') && window.chrome?.webview) {
    document.documentElement.dataset.zhikePlayerInput = '';
    document.zhikeWindowedCursor = bindWindowedCursor(document.documentElement, () => !document.zhikeFullscreenActive);
    const signal = (action, value) => window.chrome.webview.postMessage({ type: 'zhike-player-input', token: request.token, action, value });
    const isInteractive = node => node instanceof Element && node.closest('a, button, input, select, textarea, label, summary, [role="button"], [role="slider"], [data-chat-resize], [contenteditable="true"]');
    const overClientOverlay = event => event.target instanceof Element &&
      event.target.closest('[data-zhike-fullscreen], [data-zhike-note-marker]');
    const overVideo = event => !isInteractive(event.composedPath()[0]) &&
      event.target instanceof Element && Boolean(event.target.closest('[data-zhike-surface]'));
    const canToggleVideo = event => overVideo(event) && document.documentElement.hasAttribute('data-zhike-toggle');
    const canDragVideo = event => {
      if (canToggleVideo(event)) return true;
      const node = event.composedPath()[0];
      return document.documentElement.hasAttribute('data-zhike-live') && node instanceof Element &&
        !isInteractive(node) && !node.closest('[data-zhike-fullscreen], [data-zhike-note-marker], [class*="Controls-root-"]');
    };
    bindPointerGestures(window, canToggleVideo, () => signal('toggle'), () => signal('window-drag'), canDragVideo);
    window.addEventListener('dragstart', event => {
      if (canDragVideo(event)) event.preventDefault();
    }, true);
    const audioEnabled = () => document.documentElement.hasAttribute('data-zhike-audio');
    bindVideoWheel(window, event => audioEnabled() && !overClientOverlay(event) && canDragVideo(event), steps => signal('volume-step', steps));
    window.addEventListener('keydown', event => {
      if (!event.isTrusted || event.altKey || event.ctrlKey || event.metaKey || document.fullscreenElement) return;
      const node = event.composedPath()[0];
      const volumeStep = volumeKeyStep(event.key);
      if (volumeStep && audioEnabled() && !overClientOverlay(event) && !isInteractive(node) &&
          !(node instanceof Element && node.closest('[role="separator"], [data-zhike-fullscreen], [class*="Controls-root-"]'))) {
        event.preventDefault();
        event.stopImmediatePropagation();
        signal('volume-step', volumeStep);
        return;
      }
      if (event.repeat) return;
      if (event.key === 'Escape') {
        if (CSS.supports('selector(:open)') && node instanceof HTMLSelectElement && node.matches(':open')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        signal(document.zhikeFullscreenActive ? 'escape' : 'restore-window');
        return;
      }
      if (isInteractive(node) && !isPlaybackSettingShortcut(event)) return;
      const action = event.key === ' ' ? 'toggle' : event.key === 'Enter' ? 'fullscreen' : '';
      if (!action || (action === 'toggle' && !document.documentElement.hasAttribute('data-zhike-toggle'))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      signal(action);
    }, true);
  }
  const player = surface.closest('[class*="VideoPlayer-root-"], [class*="LivePlayer-root-"]') || surface;
  const tooltips = [...player.querySelectorAll('[class*="ToolTip-trigger-"]')];

  function officialOptions(prefix, togglePattern) {
    const trigger = tooltips.find(node => node.firstElementChild &&
      (node.firstElementChild.matches(`[class*="${prefix}-valueText-"], [class*="${prefix}-changed-"]`) ||
        togglePattern.test(node.firstElementChild.textContent.trim())));
    const items = [...document.querySelectorAll(`[class*="${prefix}-tip-"] [class*="${prefix}-item-"]`)];
    if (!items.length && trigger && Date.now() >= (trigger.zhikeProbeAfter || 0)) {
      trigger.zhikeProbeAfter = Date.now() + 1400;
      // React's hover handler renders the same choices exposed in the web controls.
      trigger.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    }
    return { trigger, items };
  }

  let qualityOptions = [], selectedQuality = '', rates = [];
  if (canToggle) {
    const qualityItems = request.live ? [...player.querySelectorAll('[class*="Controls-qualityTooltip-"] [class*="Controls-item-"], [class*="Controls-qualityItem-"], [class*="MoreSetting-qualityItem-"]')]
      : officialOptions('SwitchSource', /^(清晰(?:度)?|流畅|标清|高清|超清|原画)$/).items;
    const byLabel = new Map(qualityItems.map(node => [node.textContent.trim(), node]).filter(([label]) => label && label.length <= 40));
    qualityOptions = [...byLabel.keys()].map(label => ({ value: label, label }));
    const requestedQuality = request.command === 'quality' ? request.quality : request.preferredQuality;
    const chosen = byLabel.get(requestedQuality);
    const selectQuality = chosen && !chosen.matches(':disabled,[aria-disabled="true"]') &&
      (request.command === 'quality' || (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA &&
        document.zhikePreferredQuality !== requestedQuality));
    if (selectQuality) document.zhikePreferredQuality = requestedQuality;
    if (selectQuality && !chosen.matches('[aria-selected="true"],[class*="-selected-"]')) {
      changingQuality = document.zhikeQualityChange = {
        playing: changingQuality?.playing ?? (!video.paused && !video.ended),
        position: changingQuality?.position ?? video.currentTime,
        video, source: video.currentSrc, sourceAttribute: video.getAttribute('src'), reloading: false,
        deadline: now + 15000, checkUntil: now + 5000, stableSince: 0, attemptedAt: -Infinity
      };
      chosen.click();
    }
    selectedQuality = [...byLabel].find(([, node]) => node.matches('[class*="-selected-"], [aria-selected="true"]'))?.[0] || '';

    if (useClientControls && !request.live) {
      const speed = officialOptions('SwitchPlaybackRate', /^(倍速|\d+(?:\.\d+)?\s*[X×])$/i);
      const entries = speed.items.map(node => [Number(/^([\d.]+)\s*[X×]$/i.exec(node.textContent.trim())?.[1]), node]);
      rates = [...new Set(entries.map(([value]) => value).filter(value => value >= 0.5 && value <= 2))];
      if (!rates.length && !speed.trigger) rates = defaultPlaybackRates;
      const preferredRate = entries.find(([value]) => value === request.rate)?.[1];
      if (preferredRate && document.zhikePreferredRate !== request.rate) {
        document.zhikePreferredRate = request.rate;
        if (!preferredRate.matches('[aria-selected="true"],[class*="-selected-"]')) preferredRate.click();
      }
    }
  }
  const nativeControls = !useClientControls && video.dataset.zhikeNativeControls === 'on';
  if (video.controls !== nativeControls) video.controls = nativeControls;
  const audioCommand = request.command === 'volume' || request.command === 'mute';
  const effectivelyMuted = request.muted || request.volume === 0;
  if (canToggle && (useClientControls || effectivelyMuted || !video.hasAttribute('data-zhike-audio-initialized') || (canAdjustVolume && audioCommand))) {
    if (video.volume !== request.volume) video.volume = request.volume;
    if (video.muted !== effectivelyMuted) video.muted = effectivelyMuted;
    video.dataset.zhikeAudioInitialized = '';
    if (canAdjustVolume && audioCommand) showPlayerVolume(document.body, video.muted ? 0 : video.volume);
  }
  if (canToggle && useClientControls && !request.live) {
    const rate = rates.length && !rates.includes(request.rate) ? (rates.includes(1) ? 1 : rates[0]) : request.rate;
    if (video.defaultPlaybackRate !== rate) video.defaultPlaybackRate = rate;
    if (video.playbackRate !== rate) video.playbackRate = rate;
  }
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
  const canSeek = useClientControls && !request.live && duration > 0 && video.seekable.length > 0;
  document.documentElement.toggleAttribute('data-zhike-note', canSeek);
  updateNoteMarker(canSeek && !request.fullscreen);

  function updateNoteMarker(enabled) {
    let host = document.querySelector('[data-zhike-note-marker]');
    if (!host && enabled && window.chrome?.webview) {
      host = document.createElement('aside');
      host.dataset.zhikeNoteMarker = '';
      const root = host.attachShadow({ mode: 'open' });
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(playbackThemeCss + `
        :host { position:fixed; top:clamp(30px,23%,200px); right:13px; z-index:2147483647; color:var(--player-text); font:13px "Microsoft YaHei UI",sans-serif; }
        [hidden],:host([hidden]) { display:none; }
        button { font:inherit; color:inherit; cursor:pointer; }
        .trigger { display:grid; place-items:center; width:30px; height:30px; padding:0; border:1px solid var(--player-track); border-radius:4px; background:var(--player-background); }
        .trigger:hover,.trigger[aria-expanded="true"] { background:var(--player-panel); color:var(--player-yellow); }
        .trigger svg { width:16px; height:16px; }
        .options { position:absolute; right:36px; top:0; padding:4px; min-width:76px; border:1px solid var(--player-track); border-radius:4px; background:var(--player-background); box-shadow:0 4px 20px #0005; }
        .options button { display:block; width:100%; padding:6px 9px; border:0; border-radius:3px; background:transparent; text-align:left; white-space:nowrap; }
        .options button:hover,.options button:focus-visible { background:var(--player-panel); color:var(--player-yellow); }
        button:focus-visible { outline: 1px solid var(--player-dim); outline-offset: -1px; }
      `);
      root.adoptedStyleSheets = [sheet];
      root.innerHTML = `<button type="button" class="trigger" aria-label="标记学习笔记" aria-controls="zhike-marker-options" aria-expanded="false" title="标记学习笔记">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m4 16 12-12a2.1 2.1 0 0 1 3 3L7 19l-4 1zM14 6l4 4"/></svg></button>
        <div id="zhike-marker-options" class="options" hidden><button type="button" data-kind="key">重点</button><button type="button" data-kind="question">疑点</button></div>`;
      const trigger = root.querySelector('.trigger');
      const options = root.querySelector('.options');
      const expand = open => { options.hidden = !open; trigger.setAttribute('aria-expanded', String(open)); };
      host.zhikeClose = () => expand(false);
      trigger.addEventListener('click', () => expand(options.hidden));
      root.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !options.hidden) { event.preventDefault(); expand(false); trigger.focus(); }
      });
      document.addEventListener('pointerdown', event => {
        if (!event.composedPath().includes(host)) expand(false);
      }, true);
      options.addEventListener('click', event => {
        const kind = event.target.closest('[data-kind]')?.dataset.kind;
        const current = document.querySelector('video[data-zhike-media]');
        if (!event.isTrusted || !kind || !current || host.hidden || !Number.isFinite(current.currentTime)) return;
        const value = current.currentTime;
        let frame = '';
        try {
          if (current.readyState >= 2 && current.videoWidth && current.videoHeight) {
            const preview = document.createElement('canvas');
            const scale = Math.min(320 / current.videoWidth, 180 / current.videoHeight, 1);
            preview.width = Math.max(1, Math.round(current.videoWidth * scale));
            preview.height = Math.max(1, Math.round(current.videoHeight * scale));
            preview.getContext('2d').drawImage(current, 0, 0, preview.width, preview.height);
            const picture = preview.toDataURL('image/jpeg', 0.65);
            if (picture.length <= 48000) frame = picture;
          }
        } catch { /* The media can still be marked if a frame is unavailable. */ }
        expand(false);
        window.chrome.webview.postMessage({ type: 'zhike-player-input', token: request.token, action: `note-${kind}`, value, frame });
      });
      document.body.append(host);
    }
    if (host) {
      if (!enabled && !host.hidden) host.zhikeClose();
      host.hidden = !enabled;
    }
  }

  function seek(value) {
    if (!canSeek || !Number.isFinite(value)) return;
    const target = Math.max(video.seekable.start(0),
      Math.min(value, duration, video.seekable.end(video.seekable.length - 1)));
    if (Math.abs(target - video.currentTime) > 0.08) video.currentTime = target;
  }

  if (changingQuality && changesPlayback) {
    updateQualityPlaybackIntent();
  } else if (canToggle && changesPlayback) {
    document.zhikePlayRequested = true;
    if (video.paused) video.play().catch(() => {});
    else if (request.command === 'toggle') video.pause();
  }
  else if (useClientControls) {
    try {
      if (request.command === 'seek' || request.command === 'skip') {
        if (changingQuality) changingQuality.position = null;
        seek(request.command === 'seek' ? request.value : video.currentTime + request.value);
      }
      else if (request.command === 'resume' && request.value >= 0 && request.value < duration - 1) {
        const reachable = Array.from({ length: video.seekable.length }, (_, index) => index).some(index =>
          request.value >= video.seekable.start(index) && request.value <= video.seekable.end(index));
        if (reachable) {
          seek(request.value);
          if (changingQuality) changingQuality.position = request.value;
        }
      }
    } catch { /* An active media element can be replaced while its player loads. */ }
  }
  if (changingQuality && canToggle) {
    const ready = video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
    const reloading = video !== changingQuality.video || video.currentSrc !== changingQuality.source ||
      video.getAttribute('src') !== changingQuality.sourceAttribute || video.readyState === HTMLMediaElement.HAVE_NOTHING;
    if (reloading && !changingQuality.reloading) changingQuality.stableSince = 0;
    changingQuality.reloading ||= reloading;
    if (changingQuality.reloading && changingQuality.position > 2 && video.currentTime < 2 && canSeek && changingQuality.position < duration - 1) {
      seek(changingQuality.position);
      changingQuality.position = null;
    }
    const matchesIntent = changingQuality.playing === !video.paused;
    if (ready && matchesIntent) {
      changingQuality.stableSince ||= now;
      if ((changingQuality.reloading || now >= changingQuality.checkUntil) && now - changingQuality.stableSince >= 750) {
        changingQuality = document.zhikeQualityChange = null;
      }
    } else {
      changingQuality.stableSince = 0;
      if (!changingQuality.playing && !video.paused) video.pause();
      if (changingQuality.playing && video.readyState >= HTMLMediaElement.HAVE_METADATA && video.paused && !video.ended &&
          now - changingQuality.attemptedAt >= 650) {
        changingQuality.attemptedAt = now;
        video.play().catch(() => {});
      }
    }
  }
  const ended = !request.live && canToggle && video.ended && duration > 0 && video.currentTime >= duration - 0.1;
  const paused = ended || (changingQuality ? !changingQuality.playing : video.paused);
  const buffering = !paused && (video.paused || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA);
  const network = video.error?.code === MediaError.MEDIA_ERR_NETWORK ||
    (!navigator.onLine && (Boolean(video.error) || buffering || !hasSource));
  const media = {
    state: network ? 'network' : video.error ? 'error' : 'ready', controls: useClientControls, canSeek, canToggle, canAdjustVolume,
    chat: chatUpdate,
    playRequested: document.zhikePlayRequested === true,
    duration, position: Number.isFinite(video.currentTime) ? video.currentTime : 0,
    paused, ended, seeking: video.seeking, buffering,
    volume: video.volume, muted: video.muted, rate: video.playbackRate, rates, qualityOptions, selectedQuality
  };
  return { ...media, overlayMounted: updateFullscreenOverlay(request, { ...media, chat }) };
}
