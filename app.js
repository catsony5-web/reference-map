'use strict';
const $ = selector => document.querySelector(selector);
const html = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const library=window.referenceLibrary;
const tr=window.t||((en,ko)=>ko);
const appName=document.title.split(' · ')[0];
const labels = tr(['Subject','Form','Material','Light','Color'],['공간','형태','재료','빛','색'],['対象','形','素材','光','色']);
const fields={architect:tr('Architect','건축가','建築家'),era:tr('Period','시대','時代')};
const filters={architect:'',era:''};
const resetScope=()=>{topic=board=filters.architect=filters.era=''};
const countText=n=>tr(format(n)+(n===1?' item':' items'),format(n)+'장',format(n)+'件');
const color = {빨강:'#ee5e4b',주황:'#f79242',노랑:'#ffdc53',초록:'#5da578',청록:'#58bcb7',파랑:'#4888de',보라:'#977ac9',분홍:'#eaaac3',하양:'#f6f5f2',베이지:'#d7c6a8',갈색:'#996642',금색:'#d6ab54',은색:'#cad0d5',회색:'#8d9094',검정:'#080808'};
const colorNames=tr('red orange yellow green teal blue purple pink white beige brown gold silver gray black',Object.keys(color).join(' '),'赤 オレンジ 黄 緑 青緑 青 紫 ピンク 白 ベージュ 茶 金 銀 グレー 黒').split(' ');
const localizedColors=new Map(Object.keys(color).map((k,i)=>[k,colorNames[i]]));
for(const [k,name] of localizedColors)color[name]=color[k];
const vocabulary = {빨간:'빨강',빨간색:'빨강',붉은:'빨강',붉은색:'빨강',적색:'빨강',레드:'빨강',red:'빨강',파란색:'파랑',파란:'파랑',파랑색:'파랑',하얀:'하양',화이트:'하양',흰색:'하양',흰:'하양',백색:'하양',검은색:'검정',검은:'검정',노란색:'노랑',노란:'노랑',초록색:'초록',녹색:'초록',주황색:'주황',나무:'목재',우드:'목재',wood:'목재',콘서트홀:'공연장',강당:'공연장',극장:'공연장',건물:'건축물',건축:'건축물',외벽:'파사드',입면:'파사드',curve:'곡선',곡률:'곡선',조명:'조명',간접광:'간접조명',자연채광:'자연광',재질:'재료',빛:'빛',채광:'빛',복도:'통로',수경:'수공간',모델:'모형',모델링:'모형'};
const records = [...(window.EXTRA || []).reverse(),...(library?window.referenceSamples:initial)];
const byId = new Map();
const index = new Map();
const groups = labels.map(()=>new Set());
function register(r) {
  byId.set(r.id,r);
  try{
    const saved=JSON.parse(localStorage.getItem('design-map:history:'+r.id));
    if(saved)for(const k of Object.keys(fields))r[k]=saved[k]||'';
  }catch{}
  r.sources ??= [];
  r.attachments ??= [];
  r.variants ??= [];
  r.idea ??= '';
  r.boards = [...new Set([r.board, ...(r.boards || [])].filter(Boolean))];
  if (!r.boards.length) r.boards = [r.id.startsWith('R') ? tr("My images","직접 추가","自分の画像") : tr("Collection","내가 원하는것","コレクション")];
  r.topic ||= r.boards[0];
  r.groups=r.groups.map((g,i)=>g.map(tag=>i===4&&localizedColors.has(tag)?localizedColors.get(tag):tag.toLowerCase()));
  r.tags = [...new Set(r.groups.flat())];
  r.groups.forEach((g,i)=>g.forEach(tag=>groups[i].add(tag)));
  for(const t of r.tags) {
    if(!index.has(t)) index.set(t,[]);
    index.get(t).push(r);
  }
}
const order = '158 002 159 150 041 121 007 016 092 088 135 102'.split(' ');
const redOrder = '074 095 064 063 041 144 067 055 023 075 088 068 072 121 111 152 110'.split(' ');
const priority = r => order.includes(r.id) ? order.indexOf(r.id) : r.id.startsWith('R') ? -1 : 100;
const swatch = t => Object.hasOwn(color,t) ? '<i class="swatch" style="background:'+color[t]+'"></i>' : '';
const button = (act,value,text,cls='') => '<button class="'+cls+'" data-act="'+act+'" data-value="'+html(value)+'">'+text+'</button>';
function previewUrl(r) {
  const jpeg=window.designPreviews?.[r.id];
  if(jpeg){
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(jpeg):Uint8Array.from(atob(jpeg),c=>c.charCodeAt(0));
    r.thumb=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
    delete window.designPreviews[r.id];
  }
  return r.thumb || r.file;
}
const photo = (r,full=false,lazy=false) => '<img src="'+html(full?r.file:previewUrl(r))+'" alt="'+html(r.title)+'" draggable="false" decoding="async"'+(lazy?' loading="lazy"':'')+'>';
const frequency = t=>index.get(t)?.length || 0;
const normalize = s=>s.trim().toLowerCase().replace(/^#/,'');
const common = (a,b)=>a.tags.filter(t=>b.tags.includes(t)).sort((x,y)=>frequency(x)-frequency(y));
const isMobile = ()=>matchMedia('(max-width:870px)').matches;
const format = n=>n.toLocaleString('ko-KR');
let results=[], terms=[], mode='map', board='', topic='', current, related=[], pair=[], tray=[], shuffle=0;
let available=new Map();
const input=$('#q'), panel=$('#panel'), modal=$('#modal');
const graph=$('#graph'), gallery=$('#gallery'), detail=$('#detail');
const network=window.designNetwork(graph,selectPhoto,addTerms,n=>$('#fit').textContent=n+'%',
  selectTopic,showLayoutState,tag=>available.get(parseTerms(tag)[0])??results.length);
const host=window.chrome?.webview;

function windowState(full) {
  const control=$('#fullscreen');
  control.setAttribute('aria-pressed',String(full));
  $('#fullscreen span').textContent=full?tr("Exit full screen","창 모드","全画面を終了"):tr("Full screen","전체 화면","全画面");
  control.title=$('#fullscreen span').textContent+(host?' (F11)':'');
  control.setAttribute('aria-label',control.title);
}
if(host) {
  $('#quit').hidden=false;
  host.addEventListener('message',e=>{
    if(e.data?.type==='window')windowState(e.data.fullscreen);
  });
  host.postMessage('state');
} else {
  $('#fullscreen').hidden=!document.fullscreenEnabled;
  document.addEventListener('fullscreenchange',()=>windowState(!!document.fullscreenElement));
  windowState(!!document.fullscreenElement);
}
async function toggleWindow() {
  if(host)return host.postMessage('fullscreen');
  try {
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    popup(tr("Full screen unavailable","전체 화면을 열 수 없습니다","全画面にできません"),tr("<p>Try your browser’s full screen menu.</p>","<p>브라우저의 전체 화면 메뉴를 이용해 주세요.</p>","<p>ブラウザの全画面メニューをお試しください。</p>"));
  }
}

const conditions=new Map([
  ['재료',r=>r.groups[2].length>0], ['빛',r=>r.groups[3].length>0],
  ['첨부',r=>r.attachments.length>0], ['포인트색',r=>r.accent],
  ['주요색',r=>r.red && !r.accent],
  ['건축물',r=>r.groups[0].some(x=>['건축물','건축','외관','파사드','외벽','타워','파빌리온'].includes(x))],
  ['파사드',r=>r.tags.includes('외벽')||r.tags.includes('파사드')],
  ['조명',r=>r.tags.some(x=>x.includes('조명'))]
]);
function matches(r,t) {
  if(conditions.has(t))return conditions.get(t)(r)||r.tags.includes(t);
  if(index.has(t))return r.tags.includes(t);
  return [r.id,r.title,r.idea,r.topic,...r.boards,...r.tags,...r.sources.map(s=>s.title)].some(x=>x?.toLowerCase().includes(t));
}
const parseTerms = query=>[...new Set(query.split(/[\s,+，]+/).map(normalize).filter(Boolean).map(t=>!index.has(t)&&Object.hasOwn(vocabulary,t)?vocabulary[t]:t))];
const contains = (r,list)=>list.every(t=>matches(r,t));
const inTopic = (r,except)=> (!topic||r.topic===topic)&&Object.keys(fields).every(k=>k===except||!filters[k]||r[k]===filters[k]);
const inScope = r=>inTopic(r)&&(!board||r.boards.includes(board));
const redRank = r=>redOrder.includes(r.id)?redOrder.indexOf(r.id):redOrder.length;
function selectTopic(name) {
  topic=name;
  search(terms.join(' '),'map',current?.id);
}
function addTerms(query) {
  const next=parseTerms(query).filter(t=>!terms.includes(t));
  if(next.length)search([...terms,...next].join(' '),mode,current?.id);
  else {input.value='';panel.hidden=true}
}
function search(query,view=mode,focus='') {
  terms=parseTerms(query);
  input.value='';
  input.placeholder=terms.length?tr("Add another keyword and press Enter","다음 키워드 입력 후 Enter","キーワードを追加して Enter"):tr("Type a keyword and press Enter","키워드 검색 후 Enter   예) 목재 계단","キーワードを入力して Enter");
  results=records.filter(r=>inScope(r)&&contains(r,terms));
  available=new Map(nextCounts([...index.keys(),'첨부','주요색','포인트색'],results,terms));
  if(terms.includes('빨강')) results.sort((a,b)=>redRank(a)-redRank(b));
  else if(terms.length) results.sort((a,b)=>priority(a)-priority(b));
  mode=view;
  panel.hidden=true;
  current=results.find(r=>r.id===focus)||results[0];
  shuffle=0;
  gallery.scrollTop=0;
  if(!current)setDetail(false);
  draw();
}

function boardList() {
  const counts=new Map();
  let total=0;
  for(const r of records) {
    if(!inTopic(r)||!contains(r,terms))continue;
    total++;
    for(const name of r.boards)counts.set(name,(counts.get(name)||0)+1);
  }
  const options=[['',total],...[...counts].sort((a,b)=>b[1]-a[1])];
  panel.innerHTML='<p>'+tr("Choose a board. Images in multiple boards appear once.","보드별로 보기　·　같은 사진이 여러 보드에 담겨 있어도 전체에서는 한 번만 표시합니다.","ボードを選択してください。同じ写真は一度だけ表示されます。")+'</p>'+
    options.map(([name,n])=>button('board',name,html(name||tr("All boards","모든 보드","すべてのボード"))+' <small>'+format(n)+'</small>',board===name?'active':'')).join('');
  panel.dataset.open='boards';
  panel.hidden=false;
}
function fieldList(key) {
  const counts=new Map();
  for(const r of records){
    if(!r[key]||!inTopic(r,key)||(board&&!r.boards.includes(board))||!contains(r,terms))continue;
    counts.set(r[key],1+(counts.get(r[key])||0));
  }
  panel.innerHTML='<p><strong>'+fields[key]+'</strong>　'+tr('Only documented or manually entered details appear here. Add them in the photo details.','출처로 확인했거나 직접 입력한 항목만 표시합니다. 사진 정보에서 추가하세요.','出典を確認した情報や手入力した項目のみを表示します。写真の詳細から追加できます。')+'</p>'+
    [...counts].sort((a,b)=>b[1]-a[1]).map(([name,n])=>button(key,name,html(name)+' <small>'+countText(n)+'</small>',filters[key]===name?'active':'')).join('');
  panel.dataset.open=key;
  panel.hidden=false;
}
function editHistory(){
  const periods=tr(['Ancient','Medieval','Renaissance','Baroque','Early modern','Modern','Modern and contemporary','Contemporary'],['고대','중세','르네상스','바로크','근세','근대','근현대','현대'],['古代','中世','ルネサンス','バロック','近世','近代','近現代','現代']);
  popup(tr('Architecture details','건축 정보','建築情報'),'<form id="historyForm"><p>'+tr('Leave unknown details blank. Your edits stay on this device.','확인하지 못한 항목은 비워 두세요. 이 기기에만 저장합니다.','不明な項目は空欄のままにしてください。この端末にのみ保存されます。')+'</p>'+
    Object.keys(fields).map(k=>'<label>'+fields[k]+'<input name="'+k+'" maxlength="90" value="'+html(current[k]||'')+'" list="'+k+'List"></label><datalist id="'+k+'List">'+
      [...new Set([...(k==='era'?periods:[]),...records.map(r=>r[k]).filter(Boolean)])].map(n=>'<option value="'+html(n)+'"></option>').join('')+'</datalist>').join('')+
    '<output role="status"></output><div class="trayFoot"><button class="solid" type="submit">'+tr('Save','저장','保存')+'</button></div></form>','confirm');
  $('#historyForm').onsubmit=e=>{
    e.preventDefault();
    const data=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()]));
    try{localStorage.setItem('design-map:history:'+current.id,JSON.stringify(data))}
    catch{$('#historyForm output').textContent=tr('Storage unavailable','저장 공간을 확인하세요','保存できませんでした');return}
    Object.assign(current,data);
    for(const k in filters)if(filters[k]&&filters[k]!==data[k])filters[k]='';
    modal.close();search(terms.join(' '),mode,current.id);
  };
}
// Count each possible next keyword within the same scope used by the search.
function nextCounts(options,scope,base) {
  const tags=new Set(options.map(t=>parseTerms(t)[0]));
  const frequencies=new Map();
  for(const r of scope)for(const t of r.tags)frequencies.set(t,(frequencies.get(t)||0)+1);
  const counts=[];
  for(const t of tags) {
    if(!t||base.includes(t))continue;
    const n=conditions.has(t)?scope.filter(r=>matches(r,t)).length:frequencies.get(t)||0;
    if(n)counts.push([t,n]);
  }
  return counts.sort((a,b)=>b[1]-a[1]);
}
function suggestion(t,n,query=t) {
  return button('find',query,swatch(t)+html(t)+' <small>'+countText(n)+'</small>','key');
}
function keywordList(i,filter='') {
  const seeds=['빨강','곡선','공연장','목재','계단','반복','간접조명','건축물','리브','천창','수공간','첨부'];
  let options=i<0 ? [...index.keys(),'첨부'] : [...groups[i]];
  const tokens=filter.split(/[\s,+，]+/);
  const word=normalize(tokens.pop());
  const pending=parseTerms(tokens.join(' ')).filter(t=>!terms.includes(t));
  const base=[...terms,...pending];
  if(word) options=options.filter(t=>t.toLowerCase().includes(word)||t===vocabulary[word]);
  const scope=pending.length?results.filter(r=>contains(r,pending)):results;
  const counts=pending.length?nextCounts(options,scope,base):
    [...available].filter(([t])=>options.includes(t));
  if(i===4)counts.sort((a,b)=>Object.keys(color).indexOf(a[0])-Object.keys(color).indexOf(b[0]));
  const start=i<0&&!word&&!base.length&&!topic&&!board;
  if(start)counts.sort((a,b)=>(seeds.includes(a[0])?seeds.indexOf(a[0]):99)-(seeds.includes(b[0])?seeds.indexOf(b[0]):99));
  const title=i>=0?tr(labels[i],labels[i]+' 추가',labels[i]+'を追加'):start?tr("Try a keyword","시작 키워드","キーワードを選択"):word?tr("Matching keywords","검색한 키워드","一致するキーワード"):tr("Common in these results","현재 결과에서 자주 보이는 키워드","よく使われるキーワード");
  const list=counts.slice(0,i<0?14:Infinity);
  let note=tr("Counts show how many items would remain.","숫자는 선택 후 남는 사진 수입니다.","数字は追加後の件数です。");
  if(i===2&&terms.includes('빨강'))note=tr("Materials seen alongside red in these images.","빨강과 함께 보이는 재료입니다. 빨강이 쓰인 곳은 사진에서 확인하세요.","赤と一緒に写っている素材です。");
  panel.innerHTML='<p><strong>'+title+'</strong>　'+note+'</p>'+
    list.map(([t,n])=>suggestion(t,n,[...pending,t].join(' '))).join('');
  if(!list.length)panel.innerHTML+='<p>'+(word?tr("No matching keywords. Press Enter to search titles and notes.","일치하는 추천이 없습니다. Enter로 제목과 설명까지 검색할 수 있습니다.","一致するキーワードがありません。Enterでタイトルやメモも検索できます。"):tr("No more keywords. Try removing a filter.","추가할 키워드가 없습니다. 위의 조건을 하나 빼 보세요.","追加できるキーワードがありません。条件を一つ外してください。"))+'</p>';
  panel.dataset.open=String(i);
  panel.hidden=false;
}

function showLayoutState(count,failed=false) {
  const state=$('#layoutState');
  state.innerHTML=failed?'<span class="warning">'+tr("Layout storage unavailable","배치 저장소를 사용할 수 없습니다","配置を保存できません")+'</span>':
    count?'<span>'+tr('Layout saved','위치 저장됨','配置を保存しました')+' · '+countText(count)+'</span>':
    '<span class="hint">'+tr("Drag images to place them · Drag the background to pan","사진을 끌어 배치 · 빈 곳을 끌어 이동","写真をドラッグして配置 · 背景をドラッグして移動")+'</span>';
  if(count)state.innerHTML+=button('resetPrompt','',tr("Reset layout","자동 배치로 복원","配置をリセット"),'reset');
}
function showSuggestions() {
  const row=$('#suggestions');
  row.hidden=!(results.length&&(board||topic||terms.length));
  if(row.hidden)return;
  const next=[...available].filter(([t,n])=>index.has(t)&&n<results.length);
  const choices=new Map();
  // Diversify suggestions across space, form, material, lighting and color.
  const red=terms.includes('빨강');
  if(red)for(const t of ['주요색','포인트색']) {
    const n=available.get(t);
    if(n&&n<results.length)choices.set(t,n);
  }
  const materials=red&&!terms.some(t=>groups[2].has(t));
  const categories=materials?[groups[2],groups[2],groups[2]]:groups;
  for(const category of categories) {
    const candidate=next.find(([t])=>category.has(t)&&!choices.has(t)&&(!materials||!['콜라주','색면'].includes(t)));
    if(candidate)choices.set(...candidate);
  }
  row.hidden=!choices.size;
  row.innerHTML='<span class="recommendLabel">'+(materials?tr("Pair with red","빨강과 함께 보기","赤と組み合わせる"):tr("Suggested","추천 키워드","おすすめ"))+'</span>'+
    [...choices].map(([t,n])=>suggestion(t,n)).join('')+
    '<span class="countHint">'+tr("Counts after adding","추가 후 남는 사진 수","追加後の件数")+'</span>';
}
function draw() {
  $('#total').textContent=countText(records.length);
  $('#count').textContent=tray.length;
  $('#all').classList.toggle('on',!terms.length&&!board&&!topic&&!filters.architect&&!filters.era);
  $('#filters').innerHTML=button('filter','boards',tr("Board","보드","ボード"),board?'on':'')+labels.map((l,i)=>button('filter',i,l,terms.some(t=>groups[i].has(t))?'on':'')).join('');
  for(const k of Object.keys(fields))$('#filters').insertAdjacentHTML('beforeend',button('filter',k,fields[k],filters[k]?'on':''));
  document.querySelectorAll('#modes button').forEach(b=>{
    const active=b.dataset.act===mode;
    b.classList.toggle('on',active);
    b.setAttribute('aria-pressed',String(active));
  });
  const topics=new Set(results.map(r=>r.topic));
  $('#selection').innerHTML=(topic?button('unTopic','',tr('Topic · ','주제　','テーマ　')+html(topic)+' ×','scope'):'')+
    (board?button('board','',tr('Board · ','보드　','ボード　')+html(board)+' ×','scope'):'')+
    Object.keys(fields).filter(k=>filters[k]).map(k=>button(k,'',fields[k]+'　'+html(filters[k])+' ×','scope')).join('')+
    '<span class="resultCount">'+(!topic?tr(topics.size+(topics.size===1?' topic':' topics'),'주제 '+topics.size+'개',topics.size+'テーマ')+'　·　':'')+countText(results.length)+'</span>'+
    '<span class="keywordCount">'+tr(terms.length+(terms.length===1?' keyword':' keywords'),'키워드 '+terms.length+'개','キーワード '+terms.length+'件')+'</span>'+
    terms.map((t,i)=>button('remove',i,swatch(t)+html(t)+' ×','term')).join('')+
    button('moreTerms','',tr("＋ Add keyword","＋ 키워드 추가","＋ キーワードを追加"),'addTerm')+
    '<span class="ruleNote">'+tr("Match all · No limit","모두 일치 · 개수 제한 없음","すべてに一致 · 上限なし")+'</span>';
  showSuggestions();
  graph.hidden=mode!=='map'||!results.length;
  gallery.hidden=!graph.hidden;
  $('#zoom').hidden=graph.hidden;
  $('#layoutState').hidden=graph.hidden;
  $('#detailToggle').disabled=!current;
  if(!graph.hidden) {
    gallery.replaceChildren();
    const scopeKey=JSON.stringify([topic,board,[...terms].sort(),filters.architect,filters.era]);
    network.setData(results,terms,current,scopeKey,topic);
  } else {
    gallery.innerHTML=results.length ? results.map(r=>button('pick',r.id,photo(r,false,true)+'<span>'+html(r.title)+'</span><small>'+html(r.red?'빨강 · '+r.red:r.groups[1].slice(0,2).join(' · ')||r.topic)+'</small>','gridPic')).join('') :
      '<div class="empty"><h2>'+tr("No matches for these filters","모든 조건에 맞는 사진이 없습니다","すべての条件に合う写真はありません")+'</h2><p>'+tr("Remove a filter or return to the full map.","위에서 조건을 하나 빼거나 전체 지도로 돌아가세요.","条件を一つ外すか、全体表示に戻ってください。")+'</p>'+
      (terms.length?button('remove',terms.length-1,tr("Remove last keyword","마지막 키워드 빼기","最後のキーワードを外す"),'solid'):'')+button('all','',tr("Show full map","전체 관계도 보기","マップ全体を表示"),'outline')+'</div>';
  }
  inspect();
}

// Rare common features matter more than very frequent labels like “하양”.
function rank(a) {
  const scored=records.filter(b=>b!==a).map(b=>{
    const same=common(a,b);
    const near=same.reduce((sum,t)=>sum+1/Math.sqrt(frequency(t)),0);
    const bridge=same.find(t=>a.groups[1].includes(t)||a.groups[2].includes(t)||a.groups[3].includes(t)) || same[0];
    const distinct=!a.groups[0].some(t=>b.groups[0].includes(t));
    const far=(distinct?2:0)+(a.groups[1].includes(bridge)?1:0)+
      1/Math.sqrt(frequency(bridge)||1)-same.length*.14;
    return {b,same,near,far,bridge};
  }).filter(x=>x.same.length);
  const close=scored.sort((x,y)=>y.near-x.near).slice(0,3);
  const far=scored.filter(x=>!close.includes(x)).sort((x,y)=>y.far-x.far);
  return {close,far:far.length?far:close};
}
function showPairLink() {
  const area=$('#cross');
  const random=results.length>=2?button('random','',tr('Random pair','랜덤 조합','ランダムなペア'),'quiet'):'';
  const option=related.far?.[shuffle % Math.min(12,related.far.length)];
  if(!current || !option) {
    area.innerHTML='<p class="idea">'+tr("Select an image to find related references.","사진을 선택하면 공통점이 있는 다른 공간을 추천합니다.","画像を選ぶと関連する資料が表示されます。")+'</p>';
    area.insertAdjacentHTML('beforeend',random);
    pair=[];return;
  }
  const other=option.b;
  pair=[current,other];
  const size=Math.min(12,related.far.length);
  area.innerHTML=button('compare','',photo(current)+'<em>+</em>'+photo(other)+
    '<div><b>'+tr("Unexpected match　·　Shared keyword　","뜻밖의 조합　·　공통 키워드　","意外な組み合わせ　·　共通点　")+''+html(option.bridge)+'<span class="pairScope">'+tr("From your entire collection","전체 보관함에서 추천","コレクション全体から")+'</span></b><span class="cut">'+html(current.title)+'　×　'+html(other.title)+'</span></div>','pairLink')+
    (size>1?button('shuffle','',tr("Next match　","다른 조합　","次の組み合わせ　")+(shuffle%size+1)+'/'+size+' ↻','quiet'):'')+random;
}
function randomPair(){
  if(results.length<2)return;
  const i=Math.floor(Math.random()*results.length);
  const j=(i+1+Math.floor(Math.random()*(results.length-1)))%results.length;
  compare([results[i],results[j]],false,true);
}
function setDetail(open) {
  detail.hidden=!open;
  $('main').classList.toggle('wide',!open);
  $('#detailToggle').setAttribute('aria-expanded',String(open));
  $('#detailToggle span').textContent=open?tr("Hide details","정보 접기","詳細を閉じる"):tr("Details","사진 정보","写真の詳細");
  $('#detailToggle').title=$('#detailToggle span').textContent;
  $('#detailToggle').setAttribute('aria-label',$('#detailToggle').title);
}
function inspect() {
  detail.scrollTop=0;
  if(!current){
    detail.replaceChildren();
    showPairLink();return;
  }
  const a=current;
  if(!gallery.hidden){
    gallery.querySelector('.selected')?.classList.remove('selected');
    gallery.querySelector('[data-value="'+a.id+'"]')?.classList.add('selected');
  }
  related=rank(a);
  showPairLink();
  if(detail.hidden)return;
  const pins=a.sources.map((s,i)=>'<a target="_blank" rel="noopener noreferrer" href="'+html(s.url)+'" title="'+html(s.title||a.title)+'">'+(library||a.id.startsWith('R')?tr("Source ","출처 ","出典 ")+(i+1):s.video?'영상 핀 · 대표 이미지':'Pinterest '+(i+1))+' ↗</a>');
  const files=[...a.attachments,...a.variants].map(f=>'<a target="_blank" href="'+html(f)+'">'+(a.attachments.includes(f)?'첨부 원본':'다른 버전')+' ↗</a>');
  const shared=related.close.map(({b,same})=>button('jump',b.id,photo(b)+'<div><span class="cut">'+html(b.title)+'</span><small>'+html(same.slice(0,3).join(' · '))+'</small></div>','related')).join('');
  detail.innerHTML='<div class="row"><h3>'+tr("Selected image","선택한 사진","選択した画像")+'</h3><small>'+html(a.id)+'</small><button class="icon" data-act="detail" aria-label="'+tr("Close details","사진 정보 닫기","詳細を閉じる")+'">×</button></div>'+
    button('large','',photo(a,true)+'<span>⤢</span>','focus')+
    (a.linkOnly?button('attach',a.id,tr("＋ Attach image","＋ 이 링크에 사진 연결","＋ 画像を添付"),'outline'):'')+
    '<h2>'+html(a.title)+'</h2><p class="idea">'+html(a.idea)+'</p>'+
    (a.red?'<p class="redNote">●　빨강 · '+(a.accent?'포인트색':'주요색')+' / '+html(a.red)+'</p>':'')+
    (a.auto?'<p class="autoNote">사진에서 자동으로 추정한 특징입니다.</p>':'')+
    '<dl>'+tr("<dt>Board</dt>","<dt>보드</dt>","<dt>ボード</dt>")+'<dd class="tags">'+a.boards.map(name=>button('board',name,html(name),board===name?'active':'')).join('')+'</dd>'+
    a.groups.map((g,i)=>g.length?'<dt>'+labels[i]+'</dt><dd class="tags">'+g.map(t=>{
      const key=parseTerms(t)[0], pos=terms.indexOf(key);
      return pos>=0?button('remove',pos,swatch(t)+html(t)+' ×','active'):
        button('find',t,swatch(t)+html(t)+' <small>'+countText(available.get(key)||0)+'</small>');
    }).join('')+'</dd>':'').join('')+'</dl>'+
    '<div class="history">'+Object.keys(fields).filter(k=>a[k]).map(k=>button(k,a[k],fields[k]+' · '+html(a[k]),'key')).join('')+
      button('history','',tr('Edit architect & period','건축가·시대 입력','建築家・時代を編集'),'editHistory')+'</div>'+
    button('mark',a.id,tray.includes(a)?tr("Remove from pair","− 내 조합에서 빼기","ペアから外す"):tray.length===2?tr("Change pair","내 조합 바꾸기","ペアを変更"):tr("＋ Add to pair","＋ 내 조합에 담기","＋ ペアに追加"),'solid')+
    (shared?'<div class="links"><h3>'+tr("Similar images","닮은 장면","似ている画像")+'</h3>'+shared+'</div>':'')+
    '<div class="links"><h3>'+tr("Sources & originals","출처와 원본","出典と原本")+'</h3>'+[...pins,...files].join('')+button('large','',tr("Enlarge","크게 보기","拡大"))+'</div>'+
    (isMobile()?button('top','',tr("↑ Back to map","↑ 지도로 돌아가기","↑ マップに戻る"),'quiet'):'');
}
function selectPhoto(id){
  current=byId.get(id);shuffle=0;
  setDetail(true);
  if(!graph.hidden)network.highlight(current);
  inspect();
  if(isMobile())detail.scrollIntoView();
}
function popup(title,body,style=''){
  modal.className=style;
  modal.innerHTML='<div class="row"><h2>'+html(title)+'</h2>'+button('close','','×','icon')+'</div>'+body;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
let comparison=[];
function compare(items,manual=false,random=false) {
  comparison=[...items];
  const [a,b]=items;
  const cards=items.map(r=>'<div>'+button('jump',r.id,photo(r,true)+'<h3>'+html(r.title)+'</h3>')+
    '<p>'+html(r.idea)+'</p>'+(manual?button('unmark',r.id,tr("Remove","빼기","外す"),'quiet'):'')+'</div>').join('');
  let bridge='';
  if(b) {
    const same=common(a,b);
    const form=a.groups[1].find(t=>!same.includes(t))||a.groups[1][0];
    const material=b.groups[2].find(t=>!same.includes(t))||b.groups[2][0];
    const space=b.groups[0][0]||b.title;
    bridge='<p class="bridge">'+(same.length?tr("In common　","함께 보이는 특징　","共通点　")+html(same.slice(0,5).join(' · ')):tr("No shared keywords","서로 다른 두 장면","共通のキーワードはありません"))+
      (form&&material?'<br>'+html(tr('Try the first image’s form ('+form+') with the second image’s material ('+material+').',space+'에 첫 사진의 형태('+form+')와 두 번째 사진의 표면('+material+')을 함께 써 보세요.','1枚目の形（'+form+'）と2枚目の素材（'+material+'）を組み合わせてみましょう。')):'')+'</p>';
  }
  const tips=items.length<2?'<p>'+tr("Select two images and click Add to pair on each to compare them.","사진을 한 장씩 골라 ‘내 조합에 담기’를 누르면 두 장을 나란히 비교할 수 있습니다.","画像を2枚選び、それぞれ「ペアに追加」を押すと並べて比較できます。")+'</p>':'';
  popup(random?tr('Random pair from these results','현재 결과에서 랜덤 조합','検索結果からランダムに選んだペア'):manual?tr("My pair","내 조합","マイペア"):tr("Unexpected match","뜻밖의 조합","意外な組み合わせ"),tips+'<div class="pairgrid">'+cards+'</div>'+bridge+
    (random&&results.length>2?button('random','',tr('Roll again','다시 뽑기','もう一度選ぶ'),'quiet'):'')+
    '<div class="trayFoot">'+(items.length===2?(!manual?button('keep','',tr("Keep this pair","이 조합 담기","このペアを保存"),'outline'):'')+button('save','',library?tr("Save notes ↓","조합 노트 저장 ↓","メモを保存 ↓"):'Obsidian 노트 저장 ↓','solid'):button('close','',tr("Choose images","사진 고르기","画像を選択"),'solid'))+'</div><div id="notice" role="status"></div>');
}
async function savePair(){
  const [a,b]=comparison;
  const text=['# '+a.title+' × '+b.title,$('.bridge').innerText,...[a,b].flatMap(r=>library?[
    '## '+r.title,r.tags.join(' · '),r.idea,...r.sources.map(s=>s.url)
  ]:[
    '## [[자료/'+r.id+' '+r.title+'|'+r.title+']]',
    '![['+r.file+'|560]]',r.idea
  ])].join('\n\n');
  const name=tr('Pair ','조합 ','ペア ')+a.id+' + '+b.id+'.md';
  try {
    if(window.showSaveFilePicker) {
      const file=await window.showSaveFilePicker({suggestedName:name,types:[{description:'Obsidian 노트',accept:{'text/markdown':['.md']}}]});
      const stream=await file.createWritable();
      await stream.write(text);await stream.close();
      $('#notice').textContent=library?tr("Notes saved.","조합 노트를 저장했습니다.","メモを保存しました。"):'저장했습니다. 같은 보관함 안에서 열면 사진이 표시됩니다.';
    } else {
      const url=URL.createObjectURL(new Blob([text],{type:'text/markdown'}));
      const link=document.createElement('a'); link.href=url; link.download=name;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      $('#notice').textContent=library?tr("Notes downloaded.","조합 노트를 내려받았습니다.","メモをダウンロードしました。"):'내려받은 노트를 이 보관함에 넣으면 사진이 연결됩니다.';
    }
  } catch(e) {$('#notice').textContent=e.name==='AbortError'?tr("Save canceled.","저장을 취소했습니다.","保存をキャンセルしました。"):tr("Could not save. Check folder permissions.","저장하지 못했습니다. 폴더 권한을 확인하세요.","保存できません。フォルダーの権限をご確認ください。")}
}
function setTray(list) {
  tray=list;
  try{localStorage.setItem('design-map:pair',JSON.stringify(list.map(r=>r.id)))}catch{}
  $('#count').textContent=list.length;inspect();
}
function guide(){
  popup(tr('Welcome to '+appName,appName+' 시작하기',appName+' へようこそ'),'<ol class="steps">'+
    '<li><strong>'+tr("Explore a topic","주제를 열어 보세요","テーマを開く")+'</strong><p>'+tr("Choose a topic on the map to see its images and suggested keywords.","지도에서 주제를 누르면 관련 사진과 추천 키워드가 나타납니다.","マップのテーマを選ぶと、関連する画像とおすすめのキーワードが表示されます。")+'</p></li>'+
    '<li><strong>'+tr("Combine keywords","키워드를 겹쳐 보세요","キーワードを組み合わせる")+'</strong><p>'+tr("Click a suggestion or type a word and press Enter. The count tells you how many matches you’ll get.","추천을 누르거나 검색어를 입력하고 Enter를 누르세요. 숫자는 추가 후 남는 사진 수입니다.","候補を選ぶか、単語を入力して Enter を押します。数字は追加後の件数です。")+'</p></li>'+
    '<li><strong>'+tr("Arrange your images","사진을 끌어 놓으세요","画像を配置する")+'</strong><p>'+tr("Drag an image to move it. Each search has its own layout. Drag the background to move around.","사진 위치는 검색 조합마다 따로 기억합니다. 빈 곳을 끌면 지도가 움직입니다.","画像をドラッグして移動します。検索条件ごとに配置を記憶します。背景をドラッグするとマップが動きます。")+'</p></li></ol>'+
    '<div class="row"><span>'+tr("Reopen this guide with the ? button.","닫은 뒤에는 ? 에서 다시 볼 수 있어요.","「？」からいつでも確認できます。")+'</span>'+button('dismissGuide','',tr("Get started","시작하기","はじめる"),'solid')+'</div>','guide');
  modal.addEventListener('close',()=>{
    try{localStorage.setItem('design-map:guide:v1','closed')}catch{}
  },{once:true});
}
function help(){
  popup(tr('Using '+appName,appName+' 사용법',appName+' の使い方'),'<div class="helpText">'+button('guide','',tr("Show introduction","처음 안내 다시 보기","最初のガイドを表示"),'quiet')+'<h3>'+tr("Find your way around","전체에서 한 장면까지","マップの使い方")+'</h3>'+
    '<p>'+tr("Choose a topic to search inside it. Click × on the topic to keep the keywords and expand the search. All clears every filter. Each dot is an image. Scroll to zoom and drag the background to move.","주제를 누르면 그 안에서만 검색합니다. 상단 주제의 ×를 누르면 키워드는 유지하고 범위만 넓힙니다. 전체를 누르면 모든 조건을 해제합니다. 점 하나는 사진 한 장입니다. 휠로 확대하고 빈 곳을 끌어 이동하세요.","テーマを選ぶとその中だけを検索できます。テーマの×でキーワードを残したまま範囲を広げます。「すべて」で全条件を解除します。点は1枚の画像です。ホイールで拡大し、背景をドラッグして移動します。")+'</p>'+
    ''+tr("<h3>Layout</h3>","<h3>사진 배치</h3>","<h3>画像の配置</h3>")+'<p>'+tr("Drag images to place them. Positions are saved on this device for each set of filters, in any keyword order. Fit changes the zoom. Reset layout clears only the current arrangement.","사진을 끌어 놓으면 이 기기에서 전체 지도와 주제·보드·키워드 조합별로 위치를 기억합니다. 키워드 순서는 상관없습니다. 왼쪽 아래 배율은 화면만 맞추고, 자동 배치로 복원은 현재 조건의 배치만 지웁니다.","ドラッグした画像の位置は検索条件ごとにこの端末に保存されます。キーワードの順序は問いません。左下の倍率で全体を表示し、「配置をリセット」で現在の配置だけを元に戻します。")+'</p>'+
    ''+tr("<h3>Keywords</h3>","<h3>키워드 조합</h3>","<h3>キーワード</h3>")+'<p>'+tr("Click a suggestion or type one or more words and press Enter. Results match every keyword. Add as many as you like, then click × to remove one.","추천을 누르거나 검색창에서 한 단어씩 Enter로 추가하세요. ‘목재 계단’처럼 한 번에 입력해도 됩니다. 모든 키워드에 맞는 사진만 남습니다. 단어 수는 제한이 없고, ×로 하나씩 뺄 수 있습니다.","候補を選ぶか、検索欄に一つ以上の単語を入力して Enter を押します。すべてに一致する画像だけが残ります。上限はなく、×で一つずつ外せます。")+'</p>'+
    '<h3>'+tr("Why these keywords?","키워드가 보이는 기준","キーワードの選び方")+'</h3><p>'+tr("Map branches group images by common features. Suggestions show frequent keywords from different categories. Counts show the results you’ll get by adding each word.","지도의 가지는 사진들을 고르게 묶을 수 있는 공통 키워드입니다. 상단에는 현재 결과에서 자주 보이는 특징을 종류별로 제안합니다. 옆 숫자는 추가했을 때 남는 사진 수입니다. 자동으로 추정한 재료와 용도는 출처에서 확인하세요.","マップの枝は共通の特徴で画像を分けます。上の候補は検索結果に多いキーワードを種類別に示し、数字は追加後の件数を表します。")+'</p>'+
    '<h3>'+tr("Compare a pair","두 장을 나란히","2枚を比べる")+'</h3><p>'+tr("Unexpected match looks across your collection for a shared detail in a different subject. Next match cycles through up to 12 candidates. Random pair draws two items from the current results. You can also choose two images yourself.","뜻밖의 조합은 첫 사진이나 선택한 사진과 특징을 공유하면서 공간이나 대상이 다른 사진을 전체 보관함에서 찾습니다. 다른 조합을 누르면 상위 후보를 최대 12개까지 순서대로 보여줍니다. 랜덤 조합은 현재 결과에서 무작위로 두 장을 고릅니다. 직접 고르려면 사진 두 장을 내 조합에 담으세요. 조합 노트를 이 보관함 폴더에 저장하면 Obsidian에서 사진과 자료 노트가 연결됩니다.","意外な組み合わせは、コレクション全体から共通点のある別の対象を探します。候補は最大12件です。ランダムなペアは現在の検索結果から2件を選びます。自分で2枚を選んで比較することもできます。")+'</p>'+
    '<h3>'+tr("Your library","보관함 관리","ライブラリ")+'</h3>'+(library?library.help:'<p>사진을 추가할 때 ‘설계 지도.html’이 있는 폴더를 선택하면 사진과 노트가 함께 저장됩니다. Obsidian에서 편집한 내용과 Pinterest의 새 핀은 자동으로 반영되지 않습니다.</p>')+
    (host?'<p>F11로 전체 화면을 전환하고 Esc로 창 모드로 돌아갑니다. 오른쪽 위 ×를 누르면 앱을 닫습니다.</p>':'')+
    ($('#vaultLinks')?.innerHTML||'')+'</div>');
}
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-act]');
  if(!target){
    if(!e.target.closest('#search,#panel')) panel.hidden=true;
    if(e.target===modal)modal.close();
    return;
  }
  const {act,value}=target.dataset;
  if(act!=='filter')panel.hidden=true;
  switch(act){
    case 'find':addTerms(value);if(isMobile())window.scrollTo(0,0);break;
    case 'moreTerms':input.focus();keywordList(-1,input.value);break;
    case 'unTopic':selectTopic('');break;
    case 'resetPrompt':
      popup(tr("Reset this layout?","자동 배치로 복원할까요?","配置をリセットしますか？"),'<p>'+tr("Only this view will return to its default positions. Other layouts stay as you left them.","현재 지도에서 옮긴 사진만 원래 위치로 돌아갑니다. 다른 검색 조합의 배치는 유지됩니다.","現在の配置だけを初期状態に戻します。ほかの検索条件の配置は変わりません。")+'</p><div class="trayFoot">'+
        button('close','',tr("Cancel","취소","キャンセル"),'quiet')+button('resetLayout','',tr("Reset layout","자동 배치로 복원","配置をリセット"),'solid')+'</div>','confirm');
      break;
    case 'resetLayout':modal.close();network.resetLayout();break;
    case 'filter':
      if(!panel.hidden&&panel.dataset.open===value)panel.hidden=true;
      else if(value==='boards')boardList();
      else if(Object.hasOwn(fields,value))fieldList(value);
      else keywordList(Number(value));
      break;
    case 'architect':case 'era':filters[act]=value;search(terms.join(' '),mode,current?.id);break;
    case 'history':editHistory();break;
    case 'random':randomPair();break;
    case 'remove': search(terms.filter((_,i)=>i!==Number(value)).join(' '),mode,current?.id);break;
    case 'board':
      board=value;search(terms.join(' '));break;
    case 'home':case 'all':
      resetScope();setDetail(false);search('','map');break;
    case 'grid':case 'map':
      if(mode!==act){
        mode=act;
        draw();
        if(mode==='grid')gallery.querySelector('.selected')?.scrollIntoView({block:'nearest'});
        else if(!detail.hidden)network.focus(current);
      } else if(act==='map')network.fit();
      break;
    case 'detail':
      setDetail(detail.hidden);
      if(!detail.hidden){
        inspect();
        if(isMobile())detail.scrollIntoView();
      } else if(isMobile())window.scrollTo(0,0);
      break;
    case 'pick':selectPhoto(value);break;
    case 'jump':{
      modal.close();
      const r=byId.get(value);
      const key=current&&common(r,current)[0]||r.groups[1][0]||r.tags[0]||'';
      setDetail(true);
      if(results.includes(r))search(terms.join(' '),'map',r.id);
      else {
        resetScope();
        search(contains(r,parseTerms(key))?key:'','map',r.id);
      }
      network.focus(r);
      if(isMobile())detail.scrollIntoView();
      break;
    }
    case 'plus':case 'minus':network.zoomBy(act==='plus'?1.35:1/1.35);break;
    case 'fit':network.fit();break;
    case 'fullscreen':toggleWindow();break;
    case 'quit':host?.postMessage('close');break;
    case 'top':window.scrollTo(0,0);break;
    case 'large':popup(current.title,photo(current,true),'photo');break;
    case 'dismissGuide':case 'close':modal.close();break;
    case 'guide':guide();break;
    case 'shuffle':shuffle++;showPairLink();break;
    case 'compare':compare(pair);break;
    case 'mark':
      if(tray.includes(current))setTray(tray.filter(x=>x!==current));
      else if(tray.length===2)compare(tray,true);
      else {setTray([...tray,current]);if(tray.length===2)compare(tray,true)}
      break;
    case 'unmark':setTray(tray.filter(r=>r.id!==value));compare(tray,true);break;
    case 'tray':compare(tray,true);break;
    case 'keep':setTray(comparison);compare(tray,true);break;
    case 'save':savePair();break;
    case 'help':help();break;
    case 'attach':library.attach(value);break;
    case 'add':
      if(library){library.open(records);break}
      window.addReference(records,r=>{records.unshift(r);register(r);resetScope();setDetail(true);search('','grid',r.id)});
      break;
  }
});
$('#search').onsubmit=e=>{e.preventDefault();addTerms(input.value)};
input.onfocus=input.oninput=()=>keywordList(-1,input.value);
input.onclick=()=>{if(panel.hidden)keywordList(-1,input.value)};
document.onkeydown=e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'){panel.hidden=true;input.value='';input.blur()}
  if(e.key==='/'&&document.activeElement!==input){e.preventDefault();input.focus()}
};
async function start(){
  if(library){
    document.body.inert=true;
    try{
      const personal=await library.load();
      let hide=false;
      try{hide=localStorage.getItem('reference-map:hide-samples')==='true'&&personal.length>0}catch{}
      if(hide)records.length=0;
      records.unshift(...personal);
      const toggle=$('#samples');
      toggle.hidden=!personal.length;
      toggle.textContent=hide?tr('Show samples','샘플 보기','サンプルを表示'):tr('Hide samples','샘플 숨기기','サンプルを隠す');
      toggle.onclick=()=>{
        localStorage.setItem('reference-map:hide-samples',String(!hide));
        location.reload();
      };
    }catch{
      popup(tr('Local storage unavailable','저장소를 열 수 없습니다','保存領域を開けません'),'<p>'+tr('Showing sample images. Check your browser’s storage permissions.','저장 권한을 확인하세요. 샘플만 표시합니다.','保存権限を確認してください。サンプルのみを表示します。')+'</p>');
    }
    finally{document.body.inert=false}
  }
  records.forEach(register);
  try{tray=JSON.parse(localStorage.getItem('design-map:pair')||'[]').map(id=>byId.get(id)).filter(Boolean).slice(0,2)}catch{}
  setDetail(false);
  search('','map');
  let first=true;
  try{first=!localStorage.getItem('design-map:guide:v1')}catch{}
  if(first&&!modal.open)guide();
}
start();
