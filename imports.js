(() => {
  'use strict';

  const t = (en, ko, ja) => window.t?.(en, ko, ja) ?? en;
  const clean = (s, limit = 160) => typeof s === 'string'
    ? s.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, limit) : '';
  const fieldName = s => s.trim().toLowerCase().replace(/[\s_-]+/g, '');

  // Build canonical links from post IDs only. Never retain query strings or follow redirects.
  function postLink(value) {
    const pin = /^(?:https?:\/\/)?(?:(?:[a-z]{2}|www|m)\.)?pinterest\.(?:com(?:\.(?:au|mx))?|co\.uk|ca|de|fr|es|it|jp|kr|pt|ch|at|cl|nz|se|dk|ph|ru|ie|nl)\/pin\/(?:[^/?#]*--)?(\d{1,24})\/?(?:[?#].*)?$/i.exec(value);
    if (pin) return { url: 'https://www.pinterest.com/pin/' + pin[1] + '/',
      title: t('Pinterest Pin ', 'Pinterest 핀 ', 'Pinterest ピン ') + pin[1], board: 'Pinterest' };
    const ig = /^(?:https?:\/\/)?(?:(?:www|m)\.)?instagram\.com\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]{1,64})\/?(?:[?#].*)?$/i.exec(value);
    if (!ig) return null;
    const type = ig[1].toLowerCase().replace('reels', 'reel');
    return { url: 'https://www.instagram.com/' + type + '/' + ig[2] + '/',
      title: t('Instagram post ', 'Instagram 게시물 ', 'Instagram 投稿 ') + ig[2], board: 'Instagram' };
  }

  function csvRows(text, delimiter) {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i <= text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') { field += '"'; i++; }
        else quoted = !quoted;
      } else if (i === text.length || (!quoted && (c === delimiter || c === '\n' || c === '\r'))) {
        row.push(field);
        field = '';
        if (c !== delimiter) { rows.push(row); row = []; }
        if (c === '\r' && text[i + 1] === '\n') i++;
      } else field += c;
    }
    return rows;
  }

  function links(text) {
    if (typeof text !== 'string') return [];
    text = text.trim();
    const found = new Map();
    function add(value, title, board) {
      const post = postLink(value);
      if (!post || found.has(post.url)) return;
      post.title = clean(title) || post.title;
      post.board = clean(board, 80) || post.board;
      found.set(post.url, post);
    }
    function walk(value, title = '', board = '', depth = 0) {
      if (depth > 40) return;
      if (typeof value === 'string') {
        // Read raw HTML as text so embedded scripts, images and frames never load.
        const urls = /(?:^|[\s"'(<\[,;=])((?:https?:\/\/)?(?:[\w-]+\.)?(?:instagram|pinterest)\.[a-z.]+\/[^\s<>"',;)\]]+)/gi;
        for (const match of value.matchAll(urls)) add(match[1].replace(/[.。]+$/, ''), title, board);
      } else if (Array.isArray(value)) {
        for (const item of value) walk(item, title, board, depth + 1);
      } else if (value && typeof value === 'object') {
        const fields = new Map(Object.entries(value).map(([k,v]) => [fieldName(k), v]));
        const name = fields.get('boardname') || fields.get('board') || fields.get('보드') || fields.get('ボード');
        board = clean(name?.name || name, 80) || board;
        title = clean(fields.get('pintitle') || fields.get('title') || fields.get('제목') || fields.get('タイトル')) || title;
        const id = fields.get('pinid') ?? fields.get('핀id') ?? fields.get('핀번호') ?? fields.get('ピンid');
        if ((typeof id === 'string' || Number.isSafeInteger(id)) && /^\d{1,24}$/.test(id)) {
          add('https://www.pinterest.com/pin/' + id + '/', title, board);
        }
        for (const item of fields.values()) walk(item, title, board, depth + 1);
      }
    }

    let data = text;
    if (text.startsWith('{') || text.startsWith('[')) {
      try {
        // Pin IDs can be larger than a JavaScript safe integer.
        data = JSON.parse(text, (key, value, context) =>
          typeof value === 'number' && context?.source ? context.source : value);
      } catch { /* A pasted list may start with a bracket. Read only explicit links. */ }
    } else if (!text.startsWith('<')) {
      const header = text.split(/[\r\n]/, 1)[0];
      const delimiter = header.match(/[,;\t]/)?.[0] || ',';
      const fields = header.replaceAll('"', '').split(delimiter).map(fieldName);
      if (fields.some(k => /^(?:pinid|url|link|title|board|핀id|핀번호|보드|제목|링크|주소|ピンid|ボード|タイトル|リンク)$/.test(k))) {
        const [keys, ...rows] = csvRows(text, delimiter);
        data = rows.map(row => Object.fromEntries(keys.map((key, i) => [key, row[i]])));
      }
    }
    walk(data);
    return [...found.values()];
  }

  function names(list) {
    return [...new Set(list.map(t => clean(t, 80)).filter(Boolean))];
  }

  async function vault(files) {
    const images = new Map();
    let page;
    for (const file of files) {
      const path = file.webkitRelativePath?.normalize('NFC') || '';
      if (/^[^./][^/]*\/설계 지도\.html$/.test(path)) page = file;
      else if (/^[^./][^/]*\/이미지\/(?:핀\/)?[^/\\]+\.(?:jpe?g|png|gif|webp)$/i.test(path) &&
        file.size && (!file.type || /^image\/(?:jpeg|png|gif|webp)$/.test(file.type))) {
        images.set(path, file);
      }
    }
    if (!page) throw Error(t('Select the vault containing 설계 지도.html and the 이미지 folder.',
      '설계 지도.html과 이미지 폴더가 함께 있는 보관함을 선택하세요.',
      '「설계 지도.html」と「이미지」フォルダが入っている保管庫を選んでください。'));
    const root = page.webkitRelativePath.normalize('NFC').split('/')[0];
    const html = await page.text();
    const match = /<script>\s*const\s+initial\s*=\s*(\[[\s\S]*?\])\s*;\s*<\/script>/i.exec(html);
    let cards;
    try { cards = match && JSON.parse(match[1]); }
    catch { cards = null; }
    if (!Array.isArray(cards)) throw Error(t('Could not read the photo list in 설계 지도.html.',
      '설계 지도.html에서 사진 목록을 읽을 수 없습니다.', '「설계 지도.html」の写真リストを読み取れません。'));

    const out = [];
    for (const card of cards) {
      if (typeof card?.file !== 'string' || !clean(card.title) || !Array.isArray(card.groups) ||
          card.groups.length !== 5 || !card.groups.every(Array.isArray)) continue;
      const path = root + '/' + card.file.normalize('NFC');
      const file = images.get(path);
      if (!file) continue;
      const sources = [];
      for (const source of Array.isArray(card.sources) ? card.sources : []) {
        const post = typeof source?.url === 'string' && postLink(source.url);
        if (post) sources.push({ url: post.url, title: clean(source.title) || post.title });
      }
      out.push({
        file, title: clean(card.title), groups: card.groups.map(names),
        topic: clean(card.topic, 80) || t('Design Map', '설계 지도', '設計マップ'),
        architect: clean(card.architect), era: clean(card.era),
        boards: names(Array.isArray(card.boards) ? card.boards : [card.board]),
        sources, idea: clean(card.idea, 2000)
      });
      images.delete(path);
    }
    if (!out.length) throw Error(t('No photos matched the list. Check the 이미지 folder in the vault.',
      '목록과 일치하는 사진이 없습니다. 보관함의 이미지 폴더를 확인하세요.',
      'リストに一致する写真がありません。保管庫の「이미지」フォルダを確認してください。'));
    return out;
  }

  window.referenceImports = { links, vault };
})();
