'use strict';

window.designNetwork = function (container, onPick, onFind, onZoom, onTopic, onLayoutChange, onCount) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  container.classList.add('atlasMap');
  container.append(canvas);
  container.setAttribute('aria-label', tr('Reference map. Pick a topic, drag images to arrange them, or drag the background to pan.', '관계도. 주제를 눌러 좁히고 키워드를 추가하세요. 사진을 끌어 배치하고 빈 곳을 끌어 지도를 이동합니다.', 'マップ。テーマを選び、画像をドラッグして配置します。背景をドラッグすると移動します。'));
  const palette = ['#ffc486','#9dbbd5','#8bc7b7','#df9e88','#c3afe2','#d9cb8f','#abbe8b','#e29da7','#98c9d1'];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const photos = new Map(), shown = new Map(), frequencies = new Map();
  const positions = new Map();
  let storageKey, scopedTopic, photoDrag;
  let width = 0, height = 0, zoom = 1, dx = 0, dy = 0, frame = 0;
  let records = [], terms = [], selected, topics = [], branches = [], links = [], candidates = [];

  function loadLayout(scopeKey) {
    storageKey = 'design-map:layout:v1:' + scopeKey;
    positions.clear();
    let failed = false;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const ids = new Set(records.map(r => r.id));
        for (const [id, xy] of Object.entries(JSON.parse(saved))) {
          if (ids.has(id) && Array.isArray(xy) && xy.length === 2 && xy.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) {
            positions.set(id, xy);
          }
        }
      }
    } catch { failed = true; }
    onLayoutChange(positions.size, failed);
  }

  function saveLayout() {
    let failed = false;
    try {
      if (positions.size) localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(positions)));
      else localStorage.removeItem(storageKey);
    } catch { failed = true; }
    onLayoutChange(positions.size, failed);
  }

  // Partition each topic by recurring terms. Every leaf belongs to just one sector.
  function sectors(cards) {
    const left = new Set(cards), parts = [];
    const limit = Math.min(10, Math.round(Math.sqrt(cards.length / 3)));
    for (let i = 0; i < limit && left.size >= 3; i++) {
      const counts = new Map();
      for (const r of left) {
        for (const tag of r.tags) {
          if (!terms.includes(tag) && tag !== r.topic) counts.set(tag, (counts.get(tag) || 0) + 1);
        }
      }
      let tag, best = 0;
      const target = Math.max(3, left.size / (limit - i));
      for (const [t, n] of counts) {
        const score = Math.min(n, target * target / n);
        if (n > 1 && score > best) { tag = t; best = score; }
      }
      if (!tag) break;
      const items = [...left].filter(r => r.tags.includes(tag));
      items.forEach(r => left.delete(r));
      parts.push({ tag, items });
    }
    if (left.size) parts.push({ items: [...left] });
    return parts;
  }

  function place(topic, seed) {
    // Small phone screens need clear space on either side of the topic label.
    const twoRows = width < 540 && scopedTopic && topic.cards.length <= 9;
    const parts = twoRows ? [{items:topic.cards}] : sectors(topic.cards);
    const n = topic.cards.length + parts.filter(p => p.tag).length;
    // A golden-angle disk gives even spacing without simulation. Angular order keeps related images together.
    const points = Array.from({ length: n }, (_, i) => {
      if (twoRows) {
        const split = Math.ceil(n / 2), first = i < split;
        const col = first ? i : i - split, columns = first ? split : n - split;
        return {a:i, radius:1, x:width * (col + .5) / columns, y:height * (first ? .22 : .69)};
      }
      const a = n <= 14 ? Math.PI * (2 * i / n - .5) + seed * .27 : i * 2.399963 + seed;
      const radius = n <= 14 ? .74 : Math.sqrt((i + .75) / n);
      const offset = radius * Math.sin(a);
      const y = topic.compact ? 1.08 + (n === 1 ? 0 : .51 * offset) : offset;
      return { a: Math.atan2(Math.sin(a), Math.cos(a)), radius,
        x: topic.x + topic.rx * radius * Math.cos(a), y: topic.y + topic.ry * y };
    }).sort((a, b) => a.a - b.a);
    // Small result sets fit on one ring. Allow room for the widest and tallest photo shapes.
    if (n <= 14) {
      for (const p of points) {
        p.clearance = Math.min(...points.filter(q => q !== p).map(q =>
          Math.max(Math.abs(p.x - q.x) / 1.1, Math.abs(p.y - q.y) / 1.17))) - 11;
      }
    }
    let start = 0;
    for (const { tag, items } of parts) {
      const end = start + items.length + Number(!!tag);
      const slots = points.slice(start, end).sort((a, b) => a.radius - b.radius);
      start = end;
      let parent = topic;
      if (tag) {
        const [p] = slots.splice(Math.floor(slots.length * .22), 1);
        parent = { ...p, topic, text: tag, count: items.length };
        branches.push(parent);
      }
      // Keep representative photos on the outer band when all sectors are visible.
      slots.sort((a, b) => Math.abs(a.radius - .8) - Math.abs(b.radius - .8));
      items.forEach((r, i) => {
        const p = { ...slots[i], topic, parent, r, rank: i, shape: (photos.size + seed) % 5 };
        const xy = positions.get(r.id);
        if (xy) { p.x = xy[0] * width; p.y = xy[1] * height; }
        photos.set(r.id, p);
      });
    }
  }

  function layout() {
    topics = []; branches = []; links = []; photos.clear();
    if (!records.length) { candidates = []; return; }
    const sets = new Map();
    for (const r of records) {
      const key = r.topic || r.board || '내 사진';
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key).push(r);
    }
    const groups = [...sets.entries()].sort((a, b) => b[1].length - a[1].length);
    const n = groups.length, w = Math.max(1, width - 14), h = Math.max(1, height - (width < 800 ? 68 : 38));
    const rows = clamp(Math.round(Math.sqrt(n * 1.45 * h / w)), 1, n);
    const cells = [];
    for (let j = 0; j < rows; j++) {
      const cols = Math.round((j + 1) * n / rows) - Math.round(j * n / rows);
      const cw = w / cols, ch = h / rows;
      const compact = cw < 235 && (ch < 155 || width < 540);
      for (let i = 0; i < cols; i++) {
        const x = 7 + cw * (i + .5 + (!compact && cols > 1 ? .042 * Math.sin(j * 4 + i * 1.9) : 0));
        const y = 8 + ch * (j + .5 + (compact ? -.213 : rows > 1 ? .069 * Math.sin(i * 3.5 + j * 2.2 + 1.3) : 0));
        cells.push({ x, y, compact, rx: cw * .421, ry: ch * .395, dist: Math.hypot(x / width - .5, y / height - .5) });
      }
    }
    cells.sort((a, b) => a.dist - b.dist);
    groups.forEach(([text, cards], i) => {
      const topic = { ...cells[i], text, cards, tint: palette[i % palette.length], tags: new Set(cards.flatMap(r => r.tags)) };
      topics.push(topic);
      const neighbors = topics.slice(0, -1).filter(t => [...t.tags].some(k => topic.tags.has(k)));
      const distance = t => Math.hypot(t.x - topic.x, t.y - topic.y);
      for (const peer of neighbors.sort((a, b) => distance(a) - distance(b)).slice(0, 2)) links.push([topic, peer]);
      place(topic, i);
    });
    candidates = [...photos.values()].sort((a, b) => a.rank - b.rank);
  }

  function makeButton(p) {
    const el = document.createElement('button');
    el.type = 'button';
    if (p.r) {
      el.className = 'atlasPhoto';
      el.dataset.id = p.r.id;
      const img = new Image();
      img.alt = el.title = p.r.title;
      img.decoding = 'async';
      img.draggable = false;
      img.src = previewUrl(p.r);
      el.append(img);
      el.onclick = () => onPick(p.r.id);
    } else {
      const tag = document.createElement('span');
      tag.textContent = p.text;
      if (p.cards) {
        const count = document.createElement('small');
        count.textContent = p.cards.length;
        el.className = 'atlasTopic';
        el.style.setProperty('--tint', p.tint);
        el.append(document.createElement('i'), tag, count);
        el.title = p.text + ' · ' + countText(p.cards.length) + (scopedTopic === p.text ? tr(' · Zoom in',' 확대',' 拡大') : tr(' · Explore','만 보기',' を表示'));
        el.onclick = () => {
          if (scopedTopic !== p.text) return onTopic(p.text);
          const target = p.compact ? { x: p.x, y: p.y + .54 * p.ry } : p;
          center(target, 1.6);
        };
      } else {
        el.className = 'atlasTag';
        el.title = p.text + tr(' · Add to see ',' 추가 시 ',' を追加すると ') + countText(onCount(p.text));
        el.append(tag);
        el.onclick = () => onFind(p.text);
      }
    }
    container.append(el);
    return el;
  }

  function draw() {
    frame = 0;
    if (!width || !height || container.hidden) return;
    const x = p => width / 2 + dx + (p.x - width / 2) * zoom;
    const y = p => height / 2 + dy + (p.y - height / 2) * zoom;
    const active = photos.get(selected), moving = photoDrag?.p;
    const visible = new Set();
    const occupied = new Map(), quota = new Map();
    for (const topic of topics) {
      // Summarize dense topics at the overview level, then reveal their images progressively.
      const slots = Math.max(4, topic.rx * topic.ry / 2650);
      quota.set(topic, topic.cards.length <= 9 ? 9 : Math.round(slots * zoom ** 3));
    }
    // Cull before creating image elements. Keep a small screen-space index to prevent overlaps.
    function show(p) {
      const u = x(p), v = y(p);
      if (u < -105 || v < -90 || u > width + 105 || v > height + 90) return;
      const topic = p.topic || p, size = Math.min(topic.rx, topic.ry * 1.4);
      const manual = p.r && (p === moving || positions.has(p.r.id));
      let w, h, font;
      if (p.r) {
        if (!manual && quota.get(topic) <= 0) return;
        const cap = topic.cards.length <= 9 ? Math.min(158, (width < 540 ? .54 : .78) * topic.ry) :
          scopedTopic ? clamp(size * .24, 80, 116) : 72;
        const base = clamp(size * .63, 24, Math.min(cap, p.clearance ?? Infinity));
        const side = Math.min(155, base * Math.pow(zoom, .55)) * (p.rank ? .84 : 1);
        w = side * [1, .84, 1.1, .94, .88][p.shape];
        h = side * [1.04, 1.17, .86, 1, 1.09][p.shape];
      } else {
        font = p.cards ? clamp(size * .19 * Math.sqrt(zoom), 11, width < 540 && topics.length > 1 && zoom <= 1 ? 11 : 15) : 12;
        ctx.font = '600 ' + font + 'px "Noto Sans KR","Malgun Gothic",sans-serif';
        w = Math.min(p.cards ? clamp(p.rx * 2.05 * zoom, 80, 245) : 160,
          ctx.measureText(p.text).width + (p.cards ? 46 + String(p.cards.length).length * 7 : 21));
        h = p.cards ? font + 19 : 26;
      }
      if (!manual && zoom === 1 && !dx && !dy && (u < w/2 + 2 || u > width - w/2 - 2 || v < h/2 + 2 || v > height - h/2 - 2)) return;
      const l = u - w/2 - 4, r = u + w/2 + 4, t = v - h/2 - 4, b = v + h/2 + 4;
      if (!manual && l < (width < 540 ? 143 : 188) && b > height - (width < 540 ? 43 : 53)) return;
      const cells = [];
      for (let i = Math.floor(l/100); i <= Math.floor(r/100); i++) {
        for (let j = Math.floor(t/100); j <= Math.floor(b/100); j++) {
          const key = i * 10000 + j;
          const cell = occupied.get(key) || [];
          if (!manual && cell.some(o => l < o.r && r > o.l && t < o.b && b > o.t)) return;
          if (!occupied.has(key)) occupied.set(key, cell);
          cells.push(cell);
        }
      }
      for (const cell of cells) cell.push({ l, r, t, b });
      visible.add(p);
      if (p.r) quota.set(topic, quota.get(topic) - 1);
      if (!shown.has(p)) shown.set(p, makeButton(p));
      const el = shown.get(p);
      el.classList.toggle('active', p === active || p === active?.parent || p === active?.topic);
      if (p.r) {
        el.classList.toggle('dragging', p === moving);
        el.classList.toggle('placed', positions.has(p.r.id));
      }
      el.style.transform = 'translate(' + Math.round(u - w/2) + 'px,' + Math.round(v - h/2) + 'px)';
      el.style.width = Math.round(w) + 'px';
      el.style.height = Math.round(h) + 'px';
      if (font) el.style.fontSize = font + 'px';
    }
    topics.forEach(show);
    // Reserve space for hand-placed photos before picking automatic previews.
    if (moving) show(moving);
    for (const id of positions.keys()) {
      const p = photos.get(id);
      if (p && p !== moving) show(p);
    }
    if (active && !visible.has(active)) show(active);
    const showBranches = zoom > 1.45 || topics.length <= 2;
    if (showBranches && records.length > 12) branches.forEach(show);
    for (const p of candidates) if (p !== active && !visible.has(p)) show(p);
    if (showBranches && records.length <= 12) branches.forEach(show);
    for (const [p, el] of shown) if (!visible.has(p)) { el.remove(); shown.delete(p); }

    ctx.clearRect(0, 0, width, height);
    function curve(a, b, color, weight) {
      const ax = x(a), ay = y(a), bx = x(b), by = y(b);
      ctx.strokeStyle = color; ctx.lineWidth = weight;
      ctx.beginPath(); ctx.moveTo(ax, ay);
      ctx.bezierCurveTo(ax + .42 * (bx - ax), ay, ax + .58 * (bx - ax), by, bx, by);
      ctx.stroke();
    }
    for (const [a, b] of links) curve(a, b, '#83959e50', 1.2);
    for (const p of candidates) {
      if (visible.has(p) || x(p) < 0 || x(p) > width || y(p) < 0 || y(p) > height) continue;
      ctx.fillStyle = p.topic.tint + '56';
      ctx.beginPath(); ctx.arc(x(p), y(p), clamp(zoom * .78, .85, 2.5), 0, 2 * Math.PI); ctx.fill();
    }
    const neighbors = [];
    for (const p of visible) {
      if (p.cards) continue;
      const parent = visible.has(p.parent) ? p.parent : p.topic;
      const hot = p === moving || p === active || p === active?.parent;
      curve(p, parent, hot ? '#ffc486' : p.topic.tint + '8c', hot ? 1.8 : 1);
      if (active && p.r && p.topic !== active.topic && visible.has(active)) {
        let score = 0;
        for (const t of p.r.tags) {
          if (!terms.includes(t) && active.r.tags.includes(t)) score += 1 / Math.sqrt(frequencies.get(t));
        }
        if (score) neighbors.push({ p, score });
      }
    }
    neighbors.sort((a, b) => b.score - a.score).slice(0, 3).forEach(({p}) => curve(p, active, '#ffc48696', 1.15));
  }

  function redraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function move(z, a, b) {
    zoom = clamp(z, .7, 100);
    dx = clamp(a, -width * zoom / 2, width * zoom / 2);
    dy = clamp(b, -height * zoom / 2, height * zoom / 2);
    onZoom(Math.round(zoom * 100)); redraw();
  }
  function center(p, z) { move(z, (width / 2 - p.x) * z, (height / 2 - p.y) * z); }
  function fit() { move(1, 0, 0); }
  function zoomBy(factor, u = 0, v = 0) {
    const z = clamp(zoom * factor, .7, 100);
    move(z, u + (dx - u) * z / zoom, v + (dy - v) * z / zoom);
  }
  function resize(reset = false) {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h || (!reset && w === width && h === height)) return;
    cancelPhotoDrag();
    // Preserve the viewed area when opening the details pane or resizing the window.
    let anchor, offsetX, offsetY;
    if (!reset && zoom > 1 && photos.size) {
      const distance = p => Math.hypot(dx + (p.x - width / 2) * zoom, dy + (p.y - height / 2) * zoom);
      const focus = photos.get(selected);
      anchor = focus && shown.has(focus) ? focus : candidates.reduce((a,b) => distance(a) < distance(b) ? a : b);
      offsetX = (dx + (anchor.x - width / 2) * zoom) * w / width;
      offsetY = (dy + (anchor.y - height / 2) * zoom) * h / height;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = w; height = h;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.scale(dpr, dpr);
    layout();
    if (anchor) {
      const p = photos.get(anchor.r.id);
      move(zoom, offsetX + (width / 2 - p.x) * zoom, offsetY + (height / 2 - p.y) * zoom);
    } else fit();
  }
  new ResizeObserver(() => resize()).observe(container);
  container.addEventListener('wheel', e => {
    e.preventDefault();
    if (photoDrag) return;
    const box = container.getBoundingClientRect();
    const change = e.deltaY * (e.deltaMode ? 16 : 1);
    zoomBy(Math.exp(clamp(-change * .002, -.55, .55)), e.clientX - box.left - width / 2, e.clientY - box.top - height / 2);
  }, { passive: false });
  const pointers = new Map();
  let dragged = false;
  function movePhoto(e) {
    const { p, x, y, startX, startY } = photoDrag;
    p.x = clamp(x + (e.clientX - startX) / zoom, 0, width);
    p.y = clamp(y + (e.clientY - startY) / zoom, 0, height);
    redraw();
  }
  function cancelPhotoDrag() {
    if (!photoDrag) return;
    const { p, x, y } = photoDrag;
    p.x = x; p.y = y;
    photoDrag = null;
    redraw();
  }
  function dropPhoto(e) {
    movePhoto(e);
    const { p } = photoDrag;
    photoDrag = null;
    // Retain stacking order when manually overlapping two photos.
    positions.delete(p.r.id);
    const xy = [p.x / width, p.y / height];
    positions.set(p.r.id, xy);
    // Render with the same normalized coordinates that a later visit will use.
    p.x = xy[0] * width; p.y = xy[1] * height;
    const el = shown.get(p);
    if (el) container.append(el);
    saveLayout();
  }
  container.onpointerdown = e => {
    if (e.button !== 0) return;
    if (!pointers.size) dragged = false;
    else cancelPhotoDrag();
    pointers.set(e.pointerId, e);
    e.target.setPointerCapture(e.pointerId);
  };
  container.onpointermove = e => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const ax = e.clientX - prev.clientX, ay = e.clientY - prev.clientY;
    if (!dragged && Math.hypot(ax, ay) < 4) return;
    if (!dragged) {
      const button = prev.target.closest('.atlasPhoto');
      const p = button && photos.get(button.dataset.id);
      if (p && pointers.size === 1 && shown.get(p) === button) {
        photoDrag = { p, x: p.x, y: p.y, startX: prev.clientX, startY: prev.clientY };
      }
      for (const id of pointers.keys()) container.setPointerCapture(id);
      dragged = true;
      container.classList.add('moving');
    }
    pointers.set(e.pointerId, e);
    if (photoDrag) return movePhoto(e);
    const other = [...pointers.values()].find(p => p.pointerId !== e.pointerId);
    if (!other) move(zoom, dx + ax, dy + ay);
    else {
      const box = container.getBoundingClientRect();
      const distance = p => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
      zoomBy(distance(e) / Math.max(1, distance(prev)), other.clientX - box.left - width / 2, other.clientY - box.top - height / 2);
    }
  };
  container.onpointerup = container.onpointercancel = container.onlostpointercapture = e => {
    if (e.type === 'lostpointercapture' && container.hasPointerCapture(e.pointerId)) return;
    if (!pointers.delete(e.pointerId)) return;
    if (photoDrag && e.type === 'pointerup') dropPhoto(e);
    else cancelPhotoDrag();
    if (!pointers.size) container.classList.remove('moving');
  };
  container.addEventListener('click', e => {
    if (dragged && e.detail) e.stopPropagation();
  }, true);

  return {
    setData(items, query, current, scopeKey, topic) {
      records = items; terms = query; selected = current?.id;
      scopedTopic = topic;
      loadLayout(scopeKey);
      frequencies.clear();
      for (const r of items) {
        for (const t of r.tags) frequencies.set(t, (frequencies.get(t) || 0) + 1);
      }
      resize(true);
    },
    resetLayout() {
      positions.clear();
      saveLayout();
      resize(true);
    },
    highlight(record) { selected = record?.id; redraw(); },
    fit, zoomBy,
    focus(record) {
      const p = photos.get(record?.id);
      if (!p) return;
      selected = record.id;
      center(p, Math.min(100, Math.max(zoom, 2, 200 / Math.hypot(p.x - p.topic.x, p.y - p.topic.y))));
    }
  };
};
