'use strict';

const icons = {
  book: '<path d="M12 7v14m0-14C9 4 5 4 3 5v15c3-1 6-1 9 1 3-2 6-2 9-1V5c-2-1-6-1-9 2Z"/>',
  home: '<path d="m3 10 9-7 9 7v10H3zm6 10v-6h6v6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  bell: '<path d="M6 17h12l-1.5-2V10a4.5 4.5 0 0 0-9 0v5zM10 20h4"/>',
  sync: '<path d="M4 11a8 8 0 0 1 13-5l2 2m0-5v5h-5M20 13a8 8 0 0 1-13 5l-2-2m0 5v-5h5"/>',
  logout: '<path d="M11 4H5v16h6m2-8h8m-3-3 3 3-3 3"/>',
  previous: '<path d="m14 6-6 6 6 6"/>',
  next: '<path d="m10 6 6 6-6 6"/>',
  history: '<path d="M3 8a9 9 0 1 1 1 10M3 3v6h6m3-2v5l3 2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  external: '<path d="M13 4h7v7m0-7-9 9m0-8H5v14h14v-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2c0-5 14-5 14 0v2"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6-6-6 6 6 6"/>',
  edit: '<path d="m4 16 11-11 4 4-11 11H4zm9-9 4 4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  windowMinimize: '<path d="M5 12h14"/>',
  windowMaximize: '<rect x="5" y="5" width="14" height="14"/>',
  windowRestore: '<path d="M9 5h10v10M5 9h10v10H5z"/>',
  playerPlay: '<path fill="currentColor" stroke="none" d="M7 4.5v15l12-7.5z"/>',
  playerPause: '<path fill="currentColor" stroke="none" d="M6.5 5h4v14h-4zm7 0h4v14h-4z"/>',
  playerSkipBack: '<path d="M6.5 8.7a7.2 7.2 0 1 1-1.6 6.1M6.5 4.5v4.2H2.3"/><text x="12" y="15" fill="currentColor" stroke="none" text-anchor="middle" font-size="8" font-weight="700">10</text>',
  playerSkipForward: '<path d="M17.5 8.7a7.2 7.2 0 1 0 1.6 6.1m-1.6-10.3v4.2h4.2"/><text x="12" y="15" fill="currentColor" stroke="none" text-anchor="middle" font-size="8" font-weight="700">10</text>',
  playerNext: '<path fill="currentColor" stroke="none" d="M5 5v14l10-7zm11.5 0h2.5v14h-2.5z"/>',
  playerSound: '<path fill="currentColor" stroke="none" d="M3 9h4l5-4v14l-5-4H3z"/><path d="M15 9a4.5 4.5 0 0 1 0 6m2-8.5a8 8 0 0 1 0 11"/>',
  playerMute: '<path fill="currentColor" stroke="none" d="M3 9h4l5-4v14l-5-4H3z"/><path d="m16 9.5 5 5m0-5-5 5"/>',
  playerExpand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  playerContract: '<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  playerList: '<path d="M7.5 6h12m-12 6h12m-12 6h12"/><path fill="currentColor" stroke="none" d="M3 5h2v2H3zm0 6h2v2H3zm0 6h2v2H3z"/>',
  playerChat: '<path d="M4 4h16v11H9l-5 4V4Z"/><path d="M8 8h8m-8 3h5"/>',
  playerTransparency: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16m2-3 4-4m-4 0 4-4m-4 0 2-2"/>',
  playerRecording: '<rect x="2" y="4" width="20" height="16" rx="3" fill="currentColor" stroke="none"/><path data-media-mark stroke="none" d="M10 8v8l6-4z"/>',
  playerLive: '<rect x="2" y="4" width="20" height="16" rx="3" fill="currentColor" stroke="none"/><path data-media-mark stroke="none" d="M6 9h7v6H6zm7 2 4-2.5v7L13 13z"/>'
};
const storeKey = 'zhike-v1';
const bridge = window.chrome?.webview;
const content = document.querySelector('#content');
const editor = document.querySelector('#editor');
const form = document.querySelector('#editor-form');
const error = document.querySelector('#form-error');
const accountMenu = document.querySelector('#account-menu');
const accountIdentity = document.querySelector('#study-identity');
const dateFmt = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
const clockFmt = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
const monthFmt = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long' });
const fmt = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const lessonDateFmt = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const nav = [['home', '学习首页', 'home'], ['live', '直播课表', 'calendar'], ['history', '观看记录', 'history']];
const views = new Set(nav.map(([id]) => id));
const delta = 60000;
const demoNow = Date.now();
const tomorrow = new Date(demoNow);
tomorrow.setDate(tomorrow.getDate() + 1);
tomorrow.setHours(19, 30, 0, 0);
const demoCourses = [
  { id: 'demo-skills', title: 'AI 办公实战入门', theme: 'blue', demo: true, lessons: [
    { id: 'demo-live', title: '用 AI 从零整理会议纪要', kind: 'live', start: demoNow - 25 * delta, end: demoNow + 50 * delta, demo: true },
    { id: 'demo-basics', title: '把需求写成清晰的指令', kind: 'recorded', demo: true },
    { id: 'demo-next', title: '用表格跟进会议待办', kind: 'live', start: Number(tomorrow), end: Number(tomorrow) + 60 * delta, demo: true }
  ] }
];
const initial = { courses: [], imported: [], progress: {}, notes: {}, playback: {}, showDemo: true };
let data = load();
let page = { view: 'home' };
let playbackOrigin;
let playbackWindowTitle = '';
let demoDirectoryHidden = false;
let editorMode;
let toastTimer;
let playerCleanup;
let lastOfficial;
let account = 'checking';
let accountProfile = null;
let accountBusy = false;
let accountChanging = false;
let accountPartial = false;
let scheduleAccountFailed = false;
let courseShelf = 'purchased';
let courseQuery = '';
let systemCoursePage = 0;
let unfinishedHistory = false;
const courseShelfTabs = new Map([['purchased', '已购'], ['learn', '最近学习'], ['exam', '题库'], ['media', '学习资料']]);
let embeddedShelf;
const embeddedShelfCache = new Map();
let embeddedShelfPreload;
let embeddedShelfLayoutFrame;
let embeddedShelfLogin = false;
const embeddedShelfResize = new ResizeObserver(queueEmbeddedShelfLayout);
let calendarDate = null;
let calendarSyncTimer;
const systemCoursesPerPage = 3;
const learningCenter = 'https://www.zhihu.com/education/zhixuetang/learning-center';
const pendingCatalogs = new Set();
const pendingCalendarCatalogs = new Set();
const calendarCatalogLimit = 3;
const catalogRequests = new Map();
const calendarCatalogRequests = new Map();
const calendarCatalogFailures = new Set();
const statusMarkup = new WeakMap();
const categories = [
  ['system', '系统课', 'grid'],
  ['column', '付费专栏', 'rows'],
  ['trial', '体验课', 'rows'],
  ['imported', '其他已购课程', 'grid'],
  ['manual', '手动添加', 'grid'],
  ['demo', '演示课程', 'grid']
];
const knownCategories = new Set(['system', 'column', 'trial']);

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey));
    if (Array.isArray(saved?.courses) && saved.progress) return { ...initial, ...saved };
  } catch { /* Start with a usable library when storage cannot be read. */ }
  return { ...initial, courses: [], progress: {} };
}

function persist() {
  try { localStorage.setItem(storeKey, JSON.stringify(data)); }
  catch { toast('本地记录保存失败。关闭软件前，请留意刚刚的更改。'); return false; }
  return true;
}

function playbackSettings() {
  const { rate, volume, muted, quality } = data.playback || {};
  return {
    rate: typeof rate === 'number' && rate >= 0.5 && rate <= 2 ? rate : 1,
    volume: typeof volume === 'number' && volume >= 0 && volume <= 1 ? volume : 1,
    muted: muted === true,
    quality: typeof quality === 'string' && quality.length <= 40 ? quality : ''
  };
}

function savePlaybackSettings(changes) {
  const current = playbackSettings();
  if (Object.keys(changes).every(key => current[key] === changes[key])) return;
  data.playback = { ...current, ...changes };
  persist();
}

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function icon(name) { return `<span data-icon="${name}" aria-hidden="true"></span>`; }
function applyIcons(root = document) {
  for (const node of root.querySelectorAll('[data-icon]')) {
    const path = icons[node.dataset.icon];
    node.setAttribute('aria-hidden', 'true');
    if (path) node.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  }
}

function button(label, action, options = {}) {
  const { type = 'light', glyph, id, course, disabled = false } = options;
  return `<button type="button" class="button ${type}" data-action="${action}"${id ? ` data-id="${escape(id)}"` : ''}${course ? ` data-course="${escape(course)}"` : ''}${disabled ? ' disabled' : ''}>${glyph ? icon(glyph) : ''}${escape(label)}</button>`;
}

function toast(message) {
  const node = document.querySelector('#toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 3800);
}

function personalCourses() {
  const cached = bridge && data.accountLibraryKey && !data.accountSessionCleared &&
    (account === 'checking' || account === 'unavailable');
  return [...(account === 'signed-in' || cached ? data.imported : []), ...data.courses];
}
function allCourses() { return data.showDemo ? [...personalCourses(), ...demoCourses] : personalCourses(); }
function getCourse(id) { return allCourses().find(course => course.id === id); }
function entries() { return allCourses().flatMap(course => course.lessons.map(lesson => ({ course, lesson }))); }
function getLesson(course, id) { return course?.lessons.find(lesson => lesson.id === id); }
function nextCourseLesson(course, lesson, automatic = false) {
  const index = course.lessons.findIndex(item => item.id === lesson.id);
  if (index < 0) return;
  return course.lessons.slice(index + 1).find(item => {
    const availability = status(item);
    return availability.enabled && (!automatic || availability.code === 'ready');
  });
}
function status(lesson, now = Date.now()) {
  if (lesson.synced && lesson.kind === 'live') {
    if (lesson.state === 'ready' || lesson.replayConfirmed) return { code: 'ready', label: '直播回放', action: '打开回放', enabled: true };
    if (lesson.state === 'live') return { code: 'live', label: '正在直播', action: '进入直播', enabled: true };
    if (lesson.state === 'replay-pending') return { code: 'ended', label: '直播已结束 · 回放生成中', action: '查看直播课节', enabled: true };
    if (lesson.state === 'replay-unavailable') return { code: 'ended', label: '直播已结束 · 暂无回放', action: '查看直播课节', enabled: true };
    if (lesson.state === 'ended') return { code: 'ended', label: '直播已结束', action: '查看直播课节', enabled: true };
    return { code: 'upcoming', label: '直播', action: '打开直播间', enabled: true };
  }
  if (lesson.kind === 'recorded') return { code: 'ready', label: '录播', action: '播放录播', enabled: Boolean(lesson.url || lesson.demo) };
  if (now < lesson.start) return { code: 'upcoming', label: '直播', action: lesson.url ? '打开直播间' : '待开播', enabled: Boolean(lesson.url) };
  if (now < lesson.end) return { code: 'live', label: '正在直播', action: lesson.demo ? '体验直播页' : '进入直播', enabled: Boolean(lesson.url || lesson.demo) };
  if (lesson.replay || lesson.demo) return { code: 'ready', label: '直播回放', action: '看回放', enabled: true };
  return { code: 'ended', label: '直播已结束', action: '待添加回放', enabled: false };
}

function playbackUrl(lesson) { return !lesson.synced && lesson.kind === 'live' && status(lesson).code === 'ready' ? lesson.replay : lesson.url; }
function canResume(lesson) { return lesson.kind === 'recorded' || status(lesson).code === 'ready'; }
function position(value) {
  const total = Math.floor(Math.max(0, value || 0));
  const parts = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  return parts.slice(parts[0] ? 0 : 1).map(part => String(part).padStart(2, '0')).join(':');
}

function lessonTiming(lesson, current) {
  if (lesson.kind === 'recorded' || current.code === 'ready') {
    const duration = lesson.duration || data.progress[lesson.id]?.duration;
    return Number.isFinite(duration) && duration > 0 ? `时长 ${position(duration)}` : '';
  }
  const start = lesson.start ? new Date(lesson.start) : null;
  const startLabel = start ? lessonDateFmt.format(start) : '';
  let time;
  if (current.code === 'upcoming') {
    time = startLabel ? `${lesson.start <= Date.now() ? '原定 ' : ''}${startLabel} 开播` : '开播时间未显示';
  } else time = startLabel ? `开播于 ${startLabel}` : '';
  if (start && lesson.end && ['upcoming', 'live'].includes(current.code)) {
    const end = new Date(lesson.end);
    const endLabel = start.toDateString() === end.toDateString() ? clockFmt.format(end) : lessonDateFmt.format(end);
    return `${time} · 预计 ${endLabel} 结束`;
  }
  return time;
}

function lessonCaption(lesson, current = status(lesson)) {
  return [current.label, lessonTiming(lesson, current), lesson.demo ? '演示' : ''].filter(Boolean).join(' · ');
}

function lessonRow(course, lesson, number, list = 'catalog') {
  const current = status(lesson);
  const caption = lessonCaption(lesson, current);
  const record = list === 'history' ? data.progress[lesson.id] : null;
  const detail = list === 'catalog' ? [caption] : record ? [
    caption, course.title, `最近打开 ${fmt.format(record.at)}`,
    canResume(lesson) && record.position ? `上次看到 ${position(record.position)}` : ''
  ] : [caption, lesson.chapter, course.title];
  const upcoming = list === 'schedule' && current.code === 'upcoming';
  const label = upcoming ? (current.enabled ? '查看开播' : '待开播') :
    list === 'history' && current.enabled && canResume(lesson) ? '继续观看' : current.action;
  const id = escape(lesson.id);
  const titleId = `lesson-${list}-${id}`;
  return `<div class="lesson-row" data-lesson-id="${id}" data-lesson-number="${number}" data-lesson-list="${list}">
    <span class="lesson-number" aria-hidden="true">${number}.</span>
    <div class="lesson-main"><h3 id="${titleId}">${escape(lesson.title)}</h3><p class="lesson-caption">
      ${icon(lesson.kind === 'live' ? 'video' : 'play')}<span>${detail.filter(Boolean).map(escape).join(' · ')}</span>
    </p></div>
    ${list === 'catalog' && !course.demo && !course.synced ? `<span class="catalog-edit">${button('编辑', 'edit-lesson', {
      type: 'quiet', id: lesson.id, course: course.id
    })}</span>` : ''}
    ${current.enabled ? `<button type="button" class="lesson-row-open" data-action="watch" data-course="${escape(course.id)}" data-id="${id}"
        aria-label="${escape(label)}" aria-describedby="${titleId}" title="${escape(label)}"><span class="lesson-chevron" aria-hidden="true"></span></button>` :
      `<span class="lesson-unavailable">${escape(label)}</span>`}
  </div>`;
}

function courseCatalog(course, placeholder) {
  const previous = content.querySelector('#course-catalog');
  const collapsed = previous?.dataset.course === course.id ?
    new Set([...previous.querySelectorAll('details:not([open])')].map(group => group.dataset.chapter)) : new Set();
  const groups = [];
  course.lessons.forEach((lesson, index) => {
    const chapter = typeof lesson.chapter === 'string' ? lesson.chapter.trim() : '';
    if (!groups.length || groups.at(-1).chapter !== chapter) groups.push({ chapter, key: lesson.id, rows: [] });
    groups.at(-1).rows.push(lessonRow(course, lesson, index + 1));
  });
  const items = groups.map(({ chapter, key, rows }) => {
    const body = `<div class="lesson-list-rows">${rows.join('')}</div>`;
    return chapter ? `<details class="catalog-chapter" data-chapter="${escape(key)}"${collapsed.has(key) ? '' : ' open'}>
      <summary>${escape(chapter)}<span class="lesson-chevron" aria-hidden="true"></span></summary>${body}</details>` : body;
  }).join('');
  return `<section id="course-catalog" data-course="${escape(course.id)}" aria-labelledby="course-catalog-title">
    <div class="lesson-list-heading"><h2 id="course-catalog-title">课程目录</h2>
      ${course.lessons.length ? `<span>${course.lessons.length} 节</span>` : ''}</div>
    ${items ? `<div class="lesson-list">${items}</div>` : placeholder}
  </section>`;
}

function empty(title, body, action = '') {
  return `<div class="empty"><strong>${title}</strong><p>${body}</p>${action}</div>`;
}

function lessonList(entries, list, placeholder) {
  if (!entries.length) return placeholder;
  const rows = entries.map(({ course, lesson }, index) => lessonRow(course, lesson, index + 1, list)).join('');
  return `<div class="lesson-list"><div class="lesson-list-rows">${rows}</div></div>`;
}
function heading(text, sub, action = '') { return `<header class="page-heading"><div><h1>${text}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${action}</header>`; }
function hasProgress(lesson) { return Boolean(data.progress[lesson.id]?.at); }
function recentEntries() { return entries().filter(({ lesson }) => hasProgress(lesson)).sort((a, b) => data.progress[b.lesson.id].at - data.progress[a.lesson.id].at); }

function courseImage(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      (url.hostname === 'zhimg.com' || url.hostname.endsWith('.zhimg.com')) ? url.href : '';
  } catch { return ''; }
}

function mergeCourseInfo(previous, latest) {
  const info = { ...previous };
  if (!latest) return info;
  for (const key of ['cover', 'teacherImage']) {
    const image = courseImage(latest[key]);
    if (image) info[key] = image;
  }
  for (const [key, length] of [['teacher', 150], ['introduction', 10000], ['keypoint', 1500], ['purchase', 5000], ['servicePhone', 24]]) {
    if (typeof latest[key] === 'string' && latest[key].trim()) info[key] = latest[key].trim().slice(0, length);
  }
  for (const key of ['completed', 'total']) {
    if (Number.isSafeInteger(latest[key]) && latest[key] >= 0) info[key] = latest[key];
  }
  if (Array.isArray(latest.introImages)) {
    const images = latest.introImages.slice(0, 8).map(courseImage).filter(Boolean);
    if (images.length) info.introImages = [...new Set(images)];
  }
  if (Array.isArray(latest.authors) && latest.authors.length) {
    const previous = new Map((info.authors || []).map(author => [author.name, author]));
    info.authors = latest.authors.slice(0, 12).map(author => {
      const name = String(author?.name || '').trim().slice(0, 100);
      const saved = previous.get(name);
      return { name, avatar: courseImage(author?.avatar) || saved?.avatar,
        headline: String(author?.headline || saved?.headline || '').slice(0, 250),
        bio: String(author?.bio || saved?.bio || '').slice(0, 3000) };
    }).filter(author => author.name);
  }
  if (Array.isArray(latest.agreements) && latest.agreements.length) {
    info.agreements = latest.agreements.slice(0, 6).filter(item => {
      try { return item?.title && new URL(validUrl(item.url)).pathname.includes('/payment-agreement/'); }
      catch { return false; }
    });
  }
  return info;
}

function imageMarkup(src, className = '') {
  const url = courseImage(src);
  return url ? `<img class="${className}" src="${escape(url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
}

function courseSupplement(detail, panel = false) {
  const { authors, purchase, agreements, servicePhone } = detail || {};
  const people = (authors || []).map(author => `<article class="course-author"><header>
    ${imageMarkup(author.avatar, 'teacher-photo')}<div><strong>${escape(author.name)}</strong>
    ${author.headline ? `<small>${escape(author.headline)}</small>` : ''}</div></header>
    ${author.bio ? `<p>${escape(author.bio)}</p>` : ''}</article>`).join('');
  const links = (agreements || []).map(item => `<button type="button" class="course-agreement" data-action="course-agreement" data-url="${escape(item.url)}">${escape(item.title)}</button>`).join('');
  if (!people && !purchase && !links && !servicePhone) return '';
  return `<details class="course-supplement${panel ? ' panel' : ''}"><summary>查看附加信息</summary><div>
    ${people ? `<section><h3>作者</h3>${people}</section>` : ''}
    ${purchase || links ? `<section><h3>购买须知</h3>${purchase ? `<p>${escape(purchase)}</p>` : ''}${links}</section>` : ''}
    ${servicePhone ? `<section><h3>客服电话</h3><p>${escape(servicePhone)}</p></section>` : ''}</div></details>`;
}

function courseStats(course) {
  const total = course.card?.total ?? course.detail?.total ?? (course.lessons.length || null);
  const completed = course.card?.completed;
  const live = course.lessons.filter(lesson => lesson.kind === 'live').length;
  if (Number.isSafeInteger(completed)) return `已完成 ${completed} 节${total !== null ? ` · 共 ${total} 节` : ''}`;
  if (total !== null) return `共 ${total} 节${live ? ` · ${live} 节直播` : ''}`;
  return course.synced ? '' : '0 节课';
}

function courseTeacher(course) {
  const name = course.card?.teacher || course.detail?.teacher;
  const photo = course.card?.teacherImage || course.detail?.teacherImage;
  return name ? `<span class="course-teacher">${imageMarkup(photo, 'teacher-photo')}<span>${escape(name)}</span></span>` : '';
}

function courseCover(course, theme = 'blue', reserveSpace = false) {
  const src = courseImage(course.card?.cover || course.detail?.cover);
  const glyph = `<span class="course-glyph ${theme}">${icon('book')}</span>`;
  return src || reserveSpace ? `<span class="course-cover">${glyph}${imageMarkup(src, 'course-art')}</span>` : glyph;
}

function courseTheme(course) {
  return course.category === 'trial' ? 'mint' : course.category === 'column' ? 'mauve' :
    ['blue', 'mint', 'mauve'].includes(course.theme) ? course.theme : 'blue';
}

function courseLiveHint(course, now) {
  const { liveHint, liveHintAt } = course.card || {};
  const hintAge = now - liveHintAt;
  const hintLifetime = liveHint?.includes('天') ? 30 * delta : liveHint?.includes('小时') ? 5 * delta : delta;
  if (liveHint && hintAge >= 0 && hintAge < hintLifetime) return liveHint;
  const live = course.lessons.filter(lesson => lesson.kind === 'live');
  if (live.some(lesson => status(lesson, now).code === 'live' &&
      (lesson.end > now || (!lesson.end && now - course.catalogAt < 5 * delta)))) return '正在直播';
  const next = live.reduce((nearest, lesson) => lesson.start > now && status(lesson, now).code === 'upcoming' ?
    Math.min(nearest, lesson.start) : nearest, Infinity);
  if (!Number.isFinite(next)) return '';
  const minutes = Math.max(1, Math.ceil((next - now) / delta));
  const label = minutes >= 1440 ? `${Math.floor(minutes / 1440)} 天` :
    minutes >= 60 ? `${Math.floor(minutes / 60)} 小时` : `${minutes} 分钟`;
  return `距离直播还有 ${label}`;
}

function libraryCourseCard(course, row, now) {
  const title = escape(course.title);
  const hint = courseLiveHint(course, now);
  const stats = courseStats(course);
  const action = course.synced ? course.card?.action || '去学习' : '查看课程';
  const open = `<button type="button" class="button light library-learn" data-action="study-course" data-id="${escape(course.id)}"
    aria-label="${escape(action)} · ${title}">${escape(action)}${icon('arrow')}</button>`;
  return `<article class="library-card${row ? ' library-card-row' : ''}">
    ${courseCover(course, courseTheme(course), true)}
    <div class="library-card-info">
      <div class="library-card-title"><h3 title="${title}">${title}</h3>${row ? '' : open}</div>
      ${courseTeacher(course)}
    </div>
    <div class="library-card-footer">
      <small class="library-card-progress${hint ? ' library-live-status' : ''}">${escape(hint || stats)}</small>
      ${row ? open : ''}
    </div>
  </article>`;
}

function refreshCourseLibrary(focusStep) {
  const group = document.querySelector('#course-groups');
  group.innerHTML = courseGroups(courseQuery);
  applyIcons(group);
  if (focusStep) {
    const pager = group.querySelector(`[data-action="course-page"][data-id="${focusStep}"]:enabled`) ||
      group.querySelector('[data-action="course-page"]:enabled');
    pager?.focus({ preventScroll: true });
  }
}

function updateLibraryHints() {
  const now = Date.now();
  for (const button of content.querySelectorAll('[data-action="study-course"]')) {
    const course = getCourse(button.dataset.id);
    if (!course) continue;
    const label = button.closest('.library-card').querySelector('.library-card-progress');
    const hint = courseLiveHint(course, now);
    label.classList.toggle('library-live-status', Boolean(hint));
    const nextLabel = hint || courseStats(course);
    if (label.textContent !== nextLabel) label.textContent = nextLabel;
  }
}

function courseLibrary() {
  const browse = courseShelf === 'purchased';
  const tabs = [...courseShelfTabs].map(([id, label]) => `<button type="button" class="library-tab" data-action="course-shelf" data-id="${id}"
    aria-controls="course-groups" aria-pressed="${courseShelf === id}">${label}</button>`).join('');
  return `<section id="home-courses" class="course-section course-library" aria-labelledby="home-courses-title" tabindex="-1">
    <h2 id="home-courses-title">我的课程</h2>
    <div class="library-toolbar">
      <nav class="library-tabs" aria-label="我的课程分类">${tabs}</nav>
      <input class="search" id="search" type="search" aria-label="搜索课程" placeholder="搜索课程或类型…" value="${escape(courseQuery)}"${browse ? '' : ' disabled'}>
    </div>
    <div id="course-groups">${courseShelfContents()}</div>
  </section>`;
}

function courseShelfContents() {
  if (courseShelf === 'purchased') return courseGroups(courseQuery);
  return embeddedShelfMarkup() + `<div class="library-followups">${courseGroups('', ['column', 'trial'])}</div>`;
}

function selectCourseShelf(tab) {
  const groups = document.querySelector('#course-groups');
  const footerSpace = parseFloat(getComputedStyle(content).paddingBottom);
  const roomToKeepScroll = innerHeight - groups.getBoundingClientRect().top - footerSpace;
  groups.style.minHeight = `${Math.max(0, Math.ceil(roomToKeepScroll))}px`;
  courseShelf = tab.dataset.id;
  embeddedShelfLogin = false;
  tab.closest('.library-tabs').querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
  tab.setAttribute('aria-pressed', 'true');
  document.querySelector('#search').disabled = courseShelf !== 'purchased';
  groups.innerHTML = courseShelfContents();
  applyIcons(groups);
  syncEmbeddedShelf();
  tab.focus({ preventScroll: true });
}

function embeddedShelfMarkup() {
  const label = courseShelfTabs.get(courseShelf);
  const login = button('登录后查看', 'study-shelf-login', { type: 'light' });
  if (!bridge) return empty(`请在桌面端查看${label}`, '使用知乎账号同步后即可查看。');
  if (account === 'checking') return empty('正在检查登录状态…', '');
  if (account !== 'signed-in') return empty(`登录后可查看${label}`, '', login);
  return `<section class="embedded-shelf" aria-label="${label}">
    <div id="study-shelf-toolbar" hidden>${button('返回列表', 'study-shelf-back', { type: 'quiet', glyph: 'back' })}</div>
    <div id="study-shelf-viewport">
      <div class="study-shelf-status" role="status"><span id="study-shelf-status-text">正在读取${label}…</span><div>
        <button type="button" class="button light" data-action="study-shelf-retry" hidden>重试</button>
        <button type="button" class="button light" data-action="study-shelf-login" hidden>登录后查看</button>
      </div></div>
    </div>
  </section>`;
}

function hideEmbeddedShelf() {
  if (!embeddedShelf) return;
  bridge.postMessage({ type: 'study-shelf-hide', token: embeddedShelf.token });
  embeddedShelf = null;
  embeddedShelfResize.disconnect();
}

function discardEmbeddedShelf(tab) {
  const shelf = embeddedShelfCache.get(tab);
  if (!shelf) return;
  if (shelf === embeddedShelf) hideEmbeddedShelf();
  bridge.postMessage({ type: 'study-shelf-close', token: shelf.token });
  embeddedShelfCache.delete(tab);
}

function discardEmbeddedShelves() {
  clearTimeout(embeddedShelfPreload);
  embeddedShelfPreload = null;
  for (const tab of embeddedShelfCache.keys()) discardEmbeddedShelf(tab);
}

function openEmbeddedShelf(tab) {
  const cached = embeddedShelfCache.get(tab);
  if (cached) return cached;
  const shelf = { token: crypto.randomUUID(), tab, state: 'loading', detail: false };
  embeddedShelfCache.set(tab, shelf);
  bridge.postMessage({ type: 'study-shelf-open', token: shelf.token, tab });
  return shelf;
}

function queueEmbeddedShelfPreload() {
  if (!bridge || embeddedShelfPreload || account !== 'signed-in' || accountChanging || page.view !== 'home') return;
  const missing = [...courseShelfTabs.keys()].find(tab => tab !== 'purchased' && !embeddedShelfCache.has(tab));
  if (!missing) return;
  embeddedShelfPreload = setTimeout(() => {
    embeddedShelfPreload = null;
    if (account !== 'signed-in' || accountChanging || page.view !== 'home') return;
    openEmbeddedShelf(missing);
    queueEmbeddedShelfPreload();
  }, 200);
}

function syncEmbeddedShelf() {
  const viewport = document.querySelector('#study-shelf-viewport');
  if (!viewport || accountChanging) { hideEmbeddedShelf(); return; }
  if (!embeddedShelf || embeddedShelf.tab !== courseShelf) {
    hideEmbeddedShelf();
    embeddedShelf = openEmbeddedShelf(courseShelf);
  }
  updateEmbeddedShelf();
  embeddedShelfResize.disconnect();
  embeddedShelfResize.observe(viewport);
}

function updateEmbeddedShelf() {
  const viewport = document.querySelector('#study-shelf-viewport');
  if (!viewport || !embeddedShelf) return;
  const { state, detail, tab } = embeddedShelf;
  const message = state === 'signed-out' ? '知乎登录已失效，请重新登录。' :
    state === 'unavailable' ? '这一栏暂时加载失败。' : `正在读取${courseShelfTabs.get(tab)}…`;
  document.querySelector('#study-shelf-toolbar').hidden = !detail || state === 'signed-out';
  viewport.toggleAttribute('data-detail', detail && state === 'ready');
  if (state === 'ready' && embeddedShelf.height && !detail) {
    viewport.style.height = `${embeddedShelf.height}px`;
  } else viewport.style.removeProperty('height');
  document.querySelector('#study-shelf-status-text').textContent = message;
  viewport.querySelector('.study-shelf-status').hidden = state === 'ready';
  viewport.querySelector('[data-action="study-shelf-retry"]').hidden = state !== 'unavailable';
  viewport.querySelector('[data-action="study-shelf-login"]').hidden = state !== 'signed-out';
  postEmbeddedShelfLayout();
}

function postEmbeddedShelfLayout() {
  const viewport = document.querySelector('#study-shelf-viewport');
  if (!embeddedShelf || !viewport) return;
  const { left, top, width, height } = viewport.getBoundingClientRect();
  const scale = devicePixelRatio;
  bridge.postMessage({ type: 'study-shelf-layout', token: embeddedShelf.token,
    x: left * scale, y: top * scale, width: width * scale, height: editor.open ? 0 : height * scale,
    viewportWidth: innerWidth * scale, viewportHeight: innerHeight * scale });
}

function queueEmbeddedShelfLayout() {
  if (embeddedShelfLayoutFrame || !embeddedShelf) return;
  embeddedShelfLayoutFrame = requestAnimationFrame(() => {
    embeddedShelfLayoutFrame = null;
    postEmbeddedShelfLayout();
  });
}

window.addEventListener('scroll', queueEmbeddedShelfLayout, { passive: true });
window.addEventListener('resize', queueEmbeddedShelfLayout);

function calendarDay(timestamp = Date.now()) {
  const day = new Date(timestamp);
  return day.setHours(0, 0, 0, 0);
}

function calendarContents() {
  const today = calendarDay();
  const selected = calendarDate ?? today;
  const date = new Date(selected);
  const year = date.getFullYear();
  const month = date.getMonth();
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const dayCount = Math.ceil((offset + new Date(year, month + 1, 0).getDate()) / 7) * 7;
  const courses = personalCourses();
  const byDay = new Map();
  for (const course of courses.length ? courses : allCourses()) {
    for (const lesson of course.lessons) {
      if (lesson.kind !== 'live' || !Number.isFinite(lesson.start) || lesson.start <= 0) continue;
      const day = calendarDay(lesson.start);
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push({ course, lesson });
    }
  }
  const dates = Array.from({ length: dayCount }, (_, index) => {
    const cell = new Date(year, month, 1 - offset + index);
    const value = Number(cell);
    const hasCourse = byDay.has(value);
    const label = (cell.getMonth() === month ? '' : `${cell.getFullYear()}年`) + dateFmt.format(cell);
    return `<button type="button" class="calendar-day${cell.getMonth() === month ? '' : ' outside-month'}"
      data-action="calendar-day" data-id="${value}" aria-label="${label}${hasCourse ? '，有课' : ''}"
      aria-pressed="${value === selected}"${value === today ? ' aria-current="date"' : ''}${hasCourse ? ' data-has-course' : ''}>${cell.getDate()}</button>`;
  }).join('');
  const dayLessons = (byDay.get(selected) || []).sort((a, b) => a.lesson.start - b.lesson.start);
  const lessons = dayLessons.map(({ course, lesson }) => {
    const current = status(lesson);
    const upcoming = current.code === 'upcoming';
    const label = upcoming ? (lesson.start > Date.now() ? '待直播' : '查看直播课节') : current.label;
    return `<li><button type="button" class="calendar-lesson" data-action="watch" data-id="${escape(lesson.id)}"
      data-course="${escape(course.id)}"${current.enabled ? '' : ' disabled'}>
      <span class="calendar-lesson-time"><time>${clockFmt.format(lesson.start)}</time><small class="${current.code}">${label}</small></span>
      ${courseCover(course, courseTheme(course), true)}
      <span class="calendar-lesson-title"><strong>${escape(lesson.title)}</strong><small>${escape(course.title)}</small></span>
    </button></li>`;
  }).join('');
  const notice = scheduleNotice(dayLessons.length > 0);
  return `<div class="calendar-header">
    <h2 id="course-calendar-title">课程日历</h2>
    <div class="calendar-nav" aria-label="选择月份">
      <button type="button" data-action="calendar-month" data-id="-1" aria-label="上个月">${icon('previous')}</button>
      <span class="calendar-month" aria-live="polite">${monthFmt.format(date)}</span>
      <button type="button" data-action="calendar-month" data-id="1" aria-label="下个月">${icon('next')}</button>
      <button type="button" data-action="calendar-today">返回今日</button>
    </div>
    ${account === 'signed-in' ? `<button type="button" class="calendar-reminder" data-action="calendar-reminder" title="打开知乎学习中心查看课程提醒">${icon('bell')}课程提醒</button>` : ''}
  </div>
  <div class="calendar-body">
    <div class="calendar-month-grid">
      <div class="calendar-weekdays" aria-hidden="true">${[...'一二三四五六日'].map(day => `<span>${day}</span>`).join('')}</div>
      <div class="calendar-dates" data-weeks="${dayCount / 7}" aria-label="选择日期">${dates}</div>
    </div>
    <div class="calendar-agenda">
      <h3 aria-live="polite">${dateFmt.format(date)}${dayLessons.length ? ` <span>·</span> ${dayLessons.length} 节课程` : ''}</h3>
      ${notice}${lessons ? `<ul data-day="${selected}">${lessons}</ul>` : notice ? '' : '<p class="calendar-empty">当天暂无课程</p>'}
    </div>
  </div>`;
}

function refreshCourseCalendar(focus = document.activeElement) {
  updateStatusMarkup(document.querySelector('#course-calendar'), calendarContents, focus);
}

function updateStatusMarkup(section, makeMarkup, focus = document.activeElement) {
  if (!section) return;
  const markup = makeMarkup();
  const signature = section.id === 'course-catalog-content' ? markup.replace(/ open(?=>)/g, '') : markup;
  if (statusMarkup.get(section) === signature) return;
  statusMarkup.set(section, signature);
  const previous = section.contains(focus) ? focus.dataset : null;
  const summaryKey = detail => detail.dataset.chapter || detail.querySelector('summary')?.textContent;
  const expanded = new Set([...section.querySelectorAll('details[open]')].map(summaryKey));
  const focusedSummary = section.contains(focus) && focus.matches('summary') ? summaryKey(focus.parentElement) : '';
  const previousAgenda = section.querySelector('.calendar-agenda ul');
  const agendaScroll = previousAgenda?.scrollTop;
  section.innerHTML = markup;
  applyIcons(section);
  if (agendaScroll) {
    const agenda = section.querySelector('.calendar-agenda ul');
    if (agenda?.dataset.day === previousAgenda.dataset.day) agenda.scrollTop = agendaScroll;
  }
  for (const detail of section.querySelectorAll('details')) {
    const key = summaryKey(detail);
    if (expanded.has(key)) detail.open = true;
    if (focusedSummary && key === focusedSummary) detail.querySelector('summary')?.focus({ preventScroll: true });
  }
  if (previous?.action) {
    [...section.querySelectorAll('[data-action]')].find(node => node.dataset.action === previous.action &&
      node.dataset.id === previous.id && node.dataset.course === previous.course)?.focus({ preventScroll: true });
  }
}

function homeSpotlight() {
  const all = entries().filter(({ course }) => !course.demo || personalCourses().length === 0);
  const liveNow = all.find(({ lesson }) => status(lesson).code === 'live');
  const last = recentEntries().find(({ lesson }) => canResume(lesson) && status(lesson).enabled);
  const spotlight = last || liveNow;
  if (!spotlight) return `<div class="hero-content">
    <h2>直播和录播课程</h2>
    <p class="hero-caption">${account === 'signed-out' ? '登录知乎后可同步已购课程。' : '选择一门课程开始学习。'}</p>
    <div class="hero-actions">${bridge && (account === 'signed-out' || account === 'unavailable') ?
      button('登录并同步课程', 'account', { type: 'primary', glyph: 'user', disabled: accountBusy }) :
      button('我的课程', 'courses', { type: 'primary', glyph: 'arrow' })}</div>
  </div>`;

  const { course, lesson } = spotlight;
  const current = status(lesson);
  const record = last ? data.progress[lesson.id] : null;
  const savedPosition = record?.position;
  const duration = Number.isFinite(record?.duration) && record.duration > 0 ? record.duration : lesson.duration;
  const hasPosition = Number.isFinite(savedPosition) && savedPosition > 0;
  const hasDuration = Number.isFinite(duration) && duration > 0;
  const cursor = hasPosition ? Math.min(savedPosition, hasDuration ? duration : savedPosition) : 0;
  const progress = hasPosition ? `<div class="hero-progress">
    ${hasDuration ? `<progress aria-label="观看进度" max="${duration}" value="${cursor}"></progress>` : ''}
    <span>上次看到 ${position(cursor)}${hasDuration ? ` / ${position(duration)}` : ''}</span>
  </div>` : '';
  const caption = [course.title, last && hasPosition ? current.label : lessonCaption(lesson, current)].filter(Boolean).join(' · ');
  return `<div class="hero-content">
    <h2 title="${escape(lesson.title)}">${escape(lesson.title)}</h2>
    <p class="hero-caption" title="${escape(caption)}">${escape(caption)}</p>
    <div class="hero-actions">
      ${button(last ? '继续观看' : current.action, 'watch', { type: 'primary', glyph: 'play', id: lesson.id, course: course.id, disabled: !current.enabled })}
      ${progress}
    </div>
  </div>`;
}

function home() {
  return `<div class="home-dashboard">${heading('学习首页', '', `<span class="today desktop-only">${icon('calendar')}<span id="home-date">${dateFmt.format(new Date())}</span></span>`)}
    <section id="home-spotlight" class="hero"></section>
    <section id="course-calendar" aria-labelledby="course-calendar-title" tabindex="-1"></section>
    ${courseLibrary()}</div>`;
}

function courseGroups(query = '', only = null) {
  const phrase = query.trim().toLocaleLowerCase();
  const grouped = new Map(categories.map(([id]) => [id, []]));
  for (const course of allCourses()) {
    const id = course.demo ? 'demo' : !course.synced ? 'manual' : knownCategories.has(course.category) ? course.category : 'imported';
    const label = categories.find(([key]) => key === id)[1];
    if (course.title.toLocaleLowerCase().includes(phrase) || label.includes(phrase)) grouped.get(id).push(course);
  }
  const showEmptyColumn = !phrase && account === 'signed-in' && !accountPartial && data.imported.length > 0;
  const noPurchases = !phrase && account === 'signed-in' && !accountPartial && !data.imported.length;
  const emptyGroup = text => `<div class="library-empty"><span class="empty-glyph">${icon('book')}</span><strong>${text}</strong>
    ${button('去看看', 'browse-columns', { type: 'light', glyph: 'arrow' })}</div>`;
  const groups = categories.filter(([id]) => (!only || only.includes(id)) && (grouped.get(id).length || (id === 'column' && showEmptyColumn)));
  const accountEmpty = !only && noPurchases ? `<section class="course-group">${emptyGroup('当前账号暂无已购课程')}</section>` : '';
  if (only && !groups.length) return '';
  if (!groups.length && accountEmpty) return accountEmpty;
  if (!groups.length) return empty(phrase ? '没有找到课程' : '暂无课程', phrase ? '试试课程名或课程类型。' : '登录知乎后可同步已购课程。');
  const now = Date.now();
  return accountEmpty + groups.map(([id, label, layout]) => {
    const courses = grouped.get(id);
    const paginate = id === 'system';
    const pages = paginate ? Math.ceil(courses.length / systemCoursesPerPage) : 1;
    const current = paginate ? (systemCoursePage = Math.max(0, Math.min(systemCoursePage, pages - 1))) : 0;
    const offset = paginate ? current * systemCoursesPerPage : 0;
    const row = layout === 'rows' || id === 'demo' || id === 'manual';
    const visible = paginate ? courses.slice(offset, offset + systemCoursesPerPage) : courses;
    const turn = (label, step, disabled) => `<button type="button" class="library-page-button" data-action="course-page" data-id="${step}"
      title="${label}" aria-label="${label}"${disabled ? ' disabled' : ''}>${icon(step < 0 ? 'back' : 'arrow')}</button>`;
    const pager = pages > 1 ? `<div class="library-pager" aria-label="系统课分页">
      ${turn('上一页', -1, current === 0)}<span aria-live="polite">${current + 1} / ${pages}</span>${turn('下一页', 1, current + 1 >= pages)}</div>` : '';
    const items = visible.length ? `<div class="${row ? 'course-rows' : 'course-grid'}">
      ${visible.map(course => libraryCourseCard(course, row, now)).join('')}</div>` :
      emptyGroup('还没有付费专栏');
    return `<section class="course-group" aria-labelledby="category-${id}">
      <header class="course-group-title"><h2 id="category-${id}">${label}</h2>${courses.length ? `<span>${courses.length} 门</span>` : ''}${pager}</header>
      ${items}
    </section>`;
  }).join('');
}

function courseCatalogMarkup(course) {
  const placeholder = course.synced ? (pendingCatalogs.has(course.id) ?
    empty('正在读取课节', '稍等片刻，客户端正在读取知乎课程目录。') :
    empty('暂未读到课节目录', '可打开课程页，通过知乎播放器的目录选择课节。', button('打开课程页', 'open-course', { id: course.id, type: 'primary', glyph: 'play' }))) :
    empty('还没有课节', '在官方课程页打开一节课，复制链接后添加到目录。', button('添加课节', 'add-lesson', { type: 'primary', id: course.id, glyph: 'plus' }));
  return courseCatalog(course, placeholder) + (course.partial ? '<p class="catalog-hint">知乎页面提供了部分课节。可打开课程页查看完整目录。</p>' : '');
}

function courseHeaderMarkup(course) {
  const loading = pendingCatalogs.has(course.id);
  const info = [courseStats(course), course.demo ? '演示课程' : course.synced ? '知乎已购' : ''].filter(Boolean).join(' · ');
  const cover = course.card?.cover || course.detail?.cover;
  return `<header class="course-head${cover ? ' with-cover' : ''}">
      ${cover ? courseCover(course) : ''}
      <div class="course-head-text"><h1>${escape(course.title)}</h1>${courseTeacher(course)}${info ? `<p>${escape(info)}</p>` : ''}</div>
      <div class="actions">${course.url ? button('打开课程页', 'open-course', { id: course.id, glyph: 'play' }) : ''}
        ${course.demo ? button('隐藏演示课程', 'hide-demo', { type: 'quiet' }) :
        course.synced ? button('刷新目录', 'refresh-catalog', { id: course.id, disabled: loading }) :
        button('编辑课程', 'edit-course', { id: course.id, glyph: 'edit' }) + button('添加课节', 'add-lesson', { type: 'primary', id: course.id, glyph: 'plus' })}</div>
    </header>`;
}

function courseInformationMarkup(course) {
  const introduction = course.detail?.introduction || '';
  const introImages = (course.detail?.introImages || []).map(url => imageMarkup(url, 'course-intro-image')).join('');
  const introNeedsExpand = introduction.length > 470 || introImages;
  const introSummary = introduction.length > 470 ? introduction.slice(0, 245).trim() + '…' : introduction;
  const overview = introduction || introImages ? `<section class="course-overview panel">
    <h2>课程介绍</h2>
    ${introSummary ? `<p>${escape(introSummary)}</p>` : ''}
    ${introNeedsExpand ? `<details><summary>${introImages ? '查看图文介绍' : '展开完整介绍'}</summary>
      ${introduction.length > 470 ? `<p>${escape(introduction)}</p>` : ''}${introImages}</details>` : ''}
    </section>` : '';
  return overview + courseSupplement(course.detail, true);
}

function coursePage() {
  return button('返回我的课程', 'courses', { type: 'quiet', glyph: 'back' }) +
    '<div id="course-heading"></div><div id="course-information"></div><div id="course-catalog-content"></div>';
}

function liveScheduleMarkup() {
  const now = Date.now();
  const today = calendarDay(now);
  const nextMonday = new Date(today);
  nextMonday.setDate(nextMonday.getDate() + ((8 - nextMonday.getDay()) % 7 || 7));
  const groups = new Map([['正在直播', []], ['今天', []], ['本周', []], ['更晚', []], ['时间待确认', []]]);
  const ended = [];
  for (const entry of entries()) {
    if (entry.lesson.kind !== 'live') continue;
    const { code } = status(entry.lesson, now);
    const start = entry.lesson.start;
    if (code === 'live') groups.get('正在直播').push(entry);
    else if (code === 'upcoming') {
      const day = calendarDay(start);
      const group = !Number.isFinite(start) || start < now ? '时间待确认' :
        day === today ? '今天' : day < Number(nextMonday) ? '本周' : '更晚';
      groups.get(group).push(entry);
    } else ended.push(entry);
  }
  ended.sort((a, b) => b.lesson.start - a.lesson.start);
  const total = [...groups.values()].reduce((count, items) => count + items.length, 0);
  const upcoming = [...groups].filter(([, items]) => items.length).map(([label, items]) => `<section class="dated-list-group" aria-label="${label}">
    <h3>${label}</h3>${lessonList(items.sort((a, b) => a.lesson.start - b.lesson.start), 'schedule')}</section>`).join('');
  const notice = scheduleNotice(total > 0 || ended.length > 0);
  return `${notice}<section aria-labelledby="live-active-title">
      <div class="lesson-list-heading"><h2 id="live-active-title">正在直播与即将开播</h2>${total ? `<span>${total} 节</span>` : ''}</div>
      ${upcoming || (notice ? '' : empty('近期没有直播', '同步课程后可查看直播安排。'))}
    </section>
    <section class="course-section" aria-labelledby="live-ended-title">
      <div class="lesson-list-heading"><h2 id="live-ended-title">已结束的直播</h2>${ended.length ? `<span>${ended.length} 节</span>` : ''}</div>
      ${lessonList(ended, 'schedule', notice ? '' : empty('暂无已结束直播', '已结束的课节和可用回放会显示在这里。'))}
    </section>`;
}

function livePage() {
  const reminders = bridge ? `<label class="list-option"><input type="checkbox" id="live-reminders"${data.liveReminders === true ? ' checked' : ''}>开播前 5 分钟提醒</label>` : '';
  return heading('直播课表', '查看开播时间、直播入口和课后回放。', reminders) + '<div id="live-schedule"></div>';
}

function checkLiveReminders() {
  if (!bridge || data.liveReminders !== true || accountChanging) return;
  const now = Date.now();
  const sent = Object.fromEntries(Object.entries(data.liveReminderSent || {}).filter(([, start]) => start >= now - 1440 * delta));
  const due = [];
  for (const { course, lesson } of entries()) {
    const wait = lesson.start - now;
    if (course.demo || (course.synced && account !== 'signed-in') || lesson.kind !== 'live' ||
        !Number.isFinite(wait) || wait < 0 || wait > 5 * delta || status(lesson, now).code !== 'upcoming') continue;
    const key = JSON.stringify([course.synced ? data.accountLibraryKey : null, lesson.id, lesson.start]);
    if (Object.hasOwn(sent, key)) continue;
    sent[key] = lesson.start;
    due.push(lesson);
  }
  if (!due.length) return;
  data.liveReminderSent = sent;
  persist();
  due.sort((a, b) => a.start - b.start);
  const notice = due.length === 1 ? `${clockFmt.format(due[0].start)} 开播 · ${due[0].title}` : `接下来 5 分钟有 ${due.length} 节直播即将开播。`;
  toast(notice);
  bridge.postMessage({ type: 'live-reminder', text: notice.slice(0, 240) });
}

function refreshVisibleStatus() {
  if (editor.open) return;
  if (page.view === 'home') {
    const day = document.querySelector('#home-date');
    const today = dateFmt.format(new Date());
    if (day && day.textContent !== today) day.textContent = today;
    updateStatusMarkup(document.querySelector('#home-spotlight'), homeSpotlight);
    updateLibraryHints();
    refreshCourseCalendar();
  } else if (page.view === 'live') updateStatusMarkup(document.querySelector('#live-schedule'), liveScheduleMarkup);
  else if (page.view === 'history') updateStatusMarkup(document.querySelector('#history-rows'), historyRows);
  else if (page.view === 'course') {
    const course = getCourse(page.course);
    if (!course) return;
    updateStatusMarkup(document.querySelector('#course-heading'), () => courseHeaderMarkup(course));
    updateStatusMarkup(document.querySelector('#course-information'), () => courseInformationMarkup(course));
    updateStatusMarkup(document.querySelector('#course-catalog-content'), () => courseCatalogMarkup(course));
  }
}

function historyPage() {
  return heading('观看记录', '回到最近打开的课程和课节。',
    `<label class="list-option"><input type="checkbox" id="unfinished-history"${unfinishedHistory ? ' checked' : ''}>只看未看完</label>`) + '<div id="history-rows"></div>';
}

function historyRows() {
  const groups = new Map();
  for (const entry of recentEntries()) {
    const { lesson } = entry;
    const record = data.progress[lesson.id];
    const duration = record.duration || lesson.duration;
    const complete = record.completed === true || (duration > 0 && record.position >= duration - 1);
    if (unfinishedHistory && (!canResume(lesson) || complete)) continue;
    const day = calendarDay(record.at);
    if (!Number.isFinite(day)) continue;
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(entry);
  }
  if (!groups.size) return unfinishedHistory ? empty('没有未看完的课节', '取消筛选可查看全部记录。') :
    empty('暂无观看记录', '从我的课程或直播课表打开一节课，即可在这里找到它。');
  const today = calendarDay();
  return [...groups].map(([day, items]) => {
    const label = day === today ? '今天' : new Date(day).getFullYear() === new Date(today).getFullYear() ?
      dateFmt.format(day) : `${new Date(day).getFullYear()}年${dateFmt.format(day)}`;
    return `<section class="dated-list-group" aria-label="${label}"><h2>${label}</h2>${lessonList(items, 'history')}</section>`;
  }).join('');
}

function playerPage(course, lesson) {
  const live = status(lesson).code === 'live';
  return `<div class="screen-view demo-view">
    ${playerHeader(course, lesson,
      playbackBackButton('返回课程目录'),
      `<button class="screen-tool original" data-action="history">${icon('history')}<span>观看记录</span></button>`)}
    <div class="screen-body">
      <section class="screen-stage" aria-label="课程播放器">
        <div class="screen-video"><video id="demo-player" playsinline preload="metadata" poster="assets/demo-poster.webp" src="assets/demo.mp4"></video></div>
        ${playbackControlsMarkup({ live, directory: directoryButton('toggle-list', demoDirectoryHidden) })}
      </section>
      <aside id="player-list" class="screen-directory" aria-label="课程目录"${demoDirectoryHidden ? ' hidden' : ''}>
        <h2 class="screen-directory-title">课程目录</h2>
        ${chapterSearch()}
        <div class="screen-chapters">${playerChapters(course, course.lessons.filter(item => status(item).enabled), lesson)}</div>
      </aside>
      ${fullscreenDirectoryMarkup(course, lesson, course.lessons.filter(item => status(item).enabled))}
    </div>
  </div>`;
}

function render({ focus = false } = {}) {
  playerCleanup?.();
  playerCleanup = null;
  const course = getCourse(page.course) || (page.view === 'remote-player' ? remotePlayer?.course : null);
  const lesson = getLesson(course, page.lesson);
  const selected = ['course', 'player', 'remote-player'].includes(page.view) ? 'home' : page.view;
  const playback = (page.view === 'player' && Boolean(lesson)) || (page.view === 'remote-player' && Boolean(remotePlayer));
  document.body.classList.toggle('playback-view', playback);
  const title = playback ? lesson.title : '';
  if (title !== playbackWindowTitle) {
    playbackWindowTitle = title;
    bridge?.postMessage({ type: 'player-window', title });
  }
  if (!playback) {
    playerWindowMaximized = false;
    demoDirectoryHidden = false;
    finishDirectoryLayout(true);
    document.body.style.removeProperty('--directory-reserve');
  }
  document.querySelector('#navigation').innerHTML = nav.map(([id, label, glyph]) =>
    `<button class="nav-button" data-action="${id}"${selected === id ? ' aria-current="page"' : ''}>${icon(glyph)}${label}</button>`).join('');
  if (page.view === 'course' && course) content.innerHTML = coursePage();
  else if (page.view === 'player' && lesson) content.innerHTML = playerPage(course, lesson);
  else if (page.view === 'remote-player' && remotePlayer) content.innerHTML = remotePage();
  else if (page.view === 'live') content.innerHTML = livePage();
  else if (page.view === 'history') content.innerHTML = historyPage();
  else {
    const shelfMinHeight = content.querySelector('#course-groups')?.style.minHeight;
    content.innerHTML = home();
    if (shelfMinHeight) content.querySelector('#course-groups').style.minHeight = shelfMinHeight;
  }
  applyIcons();
  refreshVisibleStatus();
  queueCalendarCatalog();
  syncEmbeddedShelf();
  queueEmbeddedShelfPreload();
  if (focus) content.focus({ preventScroll: true });
  if (page.view === 'player' && lesson) setupPlayer(lesson);
  if (page.view === 'remote-player' && remotePlayer) setupRemote();
}

function go(view, course, lesson, scroll = 0) {
  const showCourses = view === 'courses';
  if (showCourses) view = 'home';
  if (view !== 'remote-player') closeRemote();
  if (view !== 'remote-player' && view !== 'player') playbackOrigin = null;
  page = { view, course, lesson };
  if (view === 'course') requestCatalog(getCourse(course), false);
  render({ focus: true });
  if (showCourses) {
    const section = document.querySelector('#home-courses');
    section.focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start' });
  } else window.scrollTo(0, scroll);
}

function exitPlayback() {
  const origin = playbackOrigin;
  if (origin && (origin.view !== 'course' || getCourse(origin.course))) go(origin.view, origin.course, origin.lesson, origin.scroll);
  else go('home');
}

function validUrl(input) {
  const url = new URL(input.trim());
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      !(url.hostname === 'zhihu.com' || url.hostname.endsWith('.zhihu.com'))) {
    throw new Error('请输入以 https 开头的知乎官方链接。');
  }
  return url.href;
}

function openOfficial(url, title, lesson = null) {
  if (bridge) {
    hideEmbeddedShelf();
    const track = Boolean(lesson && canResume(lesson));
    lastOfficial = lesson?.id;
    bridge.postMessage({ type: 'open', url, title, isLesson: Boolean(lesson) || /\/education\/web\/|\/training\/training-video\//.test(url), lesson: track ? lesson.id : null, position: track ? data.progress[lesson.id]?.position || 0 : 0 });
  } else window.open(url, '_blank', 'noopener,noreferrer');
}

function remember(id, values = {}) {
  data.progress[id] = { at: Date.now(), ...data.progress[id], ...values };
  persist();
}

function watch(course, lesson, options) {
  if (!lesson || !status(lesson).enabled) return;
  if (page.view !== 'player' && page.view !== 'remote-player') playbackOrigin = { ...page, scroll: window.scrollY };
  remember(lesson.id, { at: Date.now() });
  if (lesson.demo) go('player', course.id, lesson.id);
  else if (bridge) startRemote(course, lesson, options);
  else openOfficial(playbackUrl(lesson), lesson.title, lesson);
}

function renderAccount() {
  const control = document.querySelector('#account-button');
  const label = !bridge ? '请在桌面端登录' : accountChanging ? '正在处理账号…' : accountBusy ? '正在同步课程…' : account === 'signed-in' ? '同步已购课程' : '登录知乎';
  control.disabled = accountBusy;
  control.title = label;
  control.setAttribute('aria-label', label);
  control.querySelector('.account-action-label').hidden = label !== '登录知乎';
  control.classList.toggle('with-login-label', label === '登录知乎');
  control.querySelector('[data-icon]').dataset.icon = account === 'signed-in' ? 'sync' : 'user';
  applyIcons(control);
  renderLearningProfile();
}

function renderLearningProfile() {
  const panel = document.querySelector('#study-sidebar');
  const signedIn = account === 'signed-in';
  accountIdentity.closest('.account-profile').hidden = !signedIn;
  accountIdentity.disabled = accountBusy;
  if (!signedIn || accountBusy) setAccountMenu(false);
  document.querySelector('.local-caption').hidden = signedIn;
  if (!signedIn) {
    panel.replaceChildren();
    accountIdentity.replaceChildren();
    return;
  }
  const { name, avatar, stats } = accountProfile || {};
  const accountName = escape(name || '知乎账号');
  accountIdentity.innerHTML = `<span class="study-avatar">${icon('user')}${imageMarkup(avatar, 'study-photo')}</span>
    <span class="study-name" title="${accountName}">${accountName}</span>`;
  applyIcons(accountIdentity);
  const fields = [
    ['minutes', '课程学习时长', '分钟'], ['courses', '已学课程', '门'], ['lessons', '已学课程小节', '节']
  ];
  panel.innerHTML = `<dl class="study-stats">${fields.map(([key, title, unit]) => `<div>
      <dt>${title}</dt><dd><span>${Number.isSafeInteger(stats?.[key]) && stats[key] >= 0 ? stats[key].toLocaleString('zh-CN') : '—'}</span><small>${unit}</small></dd>
    </div>`).join('')}</dl>`;
}

function setAccountMenu(open, focus = false) {
  accountMenu.hidden = !open;
  accountIdentity.setAttribute('aria-expanded', String(open));
  if (focus) (open ? accountMenu.querySelector('button') : accountIdentity).focus({ preventScroll: true });
}

function selectAccountLibrary(profile) {
  const id = typeof profile?.id === 'string' && profile.id.trim().slice(0, 128);
  const previous = data.accountLibraryKey;
  const next = id ? `user:${id}` : (!data.accountSessionCleared && previous) || `local:${crypto.randomUUID()}`;
  const libraries = data.accountLibraries ||= {};
  const accountEntries = (values, synced) => Object.fromEntries(Object.entries(values || {}).filter(([key]) =>
    key.startsWith('zhihu:') === synced));
  if (previous && next !== previous &&
      (data.accountSessionCleared || !previous.startsWith('local:') || Object.hasOwn(libraries, next))) {
    libraries[previous] = { imported: data.imported, progress: accountEntries(data.progress, true), notes: accountEntries(data.notes, true) };
    const current = libraries[next];
    data.imported = current?.imported || [];
    data.progress = { ...accountEntries(data.progress, false), ...current?.progress };
    data.notes = { ...accountEntries(data.notes, false), ...current?.notes };
    delete libraries[next];
    pendingCatalogs.clear();
    pendingCalendarCatalogs.clear();
    catalogRequests.clear();
    calendarCatalogRequests.clear();
    calendarCatalogFailures.clear();
  }
  data.accountLibraryKey = next;
  data.accountSessionCleared = false;
}

function scheduleCourses() {
  return personalCourses().filter(course => course.synced && course.category !== 'column');
}

function schedulePriority(course, now) {
  const day = calendarDay(now);
  let nearest = Infinity;
  for (const lesson of course.lessons) {
    if (lesson.kind !== 'live') continue;
    const code = status(lesson, now).code;
    if (code === 'live') return 0;
    if (code === 'upcoming' && lesson.start >= day) nearest = Math.min(nearest, Math.max(1, lesson.start - now));
  }
  const hint = course.card?.liveHint;
  if (hint && now - course.card.liveHintAt < 30 * delta) {
    if (hint.includes('正在直播')) return 0;
    const units = { 天: 1440, 小时: 60, 分钟: 1, 秒: 1 / 60 };
    const offset = [...hint.matchAll(/([\d.]+)\s*(天|小时|分钟|秒)/g)]
      .reduce((total, [, amount, unit]) => total + Number(amount) * units[unit], 0);
    if (offset > 0) nearest = Math.min(nearest, offset * delta);
  }
  return nearest;
}

function scheduleRefreshDue(course, now, priority = schedulePriority(course, now)) {
  if (calendarCatalogFailures.has(course.id) && !calendarCatalogRequests.has(course.id)) return true;
  const refresh = (priority < 1440 * delta ? 5 : 30) * delta;
  return now - Math.max(course.catalogAt || 0, calendarCatalogRequests.get(course.id) || 0) >= refresh;
}

function scheduleNotice(hasSchedule) {
  const courses = scheduleCourses();
  const now = Date.now();
  const syncing = Boolean(bridge) && (account === 'checking' || accountBusy ||
    (account === 'signed-in' && courses.some(course => pendingCatalogs.has(course.id) || scheduleRefreshDue(course, now))));
  if (syncing) {
    const hasCache = hasSchedule || (courses.length > 0 && courses.every(course => course.catalogAt > 0));
    return hasCache ? '' : '<p class="schedule-notice" role="status">正在同步直播安排…</p>';
  }
  if (scheduleAccountFailed || (account === 'signed-in' && accountPartial)) return `<div class="schedule-notice" role="status">
    暂未同步完整的课程列表${button('重试', 'retry-schedule', { type: 'quiet' })}</div>`;
  if (courses.some(course => calendarCatalogFailures.has(course.id))) return `<div class="schedule-notice" role="status">
    部分直播安排暂未同步${button('重试', 'retry-schedule', { type: 'quiet' })}</div>`;
  return '';
}

function queueCalendarCatalog() {
  if (!bridge || calendarSyncTimer || account !== 'signed-in' || accountBusy ||
      pendingCalendarCatalogs.size >= calendarCatalogLimit || !['home', 'live'].includes(page.view)) return;
  calendarSyncTimer = setTimeout(() => {
    calendarSyncTimer = null;
    if (account !== 'signed-in' || accountBusy || !['home', 'live'].includes(page.view)) return;
    const now = Date.now();
    const courses = scheduleCourses().filter(course => !pendingCatalogs.has(course.id))
      .map(course => ({ course, priority: schedulePriority(course, now) }))
      .filter(({ course, priority }) => scheduleRefreshDue(course, now, priority))
      .sort((a, b) => a.priority - b.priority)
      .slice(0, calendarCatalogLimit - pendingCalendarCatalogs.size);
    for (const { course } of courses) {
      calendarCatalogRequests.set(course.id, now);
      pendingCatalogs.add(course.id);
      pendingCalendarCatalogs.add(course.id);
      bridge.postMessage({ type: 'catalog', url: course.url, course: course.id, calendar: true });
    }
    if (courses.length) refreshVisibleStatus();
  }, 0);
}

function requestCatalog(course, force) {
  if (!bridge || !course?.synced || pendingCatalogs.has(course.id)) return;
  if (!force && catalogRequests.has(course.id) && Date.now() - catalogRequests.get(course.id) < 5 * delta) return;
  pendingCatalogs.add(course.id);
  catalogRequests.set(course.id, Date.now());
  bridge.postMessage({ type: 'catalog', url: course.url, course: course.id });
}

function syncCourses(items, keepMissing = false) {
  const old = new Map(data.imported.map(course => [course.id, course]));
  const result = keepMissing ? new Map(old) : new Map();
  for (const item of items || []) {
    try {
      const url = validUrl(item.url);
      const id = 'zhihu:' + url;
      if (!item.title?.trim()) continue;
      const previous = old.get(id);
      const category = knownCategories.has(item.category) ? item.category : previous?.category;
      const card = mergeCourseInfo(previous?.card, item);
      card.action = typeof item.action === 'string' ? item.action.trim().slice(0, 16) : '';
      card.liveHint = typeof item.liveHint === 'string' ? item.liveHint.trim().slice(0, 60) : '';
      card.liveHintAt = Date.now();
      result.set(id, { ...previous, id, title: item.title, url, category, card, theme: 'blue', synced: true, lessons: previous?.lessons || [] });
    } catch { /* Links not intended for desktop viewing stay on the website. */ }
  }
  data.imported = [...result.values()];
  persist();
}

function syncLessons(course, rows, keepMissing = false) {
  const lessons = new Map();
  const previous = new Map(course.lessons.map(lesson => [lesson.id, lesson]));
  for (const row of rows || []) {
    try {
      const url = validUrl(row.url);
      const id = course.id + '#' + url;
      if (!row.title?.trim()) continue;
      lessons.set(id, { id, url, title: row.title, kind: row.kind === 'live' ? 'live' : 'recorded',
        start: Number.isFinite(row.start) ? row.start : 0, duration: Number.isFinite(row.duration) ? row.duration : 0,
        state: row.state, chapter: row.chapter, synced: true,
        replayConfirmed: row.state === 'ended' && previous.get(id)?.replayConfirmed === true });
    } catch { /* A missing link cannot be opened on desktop. */ }
  }
  if (keepMissing) for (const [id, lesson] of previous) if (!lessons.has(id)) lessons.set(id, lesson);
  course.lessons = [...lessons.values()];
}

function rememberReplay(course, lesson) {
  if (!lesson?.synced || lesson.kind !== 'live') return;
  if (!lesson.replayConfirmed) {
    lesson.replayConfirmed = true;
    persist();
  }
  if (remotePlayer) refreshRemoteReplay(lesson);
  else if (!editor.open && (page.view !== 'course' || page.course === course.id)) {
    if (page.view === 'home') refreshCourseCalendar();
    const row = [...content.querySelectorAll('.lesson-row[data-lesson-id]')].find(node => node.dataset.lessonId === lesson.id);
    if (row) {
      const replacement = document.createElement('template');
      replacement.innerHTML = lessonRow(course, lesson, Number(row.dataset.lessonNumber), row.dataset.lessonList);
      applyIcons(replacement.content);
      const focus = row.contains(document.activeElement) ? replacement.content.querySelector('.lesson-row-open') : null;
      row.replaceWith(replacement.content);
      focus?.focus({ preventScroll: true });
    }
  }
}

function setupPlayer(lesson) {
  bindChapterSearch(document.querySelector('#player-list'));
  const video = document.querySelector('#demo-player');
  const videoRegion = video.parentElement;
  const view = video.closest('.demo-view');
  const controls = view.querySelector('.screen-controls');
  const seek = controls.querySelector('#screen-seek');
  const volume = controls.querySelector('#screen-volume');
  const speed = controls.querySelector('#screen-speed');
  const settings = playbackSettings();
  video.volume = settings.volume;
  video.muted = settings.muted || settings.volume === 0;
  video.defaultPlaybackRate = video.playbackRate = defaultPlaybackRates.includes(settings.rate) ? settings.rate : 1;
  const saved = data.progress[lesson.id];
  bindPlaybackSettings(controls);
  bindPlayerRange(seek);
  bindPlayerRange(volume);
  speed.disabled = false;
  syncPlayerSelect(speed, speedChoices(defaultPlaybackRates), video.playbackRate);
  const isLive = !canResume(lesson);
  let lastWrite = 0;
  video.addEventListener('loadedmetadata', () => {
    if (!isLive && saved?.position > 0 && saved.position < video.duration - 1) video.currentTime = saved.position;
    video.play().catch(() => { /* The video controls remain available if automatic playback is blocked. */ });
  }, { once: true });
  speed.addEventListener('change', () => {
    video.defaultPlaybackRate = video.playbackRate = Number(speed.value);
    savePlaybackSettings({ rate: video.playbackRate });
  });
  seek.addEventListener('change', () => {
    video.currentTime = Number(seek.value);
    savePosition(true);
  });
  const setVideoVolume = value => {
    video.volume = value;
    video.muted = value === 0;
    savePlaybackSettings({ volume: video.volume, muted: false });
    showPlayerVolume(videoRegion, video.volume);
  };
  volume.addEventListener('input', () => setVideoVolume(Number(volume.value)));
  function savePosition(force = false) {
    if (isLive || !Number.isFinite(video.duration)) return;
    if (!force && Date.now() - lastWrite < 2000) return;
    lastWrite = Date.now();
    remember(lesson.id, { position: Math.min(video.currentTime, video.duration), duration: video.duration });
  }
  const saveNow = () => savePosition(true);
  video.addEventListener('timeupdate', () => savePosition());
  for (const event of ['pause', 'seeked', 'ended']) video.addEventListener(event, saveNow);
  video.addEventListener('ended', () => {
    if (isLive || page.view !== 'player' || page.lesson !== lesson.id) return;
    remember(lesson.id, { completed: true });
    const course = getCourse(page.course);
    const next = course && nextCourseLesson(course, lesson, true);
    if (next) watch(course, next);
  }, { once: true });
  function toggleVideo() {
    if (video.paused) video.play().catch(() => toast('暂时无法播放演示视频。'));
    else video.pause();
  }
  function fullscreenVideo() {
    const operation = document.fullscreenElement ? document.exitFullscreen() : view.requestFullscreen();
    operation.catch(() => toast('当前窗口无法切换全屏。'));
  }
  function skipVideo(seconds) {
    if (Number.isFinite(video.duration)) video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + seconds));
  }
  function renderPlayerState() {
    const ready = video.readyState > 0;
    const canSeek = Number.isFinite(video.duration) && video.duration > 0;
    seek.disabled = !canSeek;
    seek.max = canSeek ? video.duration : 1;
    if (!seek.hasAttribute('data-dragging')) seek.value = video.currentTime;
    volume.disabled = !ready;
    if (!volume.hasAttribute('data-dragging')) volume.value = video.volume;
    paintPlayerRange(seek);
    paintPlayerRange(volume);
    paintPlayerTime(controls.querySelector('#screen-time'), position(video.currentTime), position(video.duration));
    updateTool('toggle', video.paused ? '播放' : '暂停', !video.paused, !ready, controls);
    updateTool('back', '后退 10 秒', false, !canSeek, controls);
    updateTool('forward', '前进 10 秒', false, !canSeek, controls);
    updateTool('mute', video.muted ? '取消静音' : '静音', video.muted, !ready, controls);
  }
  const commands = { toggle: toggleVideo, back: () => skipVideo(-10), forward: () => skipVideo(10),
    mute: () => {
      const muted = !playbackSettings().muted;
      video.muted = muted || video.volume === 0;
      savePlaybackSettings({ muted });
      showPlayerVolume(videoRegion, video.muted ? 0 : video.volume);
    }, fullscreen: fullscreenVideo };
  controls.addEventListener('click', event => {
    const command = event.target.closest('[data-screen-command]');
    if (command && !command.disabled) commands[command.dataset.screenCommand]?.();
  });
  for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'play', 'pause', 'seeked', 'volumechange'])
    video.addEventListener(event, renderPlayerState);
  renderPlayerState();
  const isFullscreen = () => document.fullscreenElement === view;
  const windowedCursor = bindWindowedCursor(videoRegion, () => !isFullscreen());
  const directory = view.querySelector('.fullscreen-directory');
  const drawer = bindFullscreenDirectory(directory, isFullscreen);
  const fullscreenControls = bindFullscreenControls(view, controls, isFullscreen, view, directory);
  const fullscreenChanged = () => {
    const fullscreen = document.fullscreenElement === view;
    updateTool('fullscreen', fullscreen ? '退出全屏' : '全屏', fullscreen, false, controls);
    drawer.reset();
    windowedCursor.reset();
    fullscreenControls.reset();
  };
  view.addEventListener('fullscreenchange', fullscreenChanged);
  const overVideo = event => event.target === video;
  const removeHeaderGestures = bindPlayerHeader();
  const removeVideoGestures = bindPointerGestures(video, overVideo, toggleVideo, requestPlayerDrag);
  const adjustVolume = steps => setVideoVolume(steppedVolume(video.volume, steps));
  const removeWheel = bindVideoWheel(video, overVideo, adjustVolume);
  let keyboardNavigation = false;
  const usePointer = () => { keyboardNavigation = false; };
  const keydown = event => {
    if (editor.open || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Tab') { keyboardNavigation = true; return; }
    if (!isPlaybackSettingShortcut(event) && (event.target.closest('input, select, textarea, [contenteditable="true"]') ||
        (keyboardNavigation && event.target.closest('button')))) return;
    const volumeStep = volumeKeyStep(event.key);
    if (volumeStep) {
      event.preventDefault();
      adjustVolume(volumeStep);
      return;
    }
    if (![' ', 'ArrowLeft', 'ArrowRight', 'Enter', 'f', 'F'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === ' ') {
      if (!event.repeat) toggleVideo();
    } else if (event.key === 'Enter' || event.key.toLowerCase() === 'f') {
      if (event.repeat) return;
      fullscreenVideo();
    } else skipVideo(event.key === 'ArrowLeft' ? -10 : 10);
  };
  document.addEventListener('pointerdown', usePointer, { passive: true });
  document.addEventListener('keydown', keydown);
  window.addEventListener('pagehide', saveNow);
  playerCleanup = () => {
    removeVideoGestures();
    removeHeaderGestures();
    removeWheel();
    drawer.dispose();
    windowedCursor.dispose();
    fullscreenControls.dispose();
    saveNow();
    for (const event of ['pause', 'seeked', 'ended']) video.removeEventListener(event, saveNow);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('pointerdown', usePointer);
    window.removeEventListener('pagehide', saveNow);
  };
}

function input(name, label, value, options = {}) {
  const { type = 'text', required, hint, length, placeholder = '' } = options;
  return `<label>${label}<input name="${name}" type="${type}" value="${escape(value)}" placeholder="${escape(placeholder)}"${required ? ' required' : ''}${length ? ` maxlength="${length}"` : ''}>${hint ? `<small>${hint}</small>` : ''}</label>`;
}

function localDate(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return new Date(timestamp - date.getTimezoneOffset() * delta).toISOString().slice(0, 16);
}

function showEditor(mode, course, lesson) {
  editorMode = { mode, course, lesson };
  error.textContent = '';
  const lessons = mode === 'lesson';
  const deleting = mode === 'delete-lesson' || mode === 'delete-course';
  const fields = document.querySelector('#editor-fields');
  const title = document.querySelector('#editor-title');
  const submit = document.querySelector('#editor-submit');
  submit.textContent = deleting ? '删除' : '保存';
  if (deleting) {
    title.textContent = lesson ? '删除课节' : '删除课程';
    fields.innerHTML = `<p>将从本地移除「${escape((lesson || course).title)}」及对应观看记录。</p>`;
  } else if (lessons) {
    const kind = lesson?.kind || 'recorded';
    title.textContent = lesson ? '编辑课节' : '添加课节';
    fields.innerHTML = input('title', '课节名称', lesson?.title, { required: true, length: 100, placeholder: '例如：第 1 节 课程导入' }) +
      `<label>课节类型<select name="kind"><option value="recorded"${kind === 'recorded' ? ' selected' : ''}>录播</option><option value="live"${kind === 'live' ? ' selected' : ''}>直播</option></select></label>` +
      input('url', '知乎课节链接', lesson?.url, { type: 'url', length: 2000, placeholder: 'https://www.zhihu.com/…' }) +
      `<div id="live-fields"><div class="field-row">${input('start', '开播时间', localDate(lesson?.start), { type: 'datetime-local' })}${input('end', '预计结束时间', localDate(lesson?.end), { type: 'datetime-local' })}</div>
        ${input('replay', '回放链接（可稍后添加）', lesson?.replay, { type: 'url', length: 2000 })}</div>` +
      (lesson ? button('删除课节', 'delete-lesson', { type: 'warning', id: lesson.id, course: course.id }) : '');
    updateLiveFields();
  } else {
    title.textContent = '编辑课程';
    fields.innerHTML = input('title', '课程名称', course.title, { required: true, length: 100 }) +
      input('url', '知乎课程链接（可选）', course.url, { type: 'url', length: 2000, placeholder: 'https://www.zhihu.com/…' }) +
      button('删除课程', 'delete-course', { type: 'warning', id: course.id });
  }
  applyIcons(editor);
  if (!editor.open) editor.showModal();
  fields.querySelector('input')?.focus();
}

function updateLiveFields() {
  const live = form.elements.kind.value === 'live';
  const fields = document.querySelector('#live-fields');
  fields.hidden = !live;
  for (const field of fields.querySelectorAll('input')) field.disabled = !live;
  form.elements.start.required = live;
  form.elements.end.required = live;
  form.elements.url.required = !live;
}

form.addEventListener('change', event => { if (event.target.name === 'kind') updateLiveFields(); });
form.addEventListener('submit', event => {
  event.preventDefault();
  const { mode, course, lesson } = editorMode;
  const values = new FormData(form);
  try {
    if (mode === 'delete-course' || mode === 'delete-lesson') {
      if (lesson) {
        course.lessons = course.lessons.filter(item => item.id !== lesson.id);
        delete data.progress[lesson.id];
      } else {
        data.courses = data.courses.filter(item => item.id !== course.id);
        for (const item of course.lessons) delete data.progress[item.id];
      }
      editor.close();
      go(lesson ? 'course' : 'courses', course.id);
      if (persist()) toast(lesson ? '课节已删除' : '课程已删除');
      return;
    }

    const title = values.get('title').trim();
    if (!title) throw new Error('请输入名称。');
    const url = values.get('url').trim() ? validUrl(values.get('url')) : '';
    if (mode === 'lesson') {
      const kind = values.get('kind');
      const fields = { title, url, kind };
      if (kind === 'live') {
        fields.start = new Date(values.get('start')).getTime();
        fields.end = new Date(values.get('end')).getTime();
        if (!Number.isFinite(fields.start) || !(fields.end > fields.start)) throw new Error('预计结束时间必须晚于开播时间。');
        fields.replay = values.get('replay').trim() ? validUrl(values.get('replay')) : '';
      }
      if (lesson) {
        if (lesson.url !== url || lesson.kind !== kind || (lesson.replay || '') !== (fields.replay || '')) delete data.progress[lesson.id];
        course.lessons = course.lessons.map(item => item.id === lesson.id ? { ...fields, id: lesson.id } : item);
      } else course.lessons.push({ ...fields, id: crypto.randomUUID() });
    } else Object.assign(course, { title, url });
    editor.close();
    go('course', course.id);
    if (persist()) toast(mode === 'lesson' ? '课节已保存' : '课程已保存');
  } catch (failure) {
    error.textContent = failure instanceof TypeError ? '链接格式有误，请复制知乎页面的完整地址。' : failure.message;
  }
});

document.addEventListener('input', event => {
  if (event.target.id === 'search') {
    courseQuery = event.target.value;
    systemCoursePage = 0;
    refreshCourseLibrary();
  }
});

document.addEventListener('error', event => {
  if (event.target instanceof HTMLImageElement && event.target.matches('.course-art, .teacher-photo, .course-intro-image, .study-photo')) event.target.hidden = true;
}, true);

document.addEventListener('click', event => {
  if (!accountMenu.hidden && !accountIdentity.contains(event.target) && !accountMenu.contains(event.target)) setAccountMenu(false);
  const windowButton = event.target.closest('[data-window-command]');
  if (windowButton) playerWindowCommand(windowButton.dataset.windowCommand);
  const playerButton = event.target.closest('[data-screen-command]');
  if (playerButton && !playerButton.disabled) sendRemoteControl(playerButton.dataset.screenCommand);
  const trigger = event.target.closest('[data-action]');
  if (!trigger || trigger.disabled) return;
  const { action, id, course: courseId } = trigger.dataset;
  const course = getCourse(courseId || id || page.course);
  const lesson = getLesson(course, id);
  if (views.has(action)) go(action);
  else if (action === 'courses') go('courses');
  else if (action === 'course') go('course', id);
  else if (action === 'study-course' && course) {
    const direct = course.synced && course.lessons.find(item => playbackUrl(item) === course.url && status(item).enabled);
    if (direct) watch(course, direct);
    else go('course', course.id);
  }
  else if (action === 'course-shelf' && courseShelfTabs.has(id)) {
    if (courseShelf !== id) selectCourseShelf(trigger);
  }
  else if (action === 'study-shelf-retry') {
    discardEmbeddedShelf(courseShelf);
    syncEmbeddedShelf();
  }
  else if (action === 'study-shelf-back' && embeddedShelf) {
    bridge.postMessage({ type: 'study-shelf-back', token: embeddedShelf.token });
  }
  else if (action === 'study-shelf-login' && bridge) {
    embeddedShelfLogin = true;
    discardEmbeddedShelves();
    bridge.postMessage({ type: 'login' });
  }
  else if (action === 'course-page' && (id === '-1' || id === '1')) {
    systemCoursePage += Number(id);
    refreshCourseLibrary(id);
  }
  else if (action === 'calendar-day' || action === 'calendar-month' || action === 'calendar-today') {
    if (action === 'calendar-day') calendarDate = Number(id);
    if (action === 'calendar-month') {
      const date = new Date(calendarDate ?? Date.now());
      calendarDate = Number(new Date(date.getFullYear(), date.getMonth() + Number(id), 1));
    }
    if (action === 'calendar-today') calendarDate = null;
    refreshCourseCalendar(trigger);
  }
  else if (action === 'calendar-reminder') openOfficial(learningCenter + '?type=purchased', '知乎课程提醒');
  else if (action === 'retry-schedule') {
    for (const id of calendarCatalogFailures) calendarCatalogRequests.delete(id);
    if (scheduleAccountFailed || accountPartial) {
      accountBusy = true;
      renderAccount();
      bridge?.postMessage({ type: 'sync', background: true });
    }
    refreshVisibleStatus();
    queueCalendarCatalog();
  }
  else if (action === 'browse-columns') openOfficial('https://www.zhihu.com/education/learning', '知学堂课程');
  else if (action === 'account' && bridge && !accountBusy) {
    if (account === 'signed-in') {
      accountBusy = true;
      renderAccount();
      refreshVisibleStatus();
      bridge.postMessage({ type: 'sync' });
    } else bridge.postMessage({ type: 'login' });
  }
  else if (action === 'account-menu' && account === 'signed-in') setAccountMenu(accountMenu.hidden, true);
  else if ((action === 'sign-out' || action === 'switch-account') && bridge && account === 'signed-in' && !accountBusy) {
    accountBusy = accountChanging = true;
    discardEmbeddedShelves();
    renderAccount();
    bridge.postMessage({ type: 'account-reset', switchAccount: action === 'switch-account' });
  }
  else if (action === 'open-course') {
    const direct = course.lessons.find(item => playbackUrl(item) === course.url);
    if (bridge && direct && status(direct).enabled) watch(course, direct);
    else openOfficial(course.url, course.title);
  }
  else if (action === 'exit-player') exitPlayback();
  else if (action === 'course-agreement') bridge?.postMessage({ type: 'course-agreement', url: trigger.dataset.url });
  else if (action === 'toggle-remote-list' && remotePlayer) toggleRemoteList(trigger);
  else if (action === 'live-chat-pane') toggleRemoteChat();
  else if (action === 'original-player' && remotePlayer) {
    const current = remotePlayer;
    exitPlayback();
    openOfficial(playbackUrl(current.lesson), current.lesson.title, current.lesson);
  }
  else if (action === 'refresh-catalog') { requestCatalog(course, true); refreshVisibleStatus(); }
  else if (action === 'watch') watch(course, lesson);
  else if (action === 'select-chapter') {
    trigger.closest('.screen-chapters').querySelector('[data-selected]')?.removeAttribute('data-selected');
    trigger.setAttribute('data-selected', '');
  }
  else if (action === 'player-login' && remotePlayer) {
    remotePlayer.awaitingLogin = true;
    bridge?.postMessage({ type: 'login' });
  }
  else if (action === 'close-dialog') editor.close();
  else if (action === 'edit-course' && course && !course.demo) showEditor('course', course);
  else if (action === 'add-lesson' && course && !course.demo) showEditor('lesson', course);
  else if (action === 'edit-lesson' && lesson && !course.demo) showEditor('lesson', course, lesson);
  else if (action === 'delete-course' && course && !course.demo) showEditor(action, course);
  else if (action === 'delete-lesson' && lesson && !course.demo) showEditor(action, course, lesson);
  else if (action === 'hide-demo') {
    data.showDemo = false;
    if (persist()) toast('已隐藏演示课程');
    go('courses');
  } else if (action === 'toggle-list') {
    const list = document.querySelector('#player-list');
    setPlayerDirectory(trigger, list);
    demoDirectoryHidden = list.hidden;
  }
});

accountIdentity.closest('.account-profile').addEventListener('focusout', event => {
  if (!event.currentTarget.contains(event.relatedTarget)) setAccountMenu(false);
});

content.addEventListener('change', event => {
  if (event.target.id === 'unfinished-history') {
    unfinishedHistory = event.target.checked;
    refreshVisibleStatus();
  } else if (event.target.id === 'live-reminders') {
    data.liveReminders = event.target.checked;
    persist();
    checkLiveReminders();
  }
});

function playSelectedChapter(event) {
  const chapter = event.target.closest('.screen-chapter');
  if (!chapter || chapter.disabled) return;
  event.preventDefault();
  event.stopPropagation();
  const course = getCourse(chapter.dataset.course);
  watch(course, getLesson(course, chapter.dataset.id));
}

content.addEventListener('dblclick', playSelectedChapter);
content.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.repeat) playSelectedChapter(event);
});

document.addEventListener('change', event => {
  const command = { 'screen-seek': 'seek', 'screen-speed': 'speed' }[event.target.id];
  if (command) sendRemoteControl(command, Number(event.target.value));
  if (event.target.id === 'screen-quality' && event.target.value) sendRemoteControl('quality', event.target.value);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !accountMenu.hidden) {
    event.preventDefault();
    setAccountMenu(false, true);
    return;
  }
  if (editor.open || event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
  if (event.key === 'Escape') {
    if (event.repeat || (CSS.supports('selector(:open)') && event.target.closest('select:open'))) return;
    if (remotePlayer?.fullscreen) {
      event.preventDefault();
      fullscreenRemote(false);
    } else if (!document.fullscreenElement) {
      bridge?.postMessage({ type: 'restore-maximized-window' });
    }
    return;
  }
  if (!remotePlayer) return;
  if (event.key === 'Tab') {
    remotePlayer.keyboardNavigation = true;
    return;
  }
  if (!isPlaybackSettingShortcut(event) && (event.target.closest('input, select, textarea, [contenteditable="true"]') ||
      (remotePlayer.keyboardNavigation && event.target.closest('button')))) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const volumeStep = volumeKeyStep(key);
  if (volumeStep && remotePlayer.media?.canAdjustVolume) {
    event.preventDefault();
    adjustRemoteVolume(volumeStep);
    return;
  }
  const command = { ' ': 'toggle', ArrowLeft: 'back', ArrowRight: 'forward', Enter: 'fullscreen', f: 'fullscreen' }[key];
  if (!command) return;
  event.preventDefault();
  if (event.repeat && ['toggle', 'fullscreen'].includes(command)) return;
  sendRemoteControl(command);
});

function afterStartupFrame(complete) {
  const finish = () => {
    if (deadline === null) return;
    clearTimeout(deadline);
    deadline = null;
    complete();
  };
  // A covered WebView can delay animation frames until its native cover is removed.
  let deadline = setTimeout(finish, 90);
  requestAnimationFrame(() => requestAnimationFrame(finish));
}

bridge?.addEventListener('message', event => {
  const message = event.data;
  if (message.type === 'player-directory-layout' && playbackWindowTitle) receiveDirectoryLayout(message);
  if (message.type === 'notice') toast(message.text);
  if (message.type === 'player-state') remoteState(message);
  if (message.type === 'player-chat') remoteLiveChat(message);
  if (message.type === 'player-chat-result' && remotePlayer?.token === message.token) remotePlayer.chatComposer?.receive(message.receipt);
  if (message.type === 'lesson-info') remoteLessonInfo(message);
  if (message.type === 'lesson-materials') remoteLessonMaterials(message);
  if (message.type === 'player-input') remoteInput(message);
  if (message.type === 'player-replay' && remotePlayer?.token === message.token) {
    remotePlayer.live = false;
    if (remotePlayer.pane === 'chat') selectRemotePane('directory');
    document.querySelector('[data-action="live-chat-pane"]')?.remove();
    document.querySelector('#screen-pane-chat')?.remove();
    rememberReplay(remotePlayer.course, remotePlayer.lesson);
  }
  if (message.type === 'replay-found') {
    const course = getCourse(message.course);
    const lesson = course?.lessons.find(item => item.url === message.url);
    if (lesson?.state === 'ended') rememberReplay(course, lesson);
  }
  if (message.type === 'player-escape' && remotePlayer?.fullscreen) fullscreenRemote(false);
  if (message.type === 'syncing') {
    accountBusy = true;
    renderAccount();
    refreshVisibleStatus();
  }
  if (message.type === 'study-shelf-state' || message.type === 'study-shelf-height') {
    const shelf = [...embeddedShelfCache.values()].find(item => item.token === message.token);
    if (shelf) {
      if (message.type === 'study-shelf-state') {
        shelf.state = message.state;
        shelf.detail = Boolean(message.detail);
        if (shelf.detail) shelf.height = null;
      } else if (Number.isFinite(message.height) && message.height > 0) shelf.height = message.height;
      if (shelf === embeddedShelf) updateEmbeddedShelf();
    }
  }
  if (message.type === 'study-shelf-wheel' && embeddedShelf?.token === message.token &&
      embeddedShelf.state === 'ready' && Number.isFinite(message.delta) && !editor.open) {
    window.scrollBy({ top: message.delta, behavior: 'instant' });
  }
  if (message.type === 'account-reset-failed') {
    accountBusy = accountChanging = false;
    pendingCatalogs.clear();
    pendingCalendarCatalogs.clear();
    catalogRequests.clear();
    calendarCatalogRequests.clear();
    renderAccount();
    refreshVisibleStatus();
    queueCalendarCatalog();
    syncEmbeddedShelf();
    accountIdentity.focus({ preventScroll: true });
    toast('暂时无法退出知乎登录，请重试。');
  }
  if (message.type === 'account') {
    if (accountChanging && !message.reset) return;
    scheduleAccountFailed = message.state === 'unavailable';
    if (message.state === 'signed-out' || (message.state === 'signed-in' && accountProfile?.id &&
        message.profile?.id && message.profile.id !== accountProfile.id)) discardEmbeddedShelves();
    accountBusy = false;
    accountChanging = false;
    if (message.state === 'signed-out' && (message.reset || data.accountLibraryKey || data.imported.length)) {
      data.accountLibraryKey ||= 'local:legacy';
      data.accountSessionCleared = true;
      pendingCatalogs.clear();
      pendingCalendarCatalogs.clear();
      catalogRequests.clear();
      calendarCatalogRequests.clear();
      calendarCatalogFailures.clear();
      lastOfficial = undefined;
      courseQuery = '';
      systemCoursePage = 0;
      persist();
    }
    if (message.state !== 'unavailable' || account !== 'signed-in') account = message.state;
    if (message.state === 'signed-in') accountProfile = message.profile || null;
    else if (account !== 'signed-in') accountProfile = null;
    renderAccount();
    if (message.state === 'signed-in') {
      selectAccountLibrary(accountProfile);
      accountPartial = Boolean(message.partial);
      syncCourses(message.cards, accountPartial);
      if (message.announce && remotePlayer?.state === 'login' && remotePlayer.awaitingLogin) sendRemoteControl('retry');
      if (message.announce && !editor.open && page.view !== 'remote-player') {
        if (!embeddedShelfLogin) courseShelf = 'purchased';
        embeddedShelfLogin = false;
        go('courses');
      }
      else if (!editor.open && !['player', 'remote-player'].includes(page.view)) {
        if (page.view === 'home') {
          if (courseShelf === 'purchased') updateStatusMarkup(document.querySelector('#course-groups'), () => courseGroups(courseQuery));
          else if (document.querySelector('#study-shelf-viewport')) {
            updateStatusMarkup(document.querySelector('.library-followups'), () => courseGroups('', ['column', 'trial']));
          } else updateStatusMarkup(document.querySelector('#course-groups'), courseShelfContents);
          syncEmbeddedShelf();
          queueEmbeddedShelfPreload();
        }
        if (page.view === 'course' && !getCourse(page.course)) go('courses');
      }
      if (message.announce) toast(accountPartial ? '部分课程已更新，其余课程保留上次同步结果。' : `已同步 ${data.imported.length} 门知乎课程。`);
    } else {
      if (message.state === 'unavailable' && account !== 'signed-in' && !editor.open && page.view === 'home' && courseShelf !== 'purchased') {
        updateStatusMarkup(document.querySelector('#course-groups'), courseShelfContents);
      }
      if (message.state === 'signed-out' && !editor.open && !['player', 'remote-player'].includes(page.view)) {
        if (page.view === 'course' && !getCourse(page.course)) go('courses');
        else render();
      }
      if (message.announce) toast(message.state === 'signed-out' ? '知乎登录尚未完成，请重新登录。' : '暂时无法读取知乎已购课程，请稍后重试。');
      if (message.reset) {
        document.querySelector('#account-button').focus({ preventScroll: true });
        if (message.reset === 'logout') toast('已退出知乎登录');
      }
    }
    refreshVisibleStatus();
    queueCalendarCatalog();
    checkLiveReminders();
  }
  if (message.type === 'catalog-preview') {
    const course = getCourse(message.course);
    if (course?.synced && pendingCalendarCatalogs.has(course.id) && message.rows?.length) {
      syncLessons(course, message.rows, true);
      persist();
      refreshVisibleStatus();
      checkLiveReminders();
    }
  }
  if (message.type === 'catalog') {
    pendingCatalogs.delete(message.course);
    pendingCalendarCatalogs.delete(message.course);
    const course = getCourse(message.course);
    if (course?.synced) {
      const complete = !message.failed && !message.partial && (message.rows?.length || message.empty);
      if (complete) {
        course.catalogAt = Date.now();
        calendarCatalogFailures.delete(course.id);
      } else {
        calendarCatalogFailures.add(course.id);
        calendarCatalogRequests.set(course.id, Date.now());
      }
      if (message.detail) course.detail = mergeCourseInfo(course.detail, message.detail);
      if (message.rows?.length || message.empty) syncLessons(course, message.rows, !complete);
      course.partial = Boolean(message.partial);
      if (message.detail || message.rows?.length || message.empty) persist();
    }
    refreshVisibleStatus();
    queueCalendarCatalog();
    checkLiveReminders();
  }
  if (message.type === 'progress' && message.lesson === lastOfficial &&
      entries().some(({ lesson }) => lesson.id === message.lesson) &&
      Number.isFinite(message.position) && Number.isFinite(message.duration) &&
      message.duration > 0 && message.position >= 0 && message.position <= message.duration) {
    remember(message.lesson, { position: message.position, duration: message.duration });
  }
  if (message.type === 'viewer-closed' && ['home', 'history'].includes(page.view)) refreshVisibleStatus();
});

try {
  render();
  if (bridge) {
    renderAccount();
    afterStartupFrame(() => bridge.postMessage({ type: 'library-ready', storageMigrated: window.zhikeStorageMigrated === true }));
  } else {
    document.querySelector('#account-button').disabled = true;
    renderAccount();
  }
} catch (error) {
  bridge?.postMessage({ type: 'library-load-failed' });
  throw error;
}
setInterval(() => {
  refreshVisibleStatus();
  queueCalendarCatalog();
  checkLiveReminders();
}, 45000);
