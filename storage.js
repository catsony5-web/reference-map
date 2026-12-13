(() => {
  'use strict';

  const t = (en, ko, ja) => window.t?.(en, ko, ja) ?? en;
  const locale = () => t('en', 'ko', 'ja');
  let connection;
  function open() {
    if (!connection) connection = new Promise((resolve, reject) => {
      const request = indexedDB.open('reference-map', 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('cards', { keyPath: 'id' });
        store.createIndex('images', ['topic', 'hash'], { unique: true });
        store.createIndex('links', ['topic', 'link'], { unique: true });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = null; };
        resolve(db);
      };
      request.onerror = () => {
        connection = null;
        reject(Error(t('Cannot open your library. Check site storage permissions in your browser.',
          '브라우저에서 개인 보관함을 열 수 없습니다. 사이트 저장 권한을 확인하세요.',
          'ライブラリを開けません。ブラウザでこのサイトの保存権限を確認してください。')));
      };
    });
    return connection;
  }

  async function run(action, mode = 'readonly') {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('cards', mode);
      const request = action(tx.objectStore('cards'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || request.error);
    });
  }

  async function display({ image, preview, hash, link, previewLocale, defaultTitle, ...card }) {
    if (link && previewLocale !== locale()) {
      if (defaultTitle) {
        const localized = window.referenceImports?.links(link)[0]?.title || card.title;
        if (card.sources[0]?.title === card.title) card.sources[0].title = localized;
        card.title = localized;
      }
      if (!image) preview = await linkPreview(new URL(link), card.title);
    }
    const thumb = URL.createObjectURL(preview);
    return { ...card, linkOnly: !image, file: image ? URL.createObjectURL(image) : thumb, thumb };
  }

  async function load() {
    const rows = await run(store => store.getAll());
    const cards = [];
    for (const row of rows) cards.push(await display(row));
    return cards;
  }

  function encode(canvas, type) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(Error(t('Could not create a preview.', '미리보기를 만들 수 없습니다.', 'プレビューを作成できません。')));
    }, type, .82));
  }

  function linkPreview(url, title) {
    const canvas = document.createElement('canvas');
    canvas.width = 440;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#202428';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffc486';
    ctx.font = '600 31px sans-serif';
    ctx.fillText(url.hostname.endsWith('.pinterest.com') ? 'Pinterest' : 'Instagram', 56, 107);
    ctx.fillStyle = '#f4f1eb';
    ctx.font = '600 34px sans-serif';
    const chars = Array.from(title);
    let line = '';
    for (let row = 0; row < 2; row++) {
      while (chars.length && ctx.measureText(line + chars[0]).width < 312) line += chars.shift();
      if (row && chars.length) line += '…';
      ctx.fillText(line, 56, 182 + row * 48);
      line = '';
    }
    ctx.fillStyle = '#bec6ca';
    ctx.font = '25px sans-serif';
    ctx.fillText(t('Original post ↗', '원본 링크 ↗', '元の投稿 ↗'), 56, 313);
    return encode(canvas, 'image/png');
  }

  // Estimate only the most common color for an untagged photo.
  function dominantColor(ctx) {
    const palette = {
      빨강:[222,42,39], 주황:[239,133,39], 노랑:[238,211,51], 초록:[56,147,72],
      청록:[41,163,160], 파랑:[46,105,208], 보라:[133,77,181], 분홍:[237,140,176],
      하양:[245,245,245], 베이지:[210,186,148], 갈색:[127,80,44], 회색:[135,135,135], 검정:[25,25,25]
    };
    const colors = Object.entries(palette);
    const votes = new Map();
    const { width, height } = ctx.canvas;
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const step = 4 * Math.max(1, Math.floor(width * height / 1024));
    for (let i = 0; i < pixels.length; i += step) {
      if (pixels[i + 3] < 128) continue;
      let name, min = Infinity;
      for (const [color, [r,g,b]] of colors) {
        const d = (pixels[i]-r)**2 + (pixels[i+1]-g)**2 + (pixels[i+2]-b)**2;
        if (d < min) { min = d; name = color; }
      }
      votes.set(name, (votes.get(name) || 0) + 1);
    }
    return [...votes].sort((a,b) => b[1] - a[1])[0]?.[0];
  }

  async function picture(file, topic, groups) {
    const type = file.type || 'image/' + file.name.split('.').pop().toLowerCase().replace(/^jpg$/, 'jpeg');
    if (!file.size || !/^image\/(jpeg|png|gif|webp|avif)$/.test(type)) return null;
    const image = file.slice(0, file.size, type);
    const hash = await crypto.subtle.digest('SHA-256', await image.arrayBuffer());
    if (await run(store => store.index('images').getKey([topic, hash]))) return null;
    const bitmap = await createImageBitmap(image).catch(() => null);
    if (!bitmap) return null;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    try { ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); }
    finally { bitmap.close(); }
    if (!groups[4].length) {
      const color = dominantColor(ctx);
      if (color) groups[4].push(color);
    }
    return { image, hash, preview: await encode(canvas, 'image/webp') };
  }

  async function prepare(entry) {
    const {file, topic, boards = [], sources = [], idea = '', architect = '', era = ''} = entry;
    const fallback = !file && window.referenceImports?.links(sources[0]?.url)[0]?.title;
    const title = entry.title || file?.name || fallback || t('Untitled', '제목 없음', '無題');
    const groups = Array.from({length:5}, (_, i) => [...(entry.groups?.[i] || [])]);
    const card = { id: 'R' + crypto.randomUUID(), title, topic, groups, boards, sources, idea, architect, era };
    if (file) {
      const data = await picture(file, topic, groups);
      return data && { ...card, ...data };
    }
    const url = URL.parse(sources[0]?.url);
    if (!url || url.protocol !== 'https:' || !['www.pinterest.com','www.instagram.com'].includes(url.hostname) ||
        url.username || url.password) return null;
    if (await run(store => store.index('links').getKey([topic, url.href]))) return null;
    return { ...card, link: url.href, preview: await linkPreview(url, title),
      previewLocale: locale(), defaultTitle: title === fallback };
  }

  async function save(entries, onProgress) {
    let added = 0, processed = 0;
    // Decode and commit one file at a time, also for multi-thousand-image vaults.
    for (const entry of entries) {
      try {
        const card = await prepare(entry);
        if (card) {
          await run(store => store.add(card), 'readwrite');
          added++;
        }
      } catch (error) {
        if (error.name === 'QuotaExceededError') throw Error(t(
          'Browser storage is full. Saved ' + added + ' so far.',
          added + '개를 저장한 뒤 브라우저 저장 공간이 부족해 중단했습니다.',
          added + '件を保存したところでブラウザの空き容量が不足しました。'));
        if (error.name !== 'ConstraintError') throw error;
      }
      onProgress?.(++processed, entries.length);
    }
    return { added, skipped: entries.length - added };
  }

  async function attach(id, file) {
    const card = await run(store => store.get(id));
    if (!card || card.image) throw Error(t('Choose a link card to attach a photo.',
      '사진을 연결할 링크 카드를 선택하세요.', '写真を追加するリンクカードを選んでください。'));
    const data = await picture(file, card.topic, card.groups);
    if (!data) throw Error(t('The photo could not be opened or is already in this topic.',
      '사진을 열 수 없거나 이 주제에 이미 있는 사진입니다.', '写真を開けないか、このトピックにすでに追加されています。'));
    Object.assign(card, data);
    await run(store => store.put(card), 'readwrite');
    return display(card);
  }

  window.referenceStorage = { load, save, attach };
})();
