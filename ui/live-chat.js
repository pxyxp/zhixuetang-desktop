'use strict';

function readLiveChat() {
  const classic = document.querySelector('[class*="PcChatBox-root-"] [class*="PcChatBox-messageList-"]');
  const log = classic || document.querySelector('[class*="index-module_chatRecord__"]');
  const composer = officialChatComposer();
  if (!log && !composer) return null;
  const history = document.zhikeChatHistory ??= { status: '', revision: 0, parsed: new WeakMap() };
  const props = classic
    ? chatViewProps(classic, state => Array.isArray(state?.data) && state.roomInfo && state.filterSelect)
    : modernChatView(log);
  const source = classic ? props?.data : props?.chatMessage;
  if (source !== history.source) {
    history.source = source;
    history.lines = source?.flatMap(row => {
      const hidden = row?.ext?.hide_status;
      if (!row || typeof row !== 'object' || (!classic && (!row.ext || (hidden != null && Number(hidden) !== 0) ||
          (row.type !== 'txt' && row.type !== 'img')))) return [];
      const parsed = history.parsed.get(row);
      if (parsed) return parsed;
      const body = row.isImg || row.type === 'img' ? '[图片]' : chatMessageText(row.msg);
      if (!body) return [];
      const name = classic ? row.username ?? row.from?.name : row.ext.nickname;
      const id = classic ? row.chatId : row.id;
      const line = { name: String(name ?? '').trim().slice(0, 80), body: body.slice(0, 600), id: id == null ? '' : String(id) };
      history.parsed.set(row, line);
      return line;
    });
  }
  const lines = history.lines || readRenderedChat(log, classic);
  const canSend = composer?.enabled === true;
  const maxLength = composer?.maxLength || 200;
  const hasEarlier = !classic && Boolean(props?.historyCursor && typeof props.getHistoryMsg === 'function');
  const status = history.status;
  const signature = lines === history.lines ? null : JSON.stringify(lines);
  const previous = history.snapshot;
  if (previous && (signature === null ? previous.lines === lines : history.signature === signature) &&
      previous.canSend === canSend && previous.maxLength === maxLength &&
      previous.hasEarlier === hasEarlier && previous.status === status) return previous;
  history.signature = signature;
  return history.snapshot = { lines, canSend, maxLength, hasEarlier, status, revision: ++history.revision };
}

// Read the list's view data because its DOM contains only the rows it currently renders.
function chatViewProps(node, accepts) {
  const key = node && Object.keys(node).find(name => name.startsWith('__reactFiber$') || name.startsWith('__reactInternalInstance$'));
  let fiber = key && node[key];
  if (!fiber) return null;
  let root = fiber;
  while (root.return) root = root.return;
  if (root.stateNode?.current && root.stateNode.current !== root && fiber.alternate) fiber = fiber.alternate;
  for (let depth = 0; fiber && depth < 16; depth++, fiber = fiber.return) {
    if (accepts(fiber.memoizedProps)) return fiber.memoizedProps;
  }
  return null;
}

function modernChatView(log) {
  return chatViewProps(log, props => Array.isArray(props?.chatMessage));
}

function chatMessageText(html) {
  if (typeof html !== 'string' || !html) return '';
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const hidden of template.content.querySelectorAll('script, style, [hidden]')) hidden.remove();
  for (const lineBreak of template.content.querySelectorAll('br')) lineBreak.replaceWith('\n');
  return template.content.textContent.trim();
}

function loadEarlierLiveChat() {
  const history = document.zhikeChatHistory;
  const log = document.querySelector('[class*="index-module_chatRecord__"]');
  const props = modernChatView(log);
  if (!history || history.status === 'loading' || !props?.historyCursor || typeof props.getHistoryMsg !== 'function') return;
  history.status = 'loading';
  Promise.resolve().then(() => props.getHistoryMsg(props.historyCursor)).then(
    () => { history.status = ''; },
    () => { history.status = 'error'; });
}

function readRenderedChat(log, classic) {
  const rows = classic
    ? Array.from(classic.querySelectorAll('[class*="Message-root-"]'))
    : Array.from(log?.children || []).filter(row => row.hasAttribute('data-key'));
  const lines = [];
  for (const row of rows) {
    if (row.hidden || getComputedStyle(row).display === 'none') continue;
    const content = row.querySelector(classic ? '[class*="Message-content-"]' : '[class*="index-module_msgContent__"]');
    if (!content) continue;
    const author = row.querySelector(classic ? '[class*="Message-name-"]' :
      '[class*="index-module_nickname__"], [class*="index-module_teacherName__"], [class*="index-module_assistantName__"]');
    const message = document.createRange();
    if (classic && author && content.contains(author)) {
      message.setStartAfter(author);
      message.setEnd(content, content.childNodes.length);
    } else {
      message.selectNodeContents(content);
    }
    const body = message.toString().trim() || ((classic ? content.matches('[class*="Message-imgContent-"]') :
      content.querySelector('img')) ? '[图片]' : '');
    if (!body) continue;
    const name = author?.textContent.trim().replace(/[：:]$/, '').trim().slice(0, 80) || '';
    lines.push({ name, body: body.slice(0, 600), id: row.dataset.key || '' });
  }
  return lines;
}

function officialChatComposer() {
  const classic = document.querySelector('[class*="PcChatBox-root-"] [class*="PcInputBox-root-"]');
  const modern = document.querySelector('[class*="index-module_textAreaWrapper__"] textarea[class*="index-module_textarea__"]');
  const container = classic || modern?.closest('[class*="index-module_textAreaWrapper__"]');
  if (!container) return null;
  const field = classic ? container.querySelector('textarea[class*="PcInputBox-textarea-"]') : modern;
  const button = container.querySelector(classic ? '[class*="PcInputBox-sendButton-"]' : '[class*="index-module_sendButton__"]');
  if (!field || !button) return null;
  const maxLength = classic ? 80 : 200;
  const enabled = !field.disabled && !field.readOnly &&
    !container.querySelector('[class*="index-module_fake__"]');
  return { field, button, enabled, maxLength };
}

function writeOfficialChat(command, text) {
  const composer = officialChatComposer();
  if (!composer) return { state: 'unavailable' };
  const { field, button, enabled, maxLength } = composer;
  if (command === 'chat-check') return { state: field.value === '' ? 'submitted' : 'pending' };
  if (!enabled || !text?.trim() || text.length > maxLength) return { state: 'unavailable' };
  if (command === 'chat-prepare') {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, text);
    field.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
    return { state: 'prepared' };
  }
  if (field.value !== text || button.matches(':disabled, [aria-disabled="true"], [class*="PcInputBox-disabled-"], [class*="index-module_buttonDisabled__"]'))
    return { state: 'unavailable' };
  button.click();
  return { state: 'pending' };
}

function liveChatComposerMarkup() {
  return `<form class="live-chat-compose"><textarea aria-label="输入聊天消息" rows="2" maxlength="200" placeholder="输入聊天消息…" disabled></textarea>
    <div><p class="live-chat-status" role="status"></p><button type="submit" disabled>发送</button></div></form>`;
}

function liveChatMessagesMarkup() {
  return `<div class="live-chat-messages" tabindex="0" aria-label="聊天消息">
    <button type="button" class="live-chat-earlier" hidden>加载更早消息</button><div class="live-chat-lines"></div>
  </div>`;
}

function bindLiveChatComposer(pane, send, earlier) {
  const messages = pane.querySelector('.live-chat-messages');
  const earlierButton = messages.querySelector('.live-chat-earlier');
  const form = pane.querySelector('.live-chat-compose');
  const field = form.querySelector('textarea');
  const button = form.querySelector('button');
  const status = form.querySelector('[role="status"]');
  let canSend = false;
  let pending;

  earlierButton.addEventListener('click', earlier);
  function updateButton() {
    button.disabled = !canSend || !!pending || !field.value.trim() || field.value.length > field.maxLength;
  }
  field.addEventListener('input', () => {
    if (!pending) status.textContent = '';
    updateButton();
  });
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!button.disabled) form.requestSubmit();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (button.disabled) return;
    const text = field.value.trim();
    pending = { id: crypto.randomUUID(), draft: field.value };
    status.textContent = '正在提交…';
    updateButton();
    send({ id: pending.id, text });
  });

  return {
    update(chat) {
      if (chat !== messages.zhikeChatSnapshot || !messages.zhikeChatPainted) {
        messages.zhikeChatSnapshot = chat;
        messages.zhikeChatPainted = true;
        earlierButton.hidden = !chat?.hasEarlier;
        earlierButton.disabled = chat?.status === 'loading';
        earlierButton.textContent = chat?.status === 'loading' ? '正在加载更早消息…' :
          chat?.status === 'error' ? '重试加载更早消息' : '加载更早消息';
        paintLiveChat(messages, chat?.lines || null);
      }
      canSend = chat?.canSend === true;
      field.disabled = !canSend;
      field.maxLength = chat?.maxLength || 200;
      field.placeholder = canSend ? '输入聊天消息…' : chat ? '当前直播间暂不可发言' : '聊天室尚未连接';
      updateButton();
    },
    receive(receipt) {
      if (!pending || receipt?.id !== pending.id) return;
      if (receipt.state === 'submitted' && field.value === pending.draft) field.value = '';
      status.textContent = {
        submitted: '已提交',
        busy: '上一条消息正在提交',
        unavailable: '当前暂无法发送',
        unconfirmed: '发送状态未确认，请先查看聊天记录'
      }[receipt.state] || '';
      pending = null;
      updateButton();
    }
  };
}

function bindFullscreenChatResize(pane, save) {
  const handle = pane.querySelector('.fullscreen-chat-resize');
  let drag;
  const limits = () => {
    const max = Math.min(640, Math.floor(innerWidth * .7));
    return { min: Math.min(220, max), max };
  };
  const currentWidth = () => Math.round(pane.getBoundingClientRect().width);
  const update = () => {
    if (pane.hidden) return;
    const { min, max } = limits();
    handle.setAttribute('aria-valuemin', min);
    handle.setAttribute('aria-valuemax', max);
    handle.setAttribute('aria-valuenow', currentWidth());
  };
  const resize = width => {
    const { min, max } = limits();
    const value = Math.max(min, Math.min(max, Math.round(width)));
    pane.style.setProperty('--fullscreen-chat-width', `${value}px`);
    update();
    return value;
  };

  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, width: currentWidth(), previous: pane.style.getPropertyValue('--fullscreen-chat-width') };
    handle.setPointerCapture(event.pointerId);
    handle.dataset.resizing = '';
    event.preventDefault();
  });
  handle.addEventListener('pointermove', event => {
    if (drag?.id === event.pointerId) resize(drag.width + drag.x - event.clientX);
  });
  handle.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const width = resize(drag.width + drag.x - event.clientX);
    if (width !== drag.width) save(width);
    drag = null;
    delete handle.dataset.resizing;
  });
  handle.addEventListener('lostpointercapture', event => {
    if (drag?.id !== event.pointerId) return;
    pane.style.setProperty('--fullscreen-chat-width', drag.previous);
    drag = null;
    delete handle.dataset.resizing;
    update();
  });
  handle.addEventListener('keydown', event => {
    const direction = event.key === 'ArrowLeft' ? 1 : event.key === 'ArrowRight' ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    save(resize(currentWidth() + direction * 20));
  });
  window.addEventListener('resize', update);
  return update;
}

function paintLiveChat(container, messages) {
  const list = container.querySelector('.live-chat-lines');
  const first = list.firstElementChild;
  const firstId = first?.dataset.chatId;
  const previousTop = firstId ? first.getBoundingClientRect().top : 0;
  const scroll = container.scrollTop;
  const following = container.scrollHeight - container.clientHeight - scroll < 22;
  const nodes = document.createDocumentFragment();
  let anchor;
  if (messages?.length) {
    for (const { name, body, id } of messages) {
      const row = document.createElement('p');
      if (id) row.dataset.chatId = id;
      if (id && id === firstId) anchor = row;
      if (name) {
        const author = document.createElement('span');
        author.className = 'live-chat-name';
        author.textContent = name + '：';
        row.append(author);
      }
      row.append(document.createTextNode(body));
      nodes.append(row);
    }
  } else {
    const empty = document.createElement('p');
    empty.className = 'live-chat-empty';
    empty.textContent = messages ? '暂无聊天消息' : '尚未连接聊天室，可从原课节页查看';
    nodes.append(empty);
  }
  list.replaceChildren(nodes);
  container.scrollTop = following ? container.scrollHeight :
    scroll + (anchor ? anchor.getBoundingClientRect().top - previousTop : 0);
}
