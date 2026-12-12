'use strict';

let remotePlayer = null;
let playerWindowMaximized = false;
let directoryLayoutSequence = 0;
let pendingDirectoryLayout;
const playerPanes = [['directory', '课程目录'], ['details', '课程详情'], ['materials', '小节资料'], ['notes', '学习笔记']];
const noteKinds = { key: '重点', question: '疑点' };

function remoteMessage(type, values = {}) {
  if (remotePlayer) bridge.postMessage({ type, token: remotePlayer.token, ...values });
}

function startRemote(course, lesson, { revealChapter = false, reconnects = 0, autoplay = true } = {}) {
  const previous = remotePlayer;
  const sameCourse = previous?.course.id === course.id;
  const sameLesson = sameCourse && previous.lesson.id === lesson.id;
  if (previous) {
    clearTimeout(previous.reconnectTimer);
    rememberRemoteChapterScroll();
    saveRemoteProgress();
  }
  const live = lesson.kind === 'live' && ['upcoming', 'live'].includes(status(lesson).code);
  const fullscreen = sameCourse && previous.fullscreen;
  const resumePosition = live ? null : data.progress[lesson.id]?.position ?? null;
  remotePlayer = { token: crypto.randomUUID(), course, lesson, live, fullscreen, state: 'loading',
    resumePosition, reconnects, playIntent: autoplay,
    infoState: 'loading', materialsState: 'idle', lastWrite: Date.now(),
    chapterScroll: sameCourse ? previous.chapterScroll : 0,
    chapterQuery: sameCourse ? previous.chapterQuery : '',
    chapterSearchReturn: sameCourse ? previous.chapterSearchReturn : undefined,
    pane: sameLesson && (live || previous.pane !== 'chat') ? previous.pane : 'directory',
    paneBeforeChat: sameLesson ? previous.paneBeforeChat : 'directory',
    chat: sameLesson ? previous.chat : null,
    noteDraft: sameLesson ? previous.readNoteDraft?.() : null,
    directoryHidden: sameCourse && previous.directoryHidden,
    windowedSize: fullscreen ? previous.windowedSize : null,
    revealChapter: !sameCourse || revealChapter };
  document.body.classList.toggle('remote-fullscreen', fullscreen);
  go('remote-player', course.id, lesson.id);
  remoteMessage('open-player', {
    url: playbackUrl(lesson), live, replay: lesson.kind === 'live' && !live,
    position: resumePosition, autoplay,
    ...playbackSettings(), fullscreen, fullscreenChat: data.fullscreenLiveChat === true,
    markup: fullscreen ? fullscreenMarkup() : ''
  });
  if (remotePlayer.pane === 'materials') requestRemoteMaterials();
  requestAnimationFrame(reportRemoteBounds);
}

function saveRemoteProgress() {
  const { media, lesson, pendingSeek } = remotePlayer;
  const cursor = pendingSeek || (media?.canSeek && !media.resumePending ? media : null);
  if (!remotePlayer.live && cursor?.duration > 0 && cursor.position >= 0 && cursor.position <= cursor.duration && (pendingSeek || cursor.position > 0.25)) {
    remember(lesson.id, { position: cursor.position, duration: cursor.duration });
  }
}

function closeRemote() {
  if (!remotePlayer) return;
  clearTimeout(remotePlayer.reconnectTimer);
  saveRemoteProgress();
  remoteMessage('player-close');
  remotePlayer = null;
  document.body.classList.remove('remote-fullscreen');
}

function playerControl(title, command, glyph, activeGlyph) {
  const shortcut = { toggle: 'Space', fullscreen: 'Enter' }[command];
  return `<button type="button" class="screen-tool" data-screen-command="${command}" title="${title}" aria-label="${title}"${shortcut ? ` aria-keyshortcuts="${shortcut}"` : ''}${command === 'mute' ? ' data-player-setting' : ''}>
    <span data-default-glyph>${icon(glyph)}</span>${activeGlyph ? `<span data-active-glyph>${icon(activeGlyph)}</span>` : ''}</button>`;
}

function playbackBackButton(courseLabel) {
  const labels = { home: '返回首页', live: '返回直播课表', history: '返回观看记录' };
  const label = labels[playbackOrigin?.view] || courseLabel;
  return `<button type="button" class="screen-back" data-action="exit-player">${icon('back')}<span>${label}</span></button>`;
}

function nextRemoteLesson() {
  const { course, lesson } = remotePlayer;
  return nextCourseLesson(course, lesson);
}

function directoryButton(action, hidden = false) {
  const label = hidden ? '展开目录' : '收起目录';
  return `<button type="button" class="screen-tool" data-action="${action}" aria-label="${label}" title="${label}" aria-expanded="${!hidden}">${icon('playerList')}</button>`;
}

function playbackControlsMarkup({ live, hasNext = false, fullscreen = false, directory = '' }) {
  return `<div class="screen-controls">
    <div class="screen-timeline">
      <input type="range" class="screen-seek" id="screen-seek" aria-label="播放进度" min="0" max="1" step=".1" value="0" data-player-setting disabled>
      <span class="screen-time" id="screen-time"><span data-time-elapsed>${live ? '直播' : '00:00'}</span><span data-time-suffix>${live ? '' : ' / 00:00'}</span></span>
    </div>
    <div class="screen-toolrow">
      <div class="screen-toolset screen-transport">
        ${playerControl('后退 10 秒', 'back', 'playerSkipBack')}
        ${playerControl('播放', 'toggle', 'playerPlay', 'playerPause')}
        ${playerControl('前进 10 秒', 'forward', 'playerSkipForward')}
        ${hasNext ? playerControl('下一节', 'next', 'playerNext') : ''}
      </div>
      <div class="screen-toolset">
        <div class="screen-toolset screen-audio">
          ${playerControl('静音', 'mute', 'playerSound', 'playerMute')}
          <input type="range" class="screen-volume" id="screen-volume" min="0" max="1" step=".05" value="1" aria-label="音量" data-player-setting disabled>
        </div>
        <div class="screen-toolset screen-settings">
          <select id="screen-speed" class="screen-speed" aria-label="播放倍速" data-player-setting data-player-picker disabled></select>
          <select id="screen-quality" class="screen-quality" aria-label="清晰度" data-player-setting data-player-picker hidden></select>
        </div>
        <div class="screen-toolset screen-window-tools">
          ${fullscreen && live ? playerControl('全屏显示聊天', 'fullscreen-chat', 'playerChat') : ''}
          ${fullscreen ? playerControl('退出全屏', 'fullscreen', 'playerContract') : playerControl('全屏', 'fullscreen', 'playerExpand', 'playerContract')}
          ${directory}
        </div>
      </div>
    </div>
  </div>`;
}

function isFullscreenChatPosition({ x, y } = {}) {
  return [x, y].every(value => Number.isFinite(value) && value >= 0 && value <= 1);
}

function fullscreenMarkup() {
  const template = document.createElement('template');
  const dimension = (axis, value, minimum) => Number.isInteger(value) && value >= minimum && value <= 8192
    ? `--fullscreen-chat-${axis}:${value}px;` : '';
  const size = dimension('width', data.fullscreenLiveChatWidth, 220) + dimension('height', data.fullscreenLiveChatHeight, 160);
  const position = data.fullscreenLiveChatPosition;
  const chatPosition = position && isFullscreenChatPosition(position)
    ? ` data-position-x="${position.x}" data-position-y="${position.y}"` : '';
  const savedTransparency = data.fullscreenLiveChatTransparency;
  const transparency = Number.isInteger(savedTransparency) && savedTransparency >= 0 && savedTransparency <= 100
    ? savedTransparency : 34;
  template.innerHTML = playbackControlsMarkup({ live: remotePlayer.live, hasNext: Boolean(nextRemoteLesson()), fullscreen: true }) +
    (remotePlayer.live ? `<section class="fullscreen-live-chat" aria-label="直播聊天"${size ? ` style="${size}"` : ''}${chatPosition} hidden>
      <div class="fullscreen-chat-resize" data-chat-resize="width" role="separator" tabindex="0" aria-orientation="vertical"
           aria-label="调整聊天室宽度" title="拖动调整聊天室宽度"></div>
      <div class="fullscreen-chat-resize" data-chat-resize="height" role="separator" tabindex="0" aria-orientation="horizontal"
           aria-label="调整聊天室高度" title="拖动调整聊天室高度"></div>
      <div class="fullscreen-chat-resize" data-chat-resize="both" role="group" tabindex="0"
           aria-label="调整聊天室大小" title="拖动同时调整聊天室宽度和高度"></div>
      <div class="fullscreen-chat-toolbar">
        <button type="button" class="fullscreen-chat-move" aria-label="移动聊天室位置"
                title="拖动或使用方向键移动聊天室">${icon('playerChat')}<span>直播聊天</span><span class="fullscreen-chat-grip" aria-hidden="true"></span></button>
        <button type="button" class="fullscreen-chat-appearance" aria-label="调整背景透明度" title="调整背景透明度"
                aria-controls="fullscreen-chat-settings" aria-expanded="false">${icon('playerTransparency')}</button>
      </div>
      <div id="fullscreen-chat-settings" class="fullscreen-chat-settings" hidden>
        <label for="fullscreen-chat-transparency">背景透明度</label>
        <input id="fullscreen-chat-transparency" type="range" min="0" max="100" step="1" value="${transparency}">
        <output for="fullscreen-chat-transparency">${transparency}%</output>
      </div>
      ${liveChatMessagesMarkup()}${liveChatComposerMarkup()}</section>` : '') +
    fullscreenDirectoryMarkup(remotePlayer.course, remotePlayer.lesson, remotePlayer.course.lessons, true);
  applyIcons(template.content);
  return template.innerHTML;
}

function remoteChapterCaption(lesson, current = status(lesson)) {
  return [lessonCaption(lesson, current), lesson.chapter].filter(Boolean).join(' · ');
}

function refreshRemoteReplay(lesson) {
  const chapter = [...document.querySelectorAll('.screen-chapter')].find(node => node.dataset.id === lesson.id);
  if (chapter) chapter.querySelector('small').textContent = remoteChapterCaption(lesson);
  if (lesson.id === remotePlayer.lesson.id) {
    const caption = document.querySelector('.screen-titles p');
    caption.textContent = `${lessonCaption(lesson)} · ${remotePlayer.course.title}`;
    caption.title = caption.textContent;
  }
}

function playerTitle(course, lesson) {
  const caption = escape(`${lessonCaption(lesson)} · ${course.title}`);
  const title = escape(lesson.title);
  return `<div class="screen-titles"><h1 title="${title}">${title}</h1><p title="${caption}">${caption}</p></div>`;
}

function playerHeader(course, lesson, back, extra) {
  const windowButton = (command, label, glyph, activeGlyph = '') => `<button type="button" data-window-command="${command}"
    aria-label="${label}" title="${label}">${icon(glyph)}${activeGlyph ? icon(activeGlyph) : ''}</button>`;
  return `<header class="screen-top">
    ${back}${playerTitle(course, lesson)}${extra}
    ${bridge ? `<div class="screen-window-actions">
      ${windowButton('minimize', '最小化', 'windowMinimize')}
      ${windowButton('maximize', playerWindowMaximized ? '还原窗口' : '最大化', 'windowMaximize', 'windowRestore')}
      ${windowButton('close', '关闭窗口', 'close')}
    </div>` : ''}
  </header>`;
}

function playerWindowCommand(command) {
  bridge?.postMessage({ type: 'player-window-command', command });
}

function bindPlayerHeader() {
  return bindPointerGestures(document.querySelector('.screen-top'), event => !event.target.closest('button'),
    () => playerWindowCommand('maximize'), requestPlayerDrag);
}

function playerChapters(course, items, lesson, embedded = false) {
  return items.map((item, index) => {
    const active = item.id === lesson.id;
    const current = status(item);
    const target = embedded ? `data-chapter-index="${index}"` :
      `data-action="select-chapter" data-course="${escape(course.id)}" data-id="${escape(item.id)}"`;
    return `<button type="button" class="screen-chapter" ${target}
      ${active ? ' aria-current="true"' : ''}${current.enabled ? '' : ' disabled'}>
      ${icon(item.kind === 'live' ? 'playerLive' : 'playerRecording')}
      <span><strong>${escape(item.title)}</strong><small>${escape(remoteChapterCaption(item, current))}</small></span>
    </button>`;
  }).join('');
}

function fullscreenDirectoryMarkup(course, lesson, ordered, embedded = false) {
  const items = ordered.length ? ordered : [lesson];
  return `<aside class="fullscreen-directory" aria-label="课程目录" hidden>
    <h2>课程目录</h2><div class="screen-chapters">${playerChapters(course, items, lesson, embedded)}</div>
  </aside>`;
}

function chapterSearch(query = '') {
  return `<div class="screen-chapter-search">
    <input type="search" aria-label="搜索课节" placeholder="搜索课节…" value="${escape(query)}" maxlength="120">
    <p role="status" hidden>未找到匹配的课节</p></div>`;
}

function bindChapterSearch(sidebar, state = {}) {
  const box = sidebar.querySelector('.screen-chapter-search');
  const input = box.querySelector('input');
  const list = sidebar.querySelector('.screen-chapters');
  const rows = [...list.querySelectorAll('.screen-chapter')].map(row =>
    [row, row.querySelector('strong').textContent.normalize('NFKC').toLocaleLowerCase()]);
  const filter = () => {
    const query = input.value.trim().normalize('NFKC').toLocaleLowerCase();
    const wasFiltering = state.chapterSearchReturn !== undefined;
    if (query && !wasFiltering) state.chapterSearchReturn = list.scrollTop;
    let match = false;
    for (const [row, title] of rows) {
      row.hidden = !title.includes(query);
      match ||= !row.hidden;
    }
    if (query) list.scrollTop = 0;
    else if (wasFiltering) {
      list.scrollTop = state.chapterSearchReturn;
      state.chapterSearchReturn = undefined;
    }
    box.querySelector('[role="status"]').hidden = !query || match;
    state.chapterQuery = input.value;
  };
  input.addEventListener('input', filter);
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    list.querySelector('.screen-chapter:not([hidden]):enabled')?.focus();
  });
  if (input.value) filter();
}

function remotePage() {
  const { course, lesson, directoryHidden, live, pane } = remotePlayer;
  const ordered = course.lessons.length ? course.lessons : [lesson];
  const chatIcon = live ? `<button type="button" class="screen-tool screen-chat-toggle" data-action="live-chat-pane"
    aria-controls="screen-pane-chat" aria-expanded="${!directoryHidden && pane === 'chat'}" aria-label="直播聊天" title="直播聊天">${icon('playerChat')}</button>` : '';
  return `<div class="screen-view">
    ${playerHeader(course, lesson,
      playbackBackButton('返回课程'),
      chatIcon + `<button class="screen-tool original" data-action="original-player" title="在客户端打开原课节页">${icon('external')}<span>原课节页</span></button>`)}
    <div class="screen-body">
      <section class="screen-stage" aria-label="课程播放器">
        <div id="remote-video" class="screen-video">
          <div id="remote-placeholder" class="screen-placeholder">
            <span class="screen-placeholder-icon">${icon('video')}</span>
            <strong id="remote-status" role="status">正在打开课节…</strong>
            <div id="remote-recovery" class="screen-recovery" hidden>
              <button class="screen-back" data-screen-command="retry">重试</button>
              <button class="screen-back" data-action="player-login" hidden>登录知乎</button>
              <button class="screen-back" data-action="original-player">打开原课节页</button>
            </div>
          </div>
        </div>
        ${playbackControlsMarkup({ live, hasNext: Boolean(nextRemoteLesson()), directory: directoryButton('toggle-remote-list', directoryHidden) })}
      </section>
      <aside id="remote-list" class="screen-directory" aria-label="课程目录"${directoryHidden ? ' hidden' : ''}>
        <nav class="screen-pane-tabs" aria-label="播放侧栏">
          ${playerPanes.map(([id, label]) => `<button type="button" data-player-pane="${id}" aria-pressed="${id === pane}">${label}</button>`).join('')}
        </nav>
        ${live ? `<section id="screen-pane-chat" class="screen-pane screen-chat-pane" aria-label="直播聊天"${pane === 'chat' ? '' : ' hidden'}>
          <label class="screen-chat-toolbar"><input id="fullscreen-live-chat" type="checkbox"${data.fullscreenLiveChat === true ? ' checked' : ''}>全屏显示聊天</label>
          ${liveChatMessagesMarkup()}
          ${liveChatComposerMarkup()}
        </section>` : ''}
        ${chapterSearch(remotePlayer.chapterQuery)}
        <div id="screen-pane-directory" class="screen-chapters" aria-label="${ordered.length} 节课"${pane === 'directory' ? '' : ' hidden'}>${playerChapters(course, ordered, lesson)}</div>
        <section id="screen-pane-details" class="screen-pane" aria-label="课程详情"${pane === 'details' ? '' : ' hidden'}></section>
        <section id="screen-pane-materials" class="screen-pane" aria-label="小节资料"${pane === 'materials' ? '' : ' hidden'}></section>
        <section id="screen-pane-notes" class="screen-pane" aria-label="学习笔记"${pane === 'notes' ? '' : ' hidden'}>
          <div class="screen-note-filters" role="group" aria-label="筛选笔记">
            <button type="button" data-note-filter="all" aria-pressed="true">全部</button>
            <button type="button" data-note-filter="key" aria-pressed="false">重点</button>
            <button type="button" data-note-filter="question" aria-pressed="false">疑点</button>
          </div>
          <form class="screen-note-form">
            <label class="sr-only" for="screen-note-text">笔记内容</label>
            <textarea id="screen-note-text" rows="3" maxlength="3000" placeholder="写下这节课的要点…"></textarea>
            <div><span class="screen-note-position"></span><button type="button" class="screen-note-cancel" hidden>取消</button>
              <button type="submit" class="screen-back screen-note-save">保存笔记</button></div>
          </form>
          <div class="screen-note-list"></div>
        </section>
      </aside>
    </div>
  </div>`;
}

function materialSize(size) {
  if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) return '';
  if (size < 1024) return `${size} B`;
  const megabytes = size >= 1024 * 1024;
  return `${Number((size / (megabytes ? 1024 * 1024 : 1024)).toPrecision(3))} ${megabytes ? 'MB' : 'KB'}`;
}

function renderRemoteInfo() {
  const { course, info, infoState } = remotePlayer;
  const details = mergeCourseInfo(course.detail, info?.detail);
  const introduction = [details.keypoint, details.introduction].filter((value, index, values) => value && values.indexOf(value) === index);
  const images = (details.introImages || []).map(url => imageMarkup(url, 'course-intro-image')).join('');
  const supplement = courseSupplement(details);
  const pane = document.querySelector('#screen-pane-details');
  const expanded = pane.querySelector('.course-supplement')?.open;
  pane.innerHTML = `<div class="screen-details">${introduction.length || images ?
    `<section><h3>内容介绍</h3>${introduction.map(value => `<p>${escape(value)}</p>`).join('')}${images}</section>` : ''}${supplement}</div>` +
    (introduction.length || images || supplement ? '' : `<p class="screen-pane-message">${infoState === 'loading' ? '正在读取课程详情…' : '当前课程暂无已读取的详情。'}</p>`);
  const extra = pane.querySelector('.course-supplement');
  if (extra && expanded) extra.open = true;
}

function renderRemoteMaterials() {
  const materials = document.querySelector('#screen-pane-materials');
  const { materialsState, files = [] } = remotePlayer;
  if (!files.length) {
    const message = { idle: '', loading: '正在读取小节资料…', empty: '本小节没有资料。', unavailable: '暂未读取到小节资料。' }[materialsState];
    materials.innerHTML = `<p class="screen-pane-message" role="status">${message || ''}</p>` +
      (materialsState === 'unavailable' ? '<button type="button" class="screen-back screen-material-retry" data-material-retry>重试</button>' : '');
    return;
  }
  materials.innerHTML = files.map(file => {
    const size = file.sizeLabel || materialSize(file.size);
    return `<article class="screen-material">
    <span class="screen-material-type" aria-hidden="true">${escape(/\.([a-z\d]{1,7})$/i.exec(file.name)?.[1].toUpperCase() || '资料')}</span>
    <div><strong>${escape(file.name)}</strong>${size ? `<small>${escape(size)}</small>` : ''}</div>
    <button type="button" class="screen-back" data-material="${escape(file.id)}" ${file.downloadable ? '' : 'disabled'}>下载</button>
    </article>`;
  }).join('') + (files.every(file => file.downloadable) ? '' : '<p class="screen-pane-message">部分资料的下载权限由知乎课程决定。</p>');
}

function remoteLessonMaterials(message) {
  if (!remotePlayer || message.token !== remotePlayer.token) return;
  remotePlayer.materialsState = message.state;
  remotePlayer.files = Array.isArray(message.info?.files) ? message.info.files : [];
  renderRemoteMaterials();
}

function requestRemoteMaterials() {
  if (!['idle', 'unavailable'].includes(remotePlayer.materialsState)) return;
  remotePlayer.materialsState = 'loading';
  renderRemoteMaterials();
  remoteMessage('player-materials');
}

function remoteLessonInfo(message) {
  if (!remotePlayer || message.token !== remotePlayer.token) return;
  remotePlayer.infoState = message.state;
  remotePlayer.info = message.info;
  if (message.info?.detail && remotePlayer.course.synced) {
    const course = remotePlayer.course;
    const detail = mergeCourseInfo(course.detail, message.info.detail);
    if (JSON.stringify(course.detail) !== JSON.stringify(detail)) { course.detail = detail; persist(); }
  }
  renderRemoteInfo();
}

function setupRemoteNotes(panel) {
  const key = `${remotePlayer.course.id}/${remotePlayer.lesson.id}`;
  const form = panel.querySelector('form');
  const field = panel.querySelector('textarea');
  const list = panel.querySelector('.screen-note-list');
  const marker = panel.querySelector('.screen-note-position');
  const cancel = panel.querySelector('.screen-note-cancel');
  const save = panel.querySelector('.screen-note-save');
  const notes = () => Array.isArray(data.notes?.[key]) ? data.notes[key] : [];
  let editing = null;
  let timestamp = null;
  let deleteId = null;
  let filter = 'all';
  const draft = remotePlayer.noteDraft;
  remotePlayer.noteDraft = null;
  remotePlayer.readNoteDraft = () => ({
    id: editing, time: timestamp, text: field.value, filter,
    selection: field === document.activeElement ? [field.selectionStart, field.selectionEnd, field.selectionDirection] : null
  });

  function selectFilter(selected) {
    filter = selected;
    for (const button of panel.querySelectorAll('[data-note-filter]'))
      button.setAttribute('aria-pressed', String(button.dataset.noteFilter === selected));
    drawList();
  }

  function drawList() {
    list.innerHTML = notes().filter(note => filter === 'all' || note.kind === filter).map(note => `<article class="screen-note" data-note-id="${escape(note.id)}">
      <header>${Object.hasOwn(noteKinds, note.kind) ? `<span class="screen-note-kind ${note.kind}">${noteKinds[note.kind]}</span>` : ''}
      ${Number.isFinite(note.time) ? `<button type="button" class="note-time" data-note-action="seek" title="跳到笔记位置">${position(note.time)}</button>` : ''}</header>
      ${noteThumbnail(note.frame) ? `<button type="button" class="screen-note-frame" data-note-action="seek" aria-label="跳到 ${position(note.time)}"><img src="${note.frame}" alt=""></button>` : ''}
      ${note.text ? `<p>${escape(note.text)}</p>` : ''}<footer>${note.id === deleteId ?
        '<button type="button" data-note-action="confirm-delete">确认删除</button><button type="button" data-note-action="cancel-delete">取消</button>' :
        '<button type="button" data-note-action="edit">编辑</button><button type="button" data-note-action="delete">删除</button>'}</footer>
      </article>`).join('') || `<p class="screen-pane-message">${filter === 'all' ? '这节课还没有笔记。' : `暂无${noteKinds[filter]}笔记。`}</p>`;
  }

  function changeEditor(note) {
    editing = note?.id ?? null;
    timestamp = note?.time ?? null;
    field.value = note?.text || '';
    marker.textContent = Number.isFinite(timestamp) ? `记录位置 ${position(timestamp)}` : '';
    save.textContent = editing ? '保存修改' : '保存笔记';
    cancel.hidden = !editing;
  }

  function storeNotes(next) {
    const previous = data.notes;
    data.notes = { ...previous, [key]: next };
    if (persist()) return true;
    data.notes = previous;
    return false;
  }

  remotePlayer.markNote = (kind, time, frame) => {
    const player = remotePlayer;
    if (!Object.hasOwn(noteKinds, kind) || !Number.isFinite(time) || time < 0) return;
    const note = { id: crypto.randomUUID(), kind, time, text: '', frame: noteThumbnail(frame) ? frame : '' };
    if (!storeNotes([note, ...notes()])) return;
    const sidebar = document.querySelector('#remote-list');
    if (!player.fullscreen && sidebar.hidden) toggleRemoteList(document.querySelector('[data-action="toggle-remote-list"]'));
    selectRemotePane('notes');
    selectFilter('all');
  };

  panel.querySelector('.screen-note-filters').addEventListener('click', event => {
    const selected = event.target.closest('[data-note-filter]')?.dataset.noteFilter;
    if (selected) selectFilter(selected);
  });

  field.addEventListener('input', () => {
    if (editing || timestamp !== null || !field.value.trim() || !remotePlayer.media?.canSeek) return;
    timestamp = remotePlayer.media.position;
    marker.textContent = `记录位置 ${position(timestamp)}`;
  });
  cancel.addEventListener('click', () => changeEditor(null));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = field.value.trim();
    if (!text && !notes().some(note => note.id === editing && note.kind)) { field.focus(); return; }
    const current = notes();
    const next = editing ? current.map(note => note.id === editing ? { ...note, text } : note) :
      [{ id: crypto.randomUUID(), text, time: timestamp }, ...current];
    if (storeNotes(next)) { changeEditor(null); drawList(); }
  });
  list.addEventListener('click', event => {
    const command = event.target.closest('[data-note-action]')?.dataset.noteAction;
    const note = notes().find(item => item.id === event.target.closest('[data-note-id]')?.dataset.noteId);
    if (!command || !note) return;
    if (command === 'seek') {
      if (remotePlayer.media?.canSeek) sendRemoteControl('seek', note.time);
      else toast('视频加载完毕后可跳到笔记位置。');
    } else if (command === 'edit') {
      changeEditor(note);
      field.focus();
    } else if (command === 'confirm-delete') {
      if (storeNotes(notes().filter(item => item.id !== note.id))) {
        if (editing === note.id) changeEditor(null);
        deleteId = null;
        drawList();
      }
    } else {
      deleteId = command === 'delete' ? note.id : null;
      drawList();
    }
  });
  if (draft) {
    changeEditor(draft);
    selectFilter(draft.filter);
    if (draft.selection && !panel.hidden && !remotePlayer.fullscreen && !remotePlayer.directoryHidden) {
      field.focus({ preventScroll: true });
      field.setSelectionRange(...draft.selection);
    }
  } else drawList();
}

function noteThumbnail(value) {
  return typeof value === 'string' && value.length <= 48000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

function reportRemoteBounds() {
  const box = document.querySelector('#remote-video')?.getBoundingClientRect();
  if (!box || !remotePlayer || remotePlayer.fullscreen) return;
  const scale = devicePixelRatio || 1;
  remoteMessage('player-layout', { x: box.x * scale, y: box.y * scale, width: box.width * scale, height: box.height * scale,
    viewportWidth: innerWidth * scale, viewportHeight: innerHeight * scale });
}

function rememberRemoteChapterScroll() {
  const list = document.querySelector('#screen-pane-directory');
  if (list?.clientHeight) remotePlayer.chapterScroll = list.scrollTop;
}

function restoreRemoteChapterScroll() {
  const list = document.querySelector('#screen-pane-directory');
  const size = remotePlayer.windowedSize;
  if (size && (innerWidth !== size.width || innerHeight !== size.height)) return;
  if (!list?.clientHeight) return;
  remotePlayer.windowedSize = null;
  list.scrollTop = remotePlayer.chapterScroll;
  if (remotePlayer.revealChapter) {
    list.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
    remotePlayer.revealChapter = false;
    remotePlayer.chapterScroll = list.scrollTop;
  }
}

function selectRemotePane(name) {
  rememberRemoteChapterScroll();
  remotePlayer.pane = name;
  const sidebar = document.querySelector('#remote-list');
  for (const tab of sidebar.querySelectorAll('[data-player-pane]')) {
    const active = tab.dataset.playerPane === name;
    tab.setAttribute('aria-pressed', String(active));
    sidebar.querySelector(`#screen-pane-${tab.dataset.playerPane}`).hidden = !active;
  }
  sidebar.querySelector('.screen-chapter-search').hidden = name !== 'directory';
  if (name === 'directory') restoreRemoteChapterScroll();
  const chat = sidebar.querySelector('#screen-pane-chat');
  if (chat) {
    chat.hidden = name !== 'chat';
    updateChatToggle();
    if (!chat.hidden) {
      const messages = chat.querySelector('.live-chat-messages');
      messages.scrollTop = messages.scrollHeight;
    }
  }
}

function updateChatToggle() {
  const expanded = remotePlayer.pane === 'chat' && !remotePlayer.directoryHidden;
  document.querySelector('[data-action="live-chat-pane"]')?.setAttribute('aria-expanded', String(expanded));
}

function toggleRemoteChat() {
  if (!remotePlayer?.live) return;
  const directoryToggle = document.querySelector('[data-action="toggle-remote-list"]');
  if (remotePlayer.directoryHidden) {
    if (directoryToggle.disabled) return;
    toggleRemoteList(directoryToggle);
  } else if (remotePlayer.pane === 'chat') {
    selectRemotePane(remotePlayer.paneBeforeChat);
    return;
  }
  if (remotePlayer.pane !== 'chat') remotePlayer.paneBeforeChat = remotePlayer.pane;
  selectRemotePane('chat');
}

function remoteLiveChat(message) {
  if (!remotePlayer?.live || message.token !== remotePlayer.token) return;
  remotePlayer.chat = message.chat;
  remotePlayer.chatComposer?.update(remotePlayer.chat);
}

function setFullscreenLiveChat(enabled) {
  data.fullscreenLiveChat = enabled;
  persist();
  const checkbox = document.querySelector('#fullscreen-live-chat');
  if (checkbox) checkbox.checked = enabled;
  remoteMessage('player-command', { command: 'fullscreen-chat', value: enabled ? 1 : 0 });
}

function setupRemote() {
  const region = document.querySelector('#remote-video');
  const controls = document.querySelector('.screen-controls');
  bindPlaybackSettings(controls);
  const cleanupPickers = bindRemotePickerLayout(controls);
  const sidebar = document.querySelector('#remote-list');
  const chatSetting = sidebar.querySelector('#fullscreen-live-chat');
  if (chatSetting) {
    chatSetting.addEventListener('change', () => setFullscreenLiveChat(chatSetting.checked));
    remotePlayer.chatComposer = bindLiveChatComposer(chatSetting.closest('section'),
      values => remoteMessage('player-chat-send', values), () => remoteMessage('player-chat-history'));
    remotePlayer.chatComposer.update(remotePlayer.chat);
  }
  bindChapterSearch(sidebar, remotePlayer);
  sidebar.querySelector('.screen-chapter-search').hidden = remotePlayer.pane !== 'directory';
  sidebar.addEventListener('click', event => {
    const name = event.target.closest('[data-player-pane]')?.dataset.playerPane;
    if (name) selectRemotePane(name);
    if (name === 'materials' || event.target.closest('[data-material-retry]')) requestRemoteMaterials();
    const material = event.target.closest('[data-material]');
    if (material && !material.disabled) remoteMessage('player-material', { file: material.dataset.material });
  });
  renderRemoteInfo();
  renderRemoteMaterials();
  setupRemoteNotes(sidebar.querySelector('#screen-pane-notes'));
  const resize = () => {
    if (!remotePlayer.fullscreen && remotePlayer.windowedSize) restoreRemoteChapterScroll();
    reportRemoteBounds();
  };
  const resized = new ResizeObserver(resize);
  resized.observe(region);
  window.addEventListener('resize', resize);
  const seek = document.querySelector('#screen-seek');
  const volume = document.querySelector('#screen-volume');
  volume.addEventListener('input', () => sendRemoteControl('volume', Number(volume.value)));
  for (const slider of [seek, volume]) {
    slider.addEventListener('input', () => paintPlayerRange(slider));
    slider.addEventListener('pointerdown', () => { remotePlayer.dragging = true; });
    for (const event of ['pointerup', 'pointercancel', 'blur']) slider.addEventListener(event, () => {
      if (remotePlayer) remotePlayer.dragging = false;
    });
  }
  const pointer = () => {
    if (remotePlayer) remotePlayer.keyboardNavigation = false;
  };
  document.addEventListener('pointerdown', pointer, { passive: true });
  const removeHeaderGestures = bindPlayerHeader();
  const removeVideoGestures = bindPointerGestures(region, event => event.target === region &&
    (remotePlayer?.media?.canToggle ?? remotePlayer?.media?.controls), () => sendRemoteControl('toggle'), requestPlayerDrag,
    event => event.target === region);
  const removeWheel = bindVideoWheel(region, event => event.target === region, adjustRemoteVolume);
  restoreRemoteChapterScroll();
  updateRemoteControls();
  playerCleanup = () => {
    removeVideoGestures();
    removeHeaderGestures();
    removeWheel();
    cleanupPickers();
    resized.disconnect();
    window.removeEventListener('resize', resize);
    document.removeEventListener('pointerdown', pointer);
  };
}

function bindRemotePickerLayout(controls) {
  if (!CSS.supports('appearance: base-select') || !CSS.supports('selector(select:open)')) return () => {};
  const token = remotePlayer.token;
  let frame;
  let last = '';
  const send = box => {
    const signature = box ? JSON.stringify(box) : '';
    if (signature === last) return;
    last = signature;
    bridge.postMessage({ type: 'player-settings-menu', token, ...box });
  };
  const sample = () => {
    frame = null;
    const menu = controls.querySelector('[data-player-picker]:open');
    if (!menu || !remotePlayer || remotePlayer.token !== token || remotePlayer.fullscreen) { send(null); return; }
    const anchor = menu.getBoundingClientRect();
    const rows = [...menu.options].map(option => option.getBoundingClientRect());
    if (rows.length && anchor.width > 0) {
      const height = Math.min(rows.reduce((total, row) => total + row.height, 0), 280, innerHeight / 2, anchor.top);
      const scale = devicePixelRatio || 1;
      const left = Math.floor(anchor.left * scale);
      const top = Math.floor((anchor.top - height) * scale);
      send({ x: left, y: top, width: Math.ceil(anchor.right * scale) - left, height: Math.ceil(anchor.top * scale) - top });
    }
    frame = requestAnimationFrame(sample);
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(sample); };
  controls.addEventListener('click', schedule, true);
  controls.addEventListener('keydown', schedule, true);
  return () => {
    cancelAnimationFrame(frame);
    controls.removeEventListener('click', schedule, true);
    controls.removeEventListener('keydown', schedule, true);
    send(null);
  };
}

function toggleRemoteList(button) {
  if (button.disabled) return;
  const panel = document.querySelector('#remote-list');
  rememberRemoteChapterScroll();
  setPlayerDirectory(button, panel);
  remotePlayer.directoryHidden = panel.hidden;
  updateChatToggle();
  if (!panel.hidden) restoreRemoteChapterScroll();
  requestAnimationFrame(reportRemoteBounds);
}

function requestPlayerDrag() {
  bridge?.postMessage({ type: 'player-window-drag' });
}

function setPlayerDirectory(button, panel) {
  const width = parseFloat(getComputedStyle(panel).getPropertyValue('--directory-width'));
  if (!panel.hidden && bridge) {
    const stage = panel.previousElementSibling;
    document.body.style.setProperty('--locked-stage-width', `${stage.getBoundingClientRect().width}px`);
  }
  panel.hidden = !panel.hidden;
  updateDirectoryButton(button, panel.hidden);
  if (!bridge) {
    document.body.style.setProperty('--directory-reserve', panel.hidden ? `${width}px` : '0px');
    return;
  }
  button.disabled = true;
  const pending = pendingDirectoryLayout = { number: ++directoryLayoutSequence, button };
  bridge.postMessage({ type: 'player-directory', hidden: panel.hidden, width: width * devicePixelRatio, request: pending.number });
  pending.timeout = setTimeout(() => {
    if (pendingDirectoryLayout === pending) finishDirectoryLayout(true);
  }, 650);
}

function applyDirectoryLayout(layout) {
  document.body.style.setProperty('--directory-reserve', `${layout.reserve / devicePixelRatio}px`);
}

function finishDirectoryLayout(force = false) {
  const pending = pendingDirectoryLayout;
  if (!pending || (!force && (!pending.layout ||
      Math.abs(innerWidth * devicePixelRatio - pending.layout.viewportWidth) > 2))) return;
  clearTimeout(pending.timeout);
  pendingDirectoryLayout = null;
  if (pending.layout) applyDirectoryLayout(pending.layout);
  document.body.style.removeProperty('--locked-stage-width');
  pending.button.disabled = false;
  requestAnimationFrame(reportRemoteBounds);
}

function receiveDirectoryLayout(layout) {
  playerWindowMaximized = Boolean(layout.maximized);
  const maximize = document.querySelector('[data-window-command="maximize"]');
  if (maximize) {
    maximize.title = playerWindowMaximized ? '还原窗口' : '最大化';
    maximize.setAttribute('aria-label', maximize.title);
  }
  if (pendingDirectoryLayout) {
    if (layout.request !== pendingDirectoryLayout.number) return;
    pendingDirectoryLayout.layout = layout;
    finishDirectoryLayout();
  } else if (layout.request === 0) applyDirectoryLayout(layout);
}

window.addEventListener('resize', () => finishDirectoryLayout());

function adjustRemoteVolume(steps) {
  sendRemoteControl('volume', steppedVolume(playbackSettings().volume, steps));
}

function fullscreenRemote(enabled) {
  if (!remotePlayer) return;
  rememberRemoteChapterScroll();
  if (enabled) remotePlayer.windowedSize = { width: innerWidth, height: innerHeight };
  remotePlayer.fullscreen = enabled;
  document.body.classList.toggle('remote-fullscreen', enabled);
  if (!enabled) {
    const player = remotePlayer;
    restoreRemoteChapterScroll();
    if (player.windowedSize) setTimeout(() => {
      if (remotePlayer !== player || player.fullscreen || !player.windowedSize) return;
      // The restored window can have different dimensions after a display change.
      player.windowedSize = null;
      restoreRemoteChapterScroll();
    }, 450);
  }
  remoteMessage('player-command', { command: 'fullscreen', value: enabled ? 1 : 0, markup: enabled ? fullscreenMarkup() : '' });
  updateRemoteControls();
  requestAnimationFrame(reportRemoteBounds);
}

function sendRemoteControl(command, value = 0) {
  if (!remotePlayer) return;
  if (command === 'fullscreen-chat' && remotePlayer.live) return setFullscreenLiveChat(data.fullscreenLiveChat !== true);
  if (command === 'fullscreen') return fullscreenRemote(!remotePlayer.fullscreen);
  if (command === 'next') {
    const next = nextRemoteLesson();
    if (next) watch(remotePlayer.course, next, { revealChapter: true });
    return;
  }
  if (command === 'retry') {
    startRemote(remotePlayer.course, remotePlayer.lesson, { autoplay: remotePlayer.playIntent });
    return;
  }
  if (command === 'back' || command === 'forward') {
    value = command === 'back' ? -10 : 10;
    command = 'skip';
  }
  const media = remotePlayer.media;
  if ((command === 'seek' || command === 'skip') && !remotePlayer.live && media?.canSeek &&
      Number.isFinite(value) && Number.isFinite(media.duration) && media.duration > 0) {
    const previous = remotePlayer.pendingSeek?.position ?? media.position;
    const target = command === 'skip' ? previous + value : value;
    if (Number.isFinite(target)) {
      const position = Math.max(0, Math.min(target, media.duration));
      const cursor = { position, duration: media.duration };
      remotePlayer.pendingSeek = { ...cursor, startedAt: performance.now() };
      remotePlayer.lastWrite = Date.now();
      remember(remotePlayer.lesson.id, cursor);
      command = 'seek';
      value = position;
      updateRemoteControls();
    }
  }
  if (command === 'speed' && remotePlayer.media?.controls && !remotePlayer.live &&
      (remotePlayer.media.rates ?? defaultPlaybackRates).includes(value)) savePlaybackSettings({ rate: value });
  else if (command === 'volume') {
    if (!media?.canAdjustVolume || !Number.isFinite(value) || value < 0 || value > 1) return;
    savePlaybackSettings({ volume: value, muted: false });
  } else if (command === 'mute') {
    if (!media?.canAdjustVolume) return;
    savePlaybackSettings({ muted: !playbackSettings().muted });
  } else if (command === 'quality' && remotePlayer.media?.qualityOptions?.some(option => option.value === value))
    savePlaybackSettings({ quality: value });
  remoteMessage('player-command', { command, value });
}

function remoteInput(message) {
  if (!remotePlayer || message.token !== remotePlayer.token) return;
  if (message.action === 'volume-step') {
    adjustRemoteVolume(message.value);
  } else if (message.action === 'fullscreen-chapter') {
    const course = remotePlayer.course;
    const lesson = course.lessons[message.value];
    if (remotePlayer.fullscreen && Number.isInteger(message.value) && lesson && status(lesson).enabled)
      watch(course, lesson, { revealChapter: true });
  } else if (message.action === 'fullscreen-chat-transparency' && remotePlayer.live) {
    if (!Number.isInteger(message.value) || message.value < 0 || message.value > 100) return;
    data.fullscreenLiveChatTransparency = message.value;
    persist();
  } else if (message.action === 'fullscreen-chat-layout' && remotePlayer.live) {
    if (!isFullscreenChatPosition(message)) return;
    data.fullscreenLiveChatPosition = { x: message.x, y: message.y };
    if (Number.isInteger(message.width) && message.width >= 220 && message.width <= 8192)
      data.fullscreenLiveChatWidth = message.width;
    if (Number.isInteger(message.height) && message.height >= 160 && message.height <= 8192)
      data.fullscreenLiveChatHeight = message.height;
    persist();
  } else if (message.action === 'note-key' || message.action === 'note-question') {
    remotePlayer.markNote?.(message.action.slice(5), message.value, message.frame);
  } else if (message.action === 'escape') {
    if (remotePlayer.fullscreen) fullscreenRemote(false);
  } else sendRemoteControl(message.action, message.value);
}

function remoteState(message) {
  if (!remotePlayer || message.token !== remotePlayer.token) return;
  const changed = remotePlayer.state !== message.state;
  if (changed && ['network', 'login', 'error', 'unavailable'].includes(message.state)) saveRemoteProgress();
  remotePlayer.state = message.state;
  remotePlayer.media = message.media;
  if (message.state === 'ready' && message.media?.canToggle && !message.media.resumePending &&
      (message.media.playRequested || message.media.paused === false)) remotePlayer.playIntent = !message.media.paused;
  if (message.state === 'network') scheduleRemoteRecovery();
  else {
    clearTimeout(remotePlayer.reconnectTimer);
    remotePlayer.reconnectTimer = undefined;
  }
  const position = message.media?.position;
  const duration = message.media?.duration;
  if (remotePlayer.reconnects > 0) {
    const healthy = message.state === 'ready' && message.media?.canToggle &&
      !message.media.buffering && !message.media.resumePending;
    remotePlayer.recoveredAt = healthy ? remotePlayer.recoveredAt ?? performance.now() : undefined;
    if (healthy && performance.now() - remotePlayer.recoveredAt >= 10000) remotePlayer.reconnects = 0;
  }
  if (remotePlayer.pendingSeek && message.media?.canSeek && !message.media.seeking && Number.isFinite(position) && Number.isFinite(duration)) {
    if (Math.abs(position - remotePlayer.pendingSeek.position) <= 1.5) remotePlayer.pendingSeek = null;
    else if (performance.now() - remotePlayer.pendingSeek.startedAt > 6000) {
      remotePlayer.pendingSeek = null;
      remember(remotePlayer.lesson.id, { position, duration });
      toast('视频暂未跳到所选位置。');
    }
  }
  if (!remotePlayer.live && !remotePlayer.pendingSeek && !message.media?.resumePending && message.media?.canSeek && Number.isFinite(position) && Number.isFinite(duration) &&
      position > 0.25 && duration > 0 && position <= duration && Date.now() - remotePlayer.lastWrite > 1900) {
    remotePlayer.lastWrite = Date.now();
    remember(remotePlayer.lesson.id, { position, duration });
  }
  if (message.state === 'ready' && message.media?.ended && !message.media.resumePending && !remotePlayer.live && !remotePlayer.pendingSeek && !remotePlayer.finished) {
    remotePlayer.finished = true;
    remember(remotePlayer.lesson.id, { completed: true, ...(duration > 0 ? { position: duration, duration } : {}) });
    const next = nextCourseLesson(remotePlayer.course, remotePlayer.lesson, true);
    if (next) {
      watch(remotePlayer.course, next, { revealChapter: true });
      return;
    }
  }
  updateRemoteControls();
  if (changed) requestAnimationFrame(reportRemoteBounds);
}

function scheduleRemoteRecovery() {
  const player = remotePlayer;
  if (!player || player.state !== 'network' || !navigator.onLine || player.reconnects >= 2 || player.reconnectTimer) return;
  player.reconnectTimer = setTimeout(() => {
    player.reconnectTimer = undefined;
    if (remotePlayer !== player || player.state !== 'network' || !navigator.onLine) return;
    startRemote(player.course, player.lesson, { reconnects: player.reconnects + 1, autoplay: player.playIntent });
  }, player.reconnects ? 4000 : 1200);
}

window.addEventListener('online', () => {
  if (remotePlayer?.state !== 'network') return;
  scheduleRemoteRecovery();
  updateRemoteControls();
});

function updateRemoteControls() {
  const placeholder = document.querySelector('#remote-placeholder');
  if (!remotePlayer || !placeholder) return;
  const { state, media, live } = remotePlayer;
  const settings = playbackSettings();
  const available = state === 'ready';
  const controls = available && media?.controls;
  const audio = available && media?.canAdjustVolume;
  const playable = available && (media?.canToggle ?? controls);
  const start = remotePlayer.lesson.start;
  const messages = { loading: '正在打开课节…', 'replay-loading': '正在打开直播回放…',
    'live-waiting': start > Date.now() ? `直播将于 ${lessonDateFmt.format(start)} 开播` : '正在等待直播信号…',
    'replay-unavailable': '暂未找到可打开的网页版回放',
    network: !navigator.onLine ? '网络连接中断，等待恢复…' : remotePlayer.reconnectTimer ? '网络连接中断，正在尝试恢复…' : '网络连接不稳定，请重试',
    unavailable: '暂时无法在独立播放器中显示', error: '当前课节的视频暂时无法播放', login: '需登录知乎后继续观看' };
  placeholder.hidden = available;
  document.querySelector('#remote-status').textContent = messages[state] || '';
  const recovery = document.querySelector('#remote-recovery');
  recovery.hidden = !['network', 'error', 'unavailable', 'replay-unavailable', 'login'].includes(state);
  recovery.querySelector('[data-screen-command="retry"]').hidden = live && state === 'login';
  recovery.querySelector('[data-action="original-player"]').hidden = live;
  recovery.querySelector('[data-action="player-login"]').hidden = state !== 'login';
  const seek = document.querySelector('#screen-seek');
  seek.disabled = !media?.canSeek;
  seek.max = media?.duration || 1;
  const saved = data.progress[remotePlayer.lesson.id];
  const cursor = remotePlayer.pendingSeek?.position ?? (media?.resumePending ? remotePlayer.resumePosition : media?.position ?? saved?.position);
  if (!remotePlayer.dragging) seek.value = cursor || 0;
  const time = document.querySelector('#screen-time');
  paintPlayerTime(time, live ? '直播' : position(cursor), live ? '' : position(media?.duration ?? saved?.duration));
  const speed = document.querySelector('#screen-speed');
  const rates = media?.rates ?? defaultPlaybackRates;
  speed.disabled = !controls || live || !rates.length;
  syncPlayerSelect(speed, live ? [] : speedChoices(rates), media?.rate ?? settings.rate, '倍速');
  const quality = document.querySelector('#screen-quality');
  const qualityOptions = media?.qualityOptions || [];
  quality.hidden = !qualityOptions.length;
  syncPlayerSelect(quality, qualityOptions, media?.selectedQuality, '清晰度');
  const volume = document.querySelector('#screen-volume');
  volume.disabled = !audio;
  if (!remotePlayer.dragging && document.activeElement !== volume) volume.value = media?.volume ?? settings.volume;
  paintPlayerRange(seek);
  paintPlayerRange(volume);
  updateTool('toggle', media?.paused === false ? '暂停' : '播放', media?.paused === false, !playable);
  updateTool('back', '后退 10 秒', false, !media?.canSeek);
  updateTool('forward', '前进 10 秒', false, !media?.canSeek);
  updateTool('mute', media?.muted ? '取消静音' : '静音', media?.muted, !audio);
}

function updateDirectoryButton(button, hidden) {
  const label = hidden ? '展开目录' : '收起目录';
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-expanded', String(!hidden));
  button.title = label;
}

function updateTool(command, label, active, disabled, root = document) {
  const button = root.querySelector(`[data-screen-command="${command}"]`);
  button.disabled = disabled;
  button.toggleAttribute('data-on', Boolean(active));
  button.title = label;
  button.setAttribute('aria-label', label);
}
