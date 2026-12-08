'use strict';

const defaultPlaybackRates = [0.8, 1, 1.3, 1.5, 2];

function bindPointerGestures(target, accepts, doubleClick, drag, acceptsDrag = accepts) {
  let origin;
  let dragged = false;
  const down = event => {
    if (!event.isTrusted || event.button !== 0) return;
    dragged = false;
    origin = acceptsDrag(event) ? { x: event.clientX, y: event.clientY } : null;
  };
  const move = event => {
    if (!origin || !(event.buttons & 1) ||
        Math.max(Math.abs(event.clientX - origin.x), Math.abs(event.clientY - origin.y)) < 6) return;
    origin = null;
    dragged = true;
    drag();
  };
  const release = () => { origin = null; };
  const handle = event => {
    if (!event.isTrusted || event.button !== 0 || !accepts(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!dragged && event.type === 'dblclick') doubleClick();
  };
  target.addEventListener('click', handle, true);
  target.addEventListener('dblclick', handle, true);
  if (drag) {
    target.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
  }
  return () => {
    target.removeEventListener('click', handle, true);
    target.removeEventListener('dblclick', handle, true);
    target.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', release, true);
  };
}

function bindVideoWheel(target, accepts, adjust) {
  const wheel = event => {
    if (!event.isTrusted || event.ctrlKey || event.altKey || event.metaKey ||
        !event.deltaY || !accepts(event)) return;
    event.preventDefault();
    const notch = event.deltaMode === 0 ? 100 : 3;
    adjust(-Math.sign(event.deltaY) * Math.min(4, Math.max(1, Math.round(Math.abs(event.deltaY) / notch))));
  };
  target.addEventListener('wheel', wheel, { capture: true, passive: false });
  return () => target.removeEventListener('wheel', wheel, true);
}

function wheelVolume(value, steps) {
  return Math.max(0, Math.min(100, Math.round(value * 100) + steps * 5)) / 100;
}

function syncPlayerSelect(select, choices, value, placeholder = '') {
  const options = choices.map(choice => [String(choice.value), choice.label]);
  const selected = String(value ?? '');
  const list = placeholder && !options.some(([key]) => key === selected) ? [['', placeholder], ...options] : options;
  const signature = JSON.stringify(list);
  if (select.dataset.options !== signature) {
    const children = list.map(([key, label]) => {
      const option = new Option(label, key);
      option.disabled = !key;
      return option;
    });
    if (CSS.supports('appearance', 'base-select') && CSS.supports('selector(::picker(select))')) {
      const button = document.createElement('button');
      button.append(document.createElement('selectedcontent'));
      children.unshift(button);
    }
    select.replaceChildren(...children);
    select.dataset.options = signature;
  }
  if (select.value !== selected) select.value = list.some(([key]) => key === selected) ? selected : '';
}

function speedChoices(rates) {
  return rates.map(value => ({ value, label: `${Number.isInteger(value) ? value.toFixed(1) : value}×` }));
}

function bindPlaybackSettings(root) {
  for (const control of root.querySelectorAll('[data-player-setting]')) {
    const used = () => { control.dataset.playerSettingUsed = ''; };
    control.addEventListener('pointerdown', used);
    control.addEventListener('change', used);
    control.addEventListener('blur', () => { delete control.dataset.playerSettingUsed; });
  }
}

function isPlaybackSettingShortcut(event) {
  if (event.key !== ' ' && event.key !== 'Enter') return false;
  const control = event.composedPath()[0];
  return control instanceof HTMLElement && control.hasAttribute('data-player-setting-used') &&
    !(control instanceof HTMLSelectElement && CSS.supports('selector(:open)') && control.matches(':open'));
}

function paintPlayerRange(range) {
  range.style.setProperty('--filled', `${Number(range.value) / (Number(range.max) || 1) * 100}%`);
}

function paintPlayerTime(time, elapsed, total = '') {
  const clock = total.length > 5 && elapsed.length === 5 ? '00:' + elapsed : elapsed;
  time.querySelector('[data-time-elapsed]').textContent = clock.padStart(total.length, '0');
  time.querySelector('[data-time-suffix]').textContent = total ? ' / ' + total : '';
}

function bindFullscreenControls(host, controls, active, cursorTarget = host) {
  let idleTimer;
  let pointer;
  const engaged = () => controls.querySelector('input[data-dragging]') ||
    (CSS.supports('selector(:open)') && controls.querySelector('select:open'));
  const refresh = () => {
    if (!active()) return;
    const bounds = controls.getBoundingClientRect();
    const hover = pointer && pointer.x >= bounds.left && pointer.x < bounds.right &&
      pointer.y >= bounds.top && pointer.y < bounds.bottom;
    host.toggleAttribute('data-visible', Boolean(hover || engaged()));
  };
  const armIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!active() || engaged()) return;
      host.removeAttribute('data-visible');
      cursorTarget.setAttribute('data-zhike-cursor-hidden', '');
    }, 2500);
  };
  const reset = () => {
    clearTimeout(idleTimer);
    pointer = null;
    host.removeAttribute('data-visible');
    cursorTarget.removeAttribute('data-zhike-cursor-hidden');
    if (active()) armIdle();
  };
  const move = event => {
    if (!active()) return;
    pointer = { x: event.clientX, y: event.clientY };
    cursorTarget.removeAttribute('data-zhike-cursor-hidden');
    refresh();
    armIdle();
  };
  const leave = () => {
    pointer = null;
    refresh();
  };
  const release = () => {
    if (!active()) return;
    refresh();
    armIdle();
  };
  const keyboard = event => {
    if (!active() || event.key !== 'Tab') return;
    host.setAttribute('data-visible', '');
    armIdle();
  };
  const moves = ['pointermove', 'pointerdown', 'wheel'];
  const releases = ['pointerup', 'pointercancel'];
  for (const event of moves) document.addEventListener(event, move, { passive: true });
  for (const event of releases) document.addEventListener(event, release);
  controls.addEventListener('change', release);
  document.documentElement.addEventListener('pointerleave', leave);
  document.addEventListener('keydown', keyboard, true);
  return { reset, dispose() {
    clearTimeout(idleTimer);
    cursorTarget.removeAttribute('data-zhike-cursor-hidden');
    for (const event of moves) document.removeEventListener(event, move);
    for (const event of releases) document.removeEventListener(event, release);
    controls.removeEventListener('change', release);
    document.documentElement.removeEventListener('pointerleave', leave);
    document.removeEventListener('keydown', keyboard, true);
  } };
}

function bindPlayerRange(range) {
  range.addEventListener('input', () => paintPlayerRange(range));
  range.addEventListener('pointerdown', () => { range.dataset.dragging = ''; });
  for (const event of ['pointerup', 'pointercancel', 'blur']) range.addEventListener(event, () => {
    delete range.dataset.dragging;
  });
}

