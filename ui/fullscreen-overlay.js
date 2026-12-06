(request, media) => {
  let host = document.querySelector('[data-zhike-fullscreen]');
  if (!request.fullscreen) {
    if (host && !host.hidden) {
      host.hidden = true;
      host.zhikeReset();
    }
    return Boolean(host);
  }

  if (!host && request.fullscreenMarkup && request.fullscreenCss) {
    host = document.createElement('aside');
    host.dataset.zhikeFullscreen = '';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = request.fullscreenMarkup;
    bindPlaybackSettings(root);
    const stylesheet = new CSSStyleSheet();
    stylesheet.replaceSync(request.fullscreenCss);
    root.adoptedStyleSheets = [stylesheet];
    const seek = root.querySelector('#screen-seek');
    const volume = root.querySelector('#screen-volume');
    const speed = root.querySelector('#screen-speed');
    const quality = root.querySelector('#screen-quality');
    const signal = (action, value = 0) => window.chrome.webview.postMessage({ type: 'zhike-player-input', token: request.token, action, value });
    const chat = root.querySelector('.fullscreen-live-chat');
    if (chat) {
      host.zhikeChatComposer = bindLiveChatComposer(chat,
        values => window.chrome.webview.postMessage({ type: 'zhike-player-chat-send', token: request.token, ...values }),
        () => window.chrome.webview.postMessage({ type: 'zhike-player-chat-history', token: request.token }));
      host.zhikeChatResize = bindFullscreenChatResize(chat, width => signal('fullscreen-chat-width', width));
    }

    const visibility = bindFullscreenControls(host, root.querySelector('.screen-controls'),
      () => !host.hidden, document.documentElement);
    host.zhikeReset = visibility.reset;
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-screen-command]');
      if (button && !button.disabled) signal(button.dataset.screenCommand);
    });
    for (const [control, action] of [[seek, 'seek'], [volume, 'volume'], [speed, 'speed']]) {
      if (control !== speed) bindPlayerRange(control);
      control.addEventListener(action === 'volume' ? 'input' : 'change', () => signal(action, Number(control.value)));
    }
    quality.addEventListener('change', () => { if (quality.value) signal('quality', quality.value); });
    document.body.append(host);
    host.hidden = true;
  }
  if (!host) return false;
  if (host.hidden) {
    host.hidden = false;
    host.zhikeReset();
  }

  const root = host.shadowRoot;
  const seek = root.querySelector('#screen-seek');
  const volume = root.querySelector('#screen-volume');
  const speed = root.querySelector('#screen-speed');
  const quality = root.querySelector('#screen-quality');
  const chat = root.querySelector('.fullscreen-live-chat');
  const chatButton = root.querySelector('[data-screen-command="fullscreen-chat"]');
  if (chat) {
    const enabled = request.live && request.fullscreenChat;
    const opening = enabled && chat.hidden;
    chat.hidden = !enabled;
    chatButton.hidden = !request.live;
    chatButton.setAttribute('aria-pressed', String(enabled));
    const label = enabled ? '全屏隐藏聊天' : '全屏显示聊天';
    chatButton.setAttribute('aria-label', label);
    chatButton.title = label;
    if (enabled) {
      if (opening) host.zhikeChatResize();
      host.zhikeChatComposer.update(media.chat);
      host.zhikeChatComposer.receive(request.chatReceipt);
    }
  }
  const setRange = (range, value, max, disabled) => {
    range.disabled = disabled;
    range.max = max;
    if (!range.dataset.dragging && (range !== volume || root.activeElement !== volume)) range.value = value;
    paintPlayerRange(range);
  };
  setRange(seek, media.position, media.duration || 1, !media.canSeek);
  setRange(volume, media.volume, 1, !media.controls);
  speed.disabled = !media.controls || request.live || !media.rates.length;
  syncPlayerSelect(speed, request.live ? [] : speedChoices(media.rates), media.rate, '倍速');
  quality.hidden = !media.qualityOptions.length;
  syncPlayerSelect(quality, media.qualityOptions, media.selectedQuality, '清晰度');
  const setButton = (command, label, active, disabled) => {
    const button = root.querySelector('[data-screen-command="' + command + '"]');
    button.toggleAttribute('data-on', Boolean(active));
    button.title = label;
    button.setAttribute('aria-label', label);
    button.disabled = disabled;
  };
  setButton('toggle', media.paused ? '播放' : '暂停', !media.paused, !media.canToggle);
  setButton('mute', media.muted ? '取消静音' : '静音', media.muted, !media.controls);
  setButton('back', '后退 10 秒', false, !media.canSeek);
  setButton('forward', '前进 10 秒', false, !media.canSeek);

  const format = value => {
    const seconds = Math.max(0, Math.floor(value || 0));
    const hours = Math.floor(seconds / 3600);
    const parts = [hours, Math.floor(seconds / 60) % 60, seconds % 60].slice(hours ? 0 : 1);
    return parts.map(part => String(part).padStart(2, '0')).join(':');
  };
  paintPlayerTime(root.querySelector('#screen-time'), request.live ? '直播' : format(media.position),
    request.live ? '' : format(media.duration), media.buffering);
  return true;
}
