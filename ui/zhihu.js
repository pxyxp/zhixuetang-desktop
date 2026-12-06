(operation, argument) => {
  'use strict';
  const text = node => (node?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 180);
  const centerPath = '/education/zhixuetang/learning-center';
  const canUsePage = location.protocol === 'https:' &&
    (location.hostname === 'zhihu.com' || location.hostname.endsWith('.zhihu.com'));
  if (!canUsePage) return null;
  const liveRoom = /^\/xen\/training\/live\/room\/\d+\/\d+\/?$/;
  const liveReplay = /^\/xen\/training\/live\/(?:replay|record)\/[^/]+/;

  function courseUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value, location.href);
      if (url.protocol === 'https:' && !url.port && !url.username && !url.password &&
          (url.hostname === 'zhihu.com' || url.hostname.endsWith('.zhihu.com')) &&
          (/^\/(?:education\/|xen\/(?:market|udr)\/)/.test(url.pathname) || liveRoom.test(url.pathname) || liveReplay.test(url.pathname)) &&
          url.pathname !== centerPath && url.pathname !== '/education/learning') {
        url.hash = '';
        return url.href;
      }
    } catch { /* The page may contain app-only links. */ }
    return '';
  }

  function visible(node) {
    return !!node && node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
  }

  function bindStudyShelf(root) {
    const bridge = window.chrome?.webview;
    if (!bridge || document.documentElement.hasAttribute('data-zhike-shelf-events')) return;
    document.documentElement.setAttribute('data-zhike-shelf-events', '');

    if (root) {
      let previous = 0;
      const measure = () => {
        const height = Math.ceil(root.getBoundingClientRect().height);
        if (height === previous || height <= 0) return;
        previous = height;
        bridge.postMessage({ type: 'study-shelf-height', height: Math.min(height, 100000) });
      };
      new ResizeObserver(measure).observe(root);
      measure();
    }

    const canScroll = (element, down) => down ? element.scrollHeight - element.clientHeight - element.scrollTop > 1 : element.scrollTop > 1;
    document.addEventListener('wheel', event => {
      if (!event.isTrusted || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
          !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const path = event.composedPath().filter(node => node instanceof Element);
      if (path.some(node => node.matches('select, input[type="number"], dialog[open], [aria-modal="true"]'))) return;
      const down = event.deltaY > 0;
      const page = document.scrollingElement;
      if ((page && canScroll(page, down)) || path.some(node => node !== page &&
          /^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY) && canScroll(node, down))) return;
      event.preventDefault();
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
      bridge.postMessage({ type: 'study-shelf-wheel', delta: Math.max(-1600, Math.min(1600, pixels)) });
    }, { passive: false });
  }

  if (operation === 'study-shelf-events') {
    bindStudyShelf();
    return true;
  }

  if (operation === 'study-shelf') {
    const labels = { learn: '最近学习', exam: '题库', media: '学习资料' };
    const label = Object.hasOwn(labels, argument) ? labels[argument] : '';
    if (!label || location.hostname !== 'www.zhihu.com' || location.pathname !== centerPath) return null;
    const courseRecord = document.querySelector('[class*="CourseRecord-module-root_"]');
    const tabs = courseRecord?.querySelector('[class*="Tab-module-root_"]');
    const view = tabs?.lastElementChild;
    const active = tabs?.querySelector('[class*="Tab-module-activityTabItemLabel_"]');
    const isRequestedTab = active && [...active.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim() === label);
    if (!view?.firstElementChild || !isRequestedTab) return null;
    const loginButton = document.querySelector('[class*="TopNavBar-module-loginBtn_"]');
    const signedOut = view.querySelector('[class*="Learned-module-unLogIn_"], [class*="Media-module-unLogIn_"]');
    if (visible(loginButton) || signedOut) return 'signed-out';

    // Keep the live React view and its handlers. The desktop supplies the surrounding navigation.
    for (let current = view; current && current !== document.body; current = current.parentElement) {
      if (current.parentElement !== document.body) {
        for (const sibling of current.parentElement.children) {
          if (sibling !== current) sibling.style.setProperty('display', 'none', 'important');
        }
      }
      for (const [key, value] of Object.entries({ width: '100%', 'min-width': '0', 'max-width': 'none',
        height: 'auto', 'min-height': '0', margin: '0', padding: '0', display: 'block', overflow: 'visible' })) {
        current.style.setProperty(key, value, 'important');
      }
    }
    for (const node of [document.documentElement, document.body]) {
      node.style.setProperty('min-width', '0', 'important');
      node.style.setProperty('margin', '0', 'important');
      node.style.setProperty('background', '#fff', 'important');
    }
    view.setAttribute('data-zhike-study-content', '');
    const layout = new CSSStyleSheet();
    layout.replaceSync(`
      [data-zhike-study-content] [class*="FixedLayer-module-fixMode_"] {
        position: static !important; inset: auto !important; width: auto !important; z-index: auto !important;
      }
      [data-zhike-study-content] div:empty:has(+ [class*="FixedLayer-module-fixMode_"]) { display: none !important; }
      [data-zhike-study-content] > :first-child { margin-block: 0 !important; padding-block: 0 !important; }
      [data-zhike-study-content] :is([class*="Learned-module-tabTitleWrapper_"], [class*="Media-module-tabTitleWrapper_"]) {
        margin-block-start: 0 !important; padding-block-start: 0 !important;
      }
      [data-zhike-study-content] :is([class*="Learned-module-tabContent_"], [class*="Media-module-tabContent_"]) {
        margin-block-end: 0 !important; padding-block-end: 0 !important;
      }
    `);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, layout];
    view.style.setProperty('display', 'flow-root', 'important');
    window.scrollTo(0, 0);
    bindStudyShelf(view);
    return 'ready';
  }

  function pageState() {
    try {
      const field = document.querySelector('textarea#resolved');
      return field ? JSON.parse(field.value).appContext?.__connectedAutoFetch : null;
    } catch { return null; }
  }

  if (operation === 'check-replay' || operation === 'open-replay') {
    if (!liveRoom.test(location.pathname) && !/^\/education\/web\/live-student\/\d+\/?$/.test(location.pathname)) return null;
    const selector = 'button, a[href], [role="button"], [class*="Intro-replayBtn-"], [class*="-replayBtn_"], [class*="-goReplay_"]';
    const button = [...document.querySelectorAll(selector)].find(node =>
      visible(node) && !node.disabled && node.getAttribute('aria-disabled') !== 'true' &&
      /^(?:点击|立即|去)?(?:查看|观看|播放|看|打开)回放$/.test(text(node)));
    if (!button) return null;
    if (operation === 'open-replay') {
      button.click();
      return true;
    }
    const modern = window.__INITIAL_DATA__?.livestreamInfo?.livestream?.replay;
    const url = [button.getAttribute('href'), pageState()?.['training-live']?.data?.roomInfo?.replayUrl,
      modern?.hasPublish ? modern.replayUrl : null].map(courseUrl).find(value => value && value !== courseUrl(location.href));
    return { available: true, url: url || '' };
  }

  function imageUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value, location.href);
      return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
        (url.hostname === 'zhimg.com' || url.hostname.endsWith('.zhimg.com')) ? url.href : '';
    } catch { return ''; }
  }

  function readImage(node) {
    return imageUrl(node?.getAttribute('data-original')) || imageUrl(node?.getAttribute('data-src')) ||
      imageUrl(node?.currentSrc) || imageUrl(node?.getAttribute('src'));
  }

  function learningProfile(user, avatar) {
    const panel = user?.closest('[class*="Achievement-module-userRecord_"]') ||
      document.querySelector('[class*="Achievement-module-userRecord_"]');
    const labels = new Map([
      ['课程学习时长', 'minutes'], ['已学课程', 'courses'], ['已学课程小节', 'lessons'],
      ['已读回答、文章', 'read'], ['已读回答', 'answers'], ['已读文章', 'articles']
    ]);
    const stats = {};
    for (const row of panel?.querySelectorAll('[class*="Achievement-module-item_"]') || []) {
      const key = labels.get(text(row.querySelector('[class*="Achievement-module-label_"]')));
      const number = text(row.querySelector('[class*="Achievement-module-num_"]')).replace(/[\s,，]/g, '');
      if (key && /^\d+$/.test(number) && Number.isSafeInteger(Number(number))) stats[key] = Number(number);
    }
    const id = window.__INITIAL_DATA__?.self?.id;
    return {
      ...(typeof id === 'string' || Number.isSafeInteger(id) ? { id: String(id) } : {}),
      name: visible(user) && text(user) !== '登录' ? text(user) : '',
      avatar: readImage(panel?.querySelector('[class*="Achievement-module-Img_"]')?.querySelector('img')) ||
        readImage(panel?.querySelector('img[class*="Achievement-module-Img_"]')) ||
        readImage(avatar?.matches('img') ? avatar : avatar?.querySelector('img')),
      stats
    };
  }

  function courseProgress(label) {
    const fraction = /(?:已完成|已学习|已学)\s*(\d+)\s*[/／]\s*(\d+)/.exec(label);
    const completed = fraction?.[1] || /(?:已完成|已学习|已学|已看完)\s*(\d+)\s*[节讲]/.exec(label)?.[1];
    const total = fraction?.[2] || /(?:共计?|总计)\s*(\d+)\s*[节讲]/.exec(label)?.[1];
    return { completed: completed === undefined ? null : Number(completed), total: total === undefined ? null : Number(total) };
  }

  function courseIntro(value) {
    if (typeof value !== 'string' || !value.trim()) return {};
    const parsed = new DOMParser().parseFromString(value, 'text/html');
    parsed.querySelectorAll('script, style, iframe, object, template').forEach(node => node.remove());
    const introImages = [...new Set([...parsed.querySelectorAll('img')].map(readImage).filter(Boolean))].slice(0, 8);
    parsed.querySelectorAll('p, div, li, h1, h2, h3, h4, br').forEach(node => node.after('\n'));
    const introduction = (parsed.body.textContent || '').replace(/[^\S\r\n]+/g, ' ')
      .replace(/\s*\n\s*/g, '\n').trim().slice(0, 10000);
    return { introduction, introImages };
  }

  function customerPhone() {
    const contact = document.querySelector('[class*="CustomerCall-ask-"], [class*="OrderedLayout-customerCall-"]');
    return /客服电话\s*[:：]?\s*([\d-]{7,20})/.exec(text(contact))?.[1];
  }

  function courseDetails(product) {
    const course = product?.base?.course || product?.courseData?.baseInfo || {};
    const details = product?.courseData?.detailInfo || {};
    const sku = product?.skuInfo || {};
    const teachers = Array.isArray(course.teacher) ? course.teacher : [];
    const authors = courseAuthors(product?.extInfo?.course?.authors || teachers);
    const descriptions = [course.description, details.introduction, sku.description?.content, course.desc];
    const intro = courseIntro(descriptions.find(value => typeof value === 'string' && value.trim()));
    const total = course.onlineSectionCount ?? course.sectionCount ?? product?.catalog?.paging?.total;
    return {
      cover: imageUrl(course.wideCoverImage || course.narrowCoverImage || course.cover) || imageUrl(sku.artworks?.defaultArtwork),
      teacher: authors.map(author => author.name).join('、').slice(0, 150),
      teacherImage: authors[0]?.avatar,
      total: Number.isSafeInteger(total) ? total : null,
      authors,
      servicePhone: customerPhone(),
      ...purchaseInfo(details.purchaseNote || sku.description?.notice),
      ...intro
    };
  }

  function courseAuthors(rows) {
    return (Array.isArray(rows) ? rows : []).slice(0, 12).map(row => {
      const name = typeof row === 'string' ? row : row?.user?.name || row?.nickname || row?.name;
      const avatar = imageUrl(row?.user?.avatarUrl || row?.avatar_url || row?.avatar);
      const headline = row?.user ? row.bio || row.user.headline : row?.brief;
      const bio = row?.user ? row.career : row?.detail;
      return { name: String(name || '').trim().slice(0, 100), avatar,
        headline: courseIntro(headline).introduction?.slice(0, 250), bio: courseIntro(bio).introduction?.slice(0, 3000) };
    }).filter(author => author.name);
  }

  function purchaseInfo(value) {
    const markup = (Array.isArray(value) ? value.filter(item => typeof item === 'string').join('\n') : value) || '';
    if (typeof markup !== 'string') return {};
    const document = new DOMParser().parseFromString(markup, 'text/html');
    const agreements = [...document.querySelectorAll('a[href]')].map(node => ({
      title: text(node), url: courseUrl(node.getAttribute('href'))
    })).filter(item => item.title && item.url && /\/payment-agreement\//.test(new URL(item.url).pathname)).slice(0, 6);
    return { purchase: courseIntro(markup).introduction, agreements };
  }

  if (operation === 'lesson-materials' || operation === 'open-material') {
    const initial = pageState()?.trainingVideo?.data?.videoInfo;
    const initialFiles = (Array.isArray(initial?.fileList) ? initial.fileList : []).slice(0, 80).map((file, index) => {
      const name = String(file?.fileName || '').trim().slice(0, 260);
      return { id: `${index}:${name}`, name, size: Number(file?.fileSize), downloadable: initial.canDownloadSectionFile === true };
    }).filter(file => file.name);
    const fallback = initialFiles.length ? { state: 'ready', files: initialFiles, provisional: true } : null;
    const panel = document.querySelector('[class*="Material-root-"]');
    if (!panel) {
      const tab = [...document.querySelectorAll('button, [role="tab"], [class*="Tabs-title-"]')].find(node => text(node) === '小节资料');
      if (tab && !tab.disabled && tab.getAttribute('aria-disabled') !== 'true') tab.click();
      return operation === 'open-material' ? 'waiting' : fallback;
    }

    // The official tab can hydrate a newer list than the initial page payload.
    const fiberKey = Object.keys(panel).find(key => key.startsWith('__reactFiber$'));
    let fiber = panel[fiberKey];
    let currentInfo;
    for (let depth = 0; fiber && depth < 12; depth++, fiber = fiber.return) {
      const info = fiber.memoizedProps?.videoInfo;
      if (Array.isArray(info?.fileList)) { currentInfo = info; break; }
    }
    const officialFiles = currentInfo?.fileList || initial?.fileList;
    const rows = [...panel.querySelectorAll('[class*="Material-materialItem-"]')].slice(0, 80).map((node, index) => {
      const name = (node.querySelector('[class*="Material-materialName-"]')?.textContent || '').trim().slice(0, 260);
      const knownFile = Array.isArray(officialFiles) && officialFiles.find(file => String(file?.fileName || '').trim().slice(0, 260) === name);
      const permission = currentInfo?.canDownloadSectionFile ?? (knownFile ? initial?.canDownloadSectionFile : undefined);
      const sizeLabel = text(node.querySelector('[class*="Material-materialSize-"]'));
      const downloadable = permission !== false && !node.disabled && node.getAttribute('aria-disabled') !== 'true';
      return { node, file: { id: `${index}:${name}`, name, size: Number(knownFile?.fileSize),
        sizeLabel: /^\d+(?:\.\d+)?\s*(?:B|[KMGT]B)$/i.test(sizeLabel) ? sizeLabel : '', downloadable } };
    }).filter(row => row.file.name);

    if (operation === 'open-material') {
      const row = rows.find(row => row.file.id === argument);
      if (!row?.file.downloadable) return 'unavailable';
      row.node.click();
      return 'requested';
    }
    if (rows.length) return { state: 'ready', files: rows.map(row => row.file) };
    if (fallback) return fallback;
    if (/(?:本|当前)小节\s*(?:暂时?|目前)?\s*(?:没有|暂无|无)\s*(?:学习)?资料/.test(text(panel))) return { state: 'empty' };
    return null;
  }

  if (operation === 'lesson-info') {
    const training = pageState()?.trainingVideo?.data;
    if (!training?.videoInfo) return null;
    const { product } = training;
    const sku = product?.sku || {};
    return { detail: {
      authors: courseAuthors(product?.course?.teachers),
      keypoint: courseIntro(sku.key_point).introduction,
      ...courseIntro(sku.content), ...purchaseInfo(sku.notices), servicePhone: customerPhone()
    } };
  }

  if (operation === 'account' || operation === 'next-account' || operation.startsWith('scroll-account-')) {
    if (location.hostname !== 'www.zhihu.com' || location.pathname !== centerPath ||
        new URL(location.href).searchParams.get('type') !== 'purchased') return null;
    const bought = document.querySelector('[class*="PcContentBought-module-rightContent_"]');
    if (!visible(bought)) return null;
    if (visible(bought.querySelector('[class*="PcContentBought-module-unLogIn_"]'))) return { state: 'signed-out' };
    const avatar = document.querySelector('[class*="TopNavBar-module-avatar_"]');
    const user = document.querySelector('[class*="Achievement-module-userName_"]');
    if (visible(document.querySelector('[class*="TopNavBar-module-loginBtn_"]')) ||
        (!visible(avatar) && (!visible(user) || !text(user) || text(user) === '登录'))) return null;
    const content = bought.querySelector('[class*="PcContentBought-module-contentContainer_"]');
    const empty = visible(bought.querySelector('[class*="PcContentBought-module-noCourse_"]'));
    if (!visible(content) && !empty) return null;
    const next = content?.querySelector('[class*="VideoCourseList-module-rightArrow_"][data-disabled="false"]');
    const sections = [...(content?.querySelectorAll('[class*="Experience-module-article_"]') || [])];
    if (operation.startsWith('scroll-account-')) {
      const section = sections[Number(operation.at(-1))];
      const end = section?.lastElementChild;
      if (!visible(end)) return false;
      end.scrollIntoView({ block: 'end', behavior: 'instant' });
      return true;
    }
    if (operation === 'next-account') {
      if (!visible(next)) return false;
      next.click();
      return true;
    }
    if (visible(content?.querySelector('[class*="VideoCourseList-module-isLoadingWrapper_"]'))) return null;
    const cards = [...bought.querySelectorAll('a[class*="VideoCourseCard-module-title_"], a[class*="systemVideoCourseCard-module-title_"]')]
      .filter(visible).map(node => {
        const section = node.closest('[class*="Experience-module-article_"]');
        const label = text(section?.querySelector('[class*="Experience-module-title_"]'));
        const system = node.matches('[class*="systemVideoCourseCard-module-title_"]') ||
          node.closest('[class*="VideoCourseList-module-videoCourse_"]');
        const category = system ? 'system' : label === '付费专栏' ? 'column' : label === '体验课' ? 'trial' : '';
        const card = node.closest('[class*="VideoCourseCard-module-videoCourseCard_"], [class*="systemVideoCourseCard-module-videoCourseCard_"]');
        const cover = card?.querySelector('[class*="-module-cover_"] img, img[class*="-module-coverImg_"]');
        const teacher = card?.querySelector('[class*="-module-author_"]');
        const records = card?.querySelector('[class*="-module-records_"]');
        const progress = text(card?.querySelector('[class*="-module-tipsText_"], [class*="-module-tips_"]')) || text(records);
        const live = Boolean(card?.querySelector('[class*="-module-playingIcon_"]')) || /正在直播|直播中/.test(progress);
        const countdown = /距离(?:开播|直播)(?:还有|还剩|剩余)\s*[\d.]+\s*(?:天|小时|分钟|秒)(?:\s*\d+\s*(?:小时|分钟|秒)){0,2}/.exec(progress)?.[0];
        const action = text(card?.querySelector('[class*="-module-buttonLearning_"], [class*="-module-buttonLearned_"]'));
        return {
          title: text(node), url: courseUrl(node.getAttribute('href')), category,
          cover: readImage(cover), teacher: text(teacher), teacherImage: readImage(teacher?.querySelector('img')),
          action, liveHint: live ? '正在直播' : countdown || '', ...courseProgress(progress)
        };
      })
      .filter(card => card.title && card.url);
    return {
      state: 'signed-in', empty, cards, more: visible(next),
      profile: learningProfile(user, avatar),
      page: text(content?.querySelector('[class*="VideoCourseList-module-page_"]')),
      experience: sections.map(section => section.querySelectorAll('a[class*="VideoCourseCard-module-title_"]').length)
    };
  }

  if (operation === 'catalog' || operation === 'next-catalog') {
    if (!/\/(?:education|xen)\//.test(location.pathname)) return null;
    const displayed = document.querySelector('[class*="Catalog-root-"]');
    if (operation === 'next-catalog') {
      if (visible(displayed)) {
        displayed.lastElementChild?.scrollIntoView({ block: 'end', behavior: 'instant' });
        window.scrollTo(0, document.body.scrollHeight);
        return true;
      }
      const tab = [...document.querySelectorAll('[class*="Tabs-tab-"]')].find(node => text(node) === '目录' && visible(node));
      tab?.click();
      return Boolean(tab);
    }
    const source = pageState();
    const product = source?.['sku-detail']?.data || source?.['course-detail']?.data || source?.['light-course']?.data;
    const detail = courseDetails(product);
    const firstPage = product?.catalog?.data;
    const rows = Array.isArray(firstPage) ? [...firstPage] : [];
    // The page lazy-loads its own additional catalog rows. Read only the data
    // assigned to each rendered course cell, since some cells have no href.
    for (const cell of displayed?.querySelectorAll('[class*="SectionCell-root-"]') || []) {
      if (!visible(cell)) continue;
      const fiberKey = Object.keys(cell).find(key => key.startsWith('__reactFiber$'));
      let fiber = fiberKey ? cell[fiberKey] : null;
      for (let depth = 0; fiber && depth < 12; depth++, fiber = fiber.return) {
        const data = fiber.memoizedProps?.data;
        if (data?.url && data?.title && data?.type) { rows.push(data); break; }
      }
    }
    const lessons = rows.map(item => {
      const url = courseUrl(item.url);
      const title = String(item.title || '').trim().slice(0, 180);
      if (!title || !url) return null;
      const labels = item.status || {};
      const label = String(labels.text || '').slice(0, 55);
      const pathname = new URL(url).pathname;
      const live = item.type === 'live_stream' || pathname.startsWith('/education/web/live-student/') || liveRoom.test(pathname);
      const seconds = Number(labels.startAt || 0);
      const started = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
      const liveStatus = labels.livestreamStatus;
      const current = labels.isLiveStreaming || /正在直播|直播中/.test(label) || ['living', 'live_streaming'].includes(liveStatus);
      const replayPending = /(?:回放|回看)(?:正在)?(?:生成中|处理中|制作中|准备中|待生成)|(?:正在|等待)生成回放/.test(label);
      const replayUnavailable = /(?:暂无|没有|未提供|不提供|不支持)(?:直播)?(?:回放|回看)|(?:回放|回看)(?:不可用|失效|已过期|暂不可看)/.test(label);
      const replay = !replayPending && !replayUnavailable && /回放|回看/.test(label);
      const ended = liveStatus === 'ended' || /已结束/.test(label);
      const clock = (!live || replay) && /(?:^|·)\s*((?:\d+:)?\d+:[0-5]\d)\s*(?:$|·)/.exec(label)?.[1];
      const duration = clock ? clock.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0) : 0;
      return {
        title, url, kind: live ? 'live' : 'recorded', start: started, duration,
        state: !live ? 'ready' : current ? 'live' : replay ? 'ready' :
          replayPending ? 'replay-pending' : replayUnavailable ? 'replay-unavailable' : ended ? 'ended' : 'upcoming',
        chapter: String(item.chapter?.title || '').slice(0, 120)
      };
    }).filter(Boolean);
    if (lessons.length) {
      const distinct = [...new Map(lessons.map(lesson => [lesson.url, lesson])).values()];
      return { lessons: distinct, detail, more: Number(product?.catalog?.paging?.total || 0) > distinct.length };
    }
    const sku = courseUrl(product?.base?.sku?.url);
    const alternates = [...document.querySelectorAll('a[href*="/education/web/"], a[href*="/education/zhixuetang/"], a[href*="/training/training-video/"], a[href*="/xen/training/live/room/"]')]
      .filter(node => visible(node) && node.closest('[class*="Catalog"], [class*="SectionList"], [class*="Chapter"]'))
      .map(node => {
        const url = courseUrl(node.getAttribute('href'));
        const live = url && /\/(?:live-student|live\/room)\//.test(new URL(url).pathname);
        return { title: text(node), url, kind: live ? 'live' : 'recorded', state: live ? 'upcoming' : 'ready' };
      })
      .filter(row => row.title && row.url && row.url !== courseUrl(location.href));
    const next = sku !== courseUrl(location.href) ? sku : '';
    const total = product?.catalog?.paging?.total;
    const empty = !next && !alternates.length && Array.isArray(firstPage) && !firstPage.length && (total === 0 || total === '0');
    return { lessons: [...new Map(alternates.map(row => [row.url, row])).values()], detail, next, empty };
  }

  if (operation === 'focus') {
    const player = [...document.querySelectorAll('video')].sort((a, b) => b.clientWidth - a.clientWidth).find(node => node.clientWidth >= 220 && node.clientHeight >= 120);
    if (!player) return false;
    for (const nav of document.querySelectorAll('[class*="TopNavBar-module-root_"], [class*="VideoHeader-module-root_"]')) {
      if (!nav.contains(player)) nav.style.setProperty('display', 'none', 'important');
    }
    player.scrollIntoView({ block: 'start', behavior: 'instant' });
    return true;
  }
  return null;
}
