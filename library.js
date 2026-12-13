(() => {
  'use strict';

  const types = 'image/jpeg,image/png,image/webp,image/gif,image/avif';
  const localNote = () => window.t(
    'Saved in this browser on this device. Clearing site data removes your library.',
    '이 기기의 브라우저에 저장합니다. 사이트 데이터를 지우면 내 자료도 사라집니다.',
    'この端末のブラウザに保存します。サイトデータを消すとライブラリも削除されます。'
  );
  const keywords = value => [...new Set(value.split(/[\s,，、]+/).filter(Boolean))];

  function open(records, attachId) {
    const t = window.t;
    const drive = window.referenceDrive;
    const storage = window.referenceStorage;
    const dialog = document.createElement('dialog');
    dialog.id = 'library';
    dialog.setAttribute('aria-labelledby', 'lib-heading');
    const $ = selector => dialog.querySelector(selector);
    const name = attachId ? t('Attach an image','사진 연결','画像を添付') :
      t('Add references','레퍼런스 추가','資料を追加');
    const defaultTopic = t('My references','내 레퍼런스','マイ資料');
    const labels = [t('Subject','대상','対象'), t('Form','형태','形'), t('Material','재료','素材'),
      t('Light','빛','光'), t('Color','색','色')];
    const choose = t('Choose images','사진 선택','画像を選択');
    const folder = t('Choose folder','폴더 선택','フォルダを選択');
    dialog.innerHTML = [
      '<form><div class="row"><h2 id="lib-heading">'+name+'</h2>',
      '<button type="button" class="icon" aria-label="'+t('Close','닫기','閉じる')+'">×</button></div>',
      '<fieldset><div class="lib-modes" '+(attachId?'hidden':'')+'>',
      '<button type="button" data-src="images">'+t('Images','사진','画像')+'</button>',
      '<button type="button" data-src="links">Pinterest · Instagram</button>',
      '<button type="button" data-src="vault">'+t('Design Map folder','설계 지도 폴더','設計マップのフォルダ')+'</button></div>',
      '<div class="lib-source"><div id="lib-images"><div class="lib-actions">',
      '<button type="button" class="outline" data-pick="photos">'+choose+'</button>',
      attachId?'':'<button type="button" class="quiet" data-pick="folder">'+folder+'</button>',
      drive?.configured&&!attachId?'<button type="button" class="quiet" id="lib-drive">Google Drive</button>':'',
      '</div><p>JPG · PNG · GIF · WebP · AVIF</p>',
      drive?.configured||attachId?'':'<p>'+t('For Google Drive, select a synced folder on your device.',
        'Google Drive 사진은 기기에 동기화한 폴더에서 선택하세요.',
        'Google ドライブは端末に同期したフォルダから選択できます。')+'</p>',
      '<input hidden type="file" id="lib-photos" accept="'+types+'" '+(attachId?'':'multiple')+'>',
      '<input hidden type="file" id="lib-folder" webkitdirectory multiple></div>',
      '<div id="lib-links" hidden><p>'+t(
        'Add link cards from exported files or individual post URLs. Images stay on the original site. Attach your own photos later.',
        '내보낸 파일이나 개별 게시물 주소를 링크 카드로 저장합니다. 원본 이미지는 가져오지 않으며 나중에 직접 사진을 연결할 수 있습니다.',
        'エクスポートしたファイルや投稿のURLからリンクカードを作ります。元の画像は取得しません。後から写真を添付できます。')+'</p>',
      '<textarea name="urls" rows="3" aria-label="Pinterest / Instagram URLs" placeholder="https://www.pinterest.com/pin/…/&#10;https://www.instagram.com/p/…/"></textarea>',
      '<div class="lib-actions"><button type="button" class="outline" data-pick="exports">'+t('Open export','내보낸 파일 선택','ファイルを選択')+'</button>',
      '<span>JSON · CSV · HTML · TXT</span></div>',
      '<input hidden type="file" id="lib-exports" accept=".json,.csv,.html,.htm,.txt,.tsv" multiple></div>',
      '<div id="lib-vault" hidden><p>'+t('Select the folder containing 설계 지도.html and 이미지. Original topics and tags will be kept.',
        '설계 지도.html과 이미지 폴더가 함께 있는 상위 폴더를 선택하세요. 기존 주제와 키워드를 유지합니다.',
        '設計マップの「설계 지도.html」と「이미지」を含むフォルダを選択します。トピックとタグは保持されます。')+'</p>',
      '<button type="button" data-pick="directory" class="outline">'+folder+'</button>',
      '<input hidden type="file" id="lib-directory" webkitdirectory multiple></div>',
      '<output id="lib-selection"></output></div>',
      '<div id="lib-fields"><div class="lib-grid">',
      '<label>'+t('Topic','주제','トピック')+'<input name="topic" list="lib-topics" maxlength="80" placeholder="'+defaultTopic+'"></label>',
      '<datalist id="lib-topics"></datalist>',
      '<label id="lib-title">'+t('Title','제목','タイトル')+'<input name="title" maxlength="160"></label></div>',
      '<div class="lib-label">'+t('Keywords','키워드','キーワード')+'<span>'+t('Optional · separate with commas','선택 사항 · 쉼표로 구분','任意・カンマ区切り')+'</span></div>',
      '<div class="lib-keywords">'+labels.map(label=>'<label>'+label+'<input class="lib-tag" maxlength="240"></label>').join('')+'</div>',
      '<div class="lib-grid"><label>'+t('Architect / creator','건축가 · 작가','建築家・作者')+'<input name="architect" maxlength="120"></label>',
      '<label>'+t('Year / era','연도 · 시대','年代・時代')+'<input name="era" maxlength="80"></label></div>',
      '<div class="lib-grid" id="lib-single"><label>'+t('Note','메모','メモ')+'<input name="idea" maxlength="2000"></label>',
      '<label id="lib-source-url">'+t('Source URL','출처 주소','出典URL')+'<input name="url" type="url" placeholder="https://"></label></div></div>',
      '</fieldset><p class="lib-private">'+localNote()+'</p>',
      '<progress hidden></progress><div class="row lib-bottom"><output role="status" id="lib-status"></output>',
      '<button type="submit" class="solid">'+t('Save','저장','保存')+'</button></div></form>'
    ].join('');
    document.body.append(dialog);
    const form = $('form'), fields = form.elements;
    const status = $('#lib-status'), progress = $('progress'), save = $('[type=submit]');
    for (const topic of new Set(records.map(r=>r.topic).filter(Boolean))) {
      $('#lib-topics').append(new Option(topic,topic));
    }

    let source, photos=[], links=[], vault=[], entries=[], busy=false, done=false;
    function update() {
      entries = source==='images'?photos:source==='vault'?vault:
        [...new Map([...links,...window.referenceImports.links(fields.urls.value)].map(item=>[item.url,item])).values()];
      const n=entries.length;
      const single=n===1;
      $('#lib-selection').textContent=n ? t(n+' selected',n+'개 선택',n+'件を選択')+
        (single?' · '+(entries[0].name||entries[0].title):'') : '';
      $('#lib-fields').hidden=!!attachId||source==='vault';
      $('#lib-title').hidden=$('#lib-single').hidden=!single;
      $('#lib-source-url').hidden=source!=='images';
      fields.namedItem('url').disabled=!single||source!=='images';
      save.disabled=!n;
      status.textContent=n>1&&source!=='vault'?t('Fields apply to all selected items.','입력한 정보가 선택한 자료 모두에 적용됩니다.','入力した情報は選択した全件に適用されます。'):'';
    }
    function switchSource(value) {
      source=value;
      for (const button of dialog.querySelectorAll('[data-src]')) {
        const active=button.dataset.src===source;
        button.setAttribute('aria-pressed',String(active));
        $('#lib-'+button.dataset.src).hidden=!active;
      }
      update();
    }
    function lock(flag) {
      busy=flag;
      $('fieldset').disabled=$('.icon').disabled=save.disabled=flag;
    }
    async function process(action) {
      lock(true);
      status.textContent=t('Reading…','읽는 중…','読み込み中…');
      try { await action(); }
      catch(error) {
        update();
        status.textContent=error.message;
      } finally {
        progress.hidden=true;
        lock(false);
        save.disabled=!done&&!entries.length;
      }
    }
    function selectPhotos(files) {
      photos=files.filter(f=>types.split(',').includes(f.type)||(!f.type&&/\.(jpe?g|webp|png|gif|avif)$/i.test(f.name)));
      update();
      if (!photos.length) status.textContent=t('Select a supported image.','지원하는 사진을 선택하세요.','対応する画像を選択してください。');
    }
    for(const button of dialog.querySelectorAll('[data-src]'))button.onclick=()=>switchSource(button.dataset.src);
    for(const button of dialog.querySelectorAll('[data-pick]')) {
      const input=$('#lib-'+button.dataset.pick);
      button.onclick=()=>input.click();
      input.onchange=()=>process(async()=>{
        const files=[...input.files];
        input.value='';
        if(source==='images')selectPhotos(files);
        else if(source==='vault'){
          vault=[];
          vault=await window.referenceImports.vault(files);
          update();
        }else{
          links=[];
          for(const file of files) {
            const parsed=window.referenceImports.links(await file.text());
            links=links.concat(parsed);
          }
          update();
          if(!links.length)status.textContent=t('No post links found in the file.','파일에 게시물 주소가 없습니다.','ファイル内に投稿のURLがありません。');
        }
      });
    }
    fields.urls.oninput=update;
    if ($('#lib-drive')) $('#lib-drive').onclick=()=>process(async()=>{
      dialog.close();
      try {
        const files=await drive.pick();
        if(files.length)selectPhotos(files);
        else update();
      } finally {dialog.showModal();}
    });

    function prepare() {
      if(source==='vault')return vault;
      const value=key=>fields.namedItem(key).value.trim();
      const groups=[...dialog.querySelectorAll('.lib-tag')].map(input=>keywords(input.value));
      const single=entries.length===1;
      const topic=value('topic')||defaultTopic;
      const common={topic,groups,architect:value('architect'),era:value('era'),idea:single?value('idea'):''};
      return entries.map(item=>{
        const file=source==='images'?item:null;
        const title=(single&&value('title'))||item.title||file.name.replace(/\.[^.]+$/,'');
        const board=item.board||file?.webkitRelativePath?.split('/').slice(-2,-1)[0]||topic;
        const url=item.url||(single&&value('url'));
        if(url&&!/^https?:\/\//i.test(url))throw Error(t('Use an HTTP or HTTPS address.','HTTP 또는 HTTPS 주소를 입력하세요.','HTTPまたはHTTPSのURLを入力してください。'));
        return {...common,file,title,boards:[board],sources:url?[{url,title}]:[]};
      });
    }
    form.onsubmit=event=>{
      event.preventDefault();
      if(done)return dialog.close();
      if(busy||!entries.length)return;
      process(async()=>{
        progress.hidden=false;
        progress.max=entries.length;
        progress.value=0;
        const tick=(n,total)=>{
          progress.value=n;
          status.textContent=t('Saving','저장 중','保存中')+' '+n+' / '+total;
        };
        tick(0,entries.length);
        let added=1, skipped=0;
        if(attachId)await storage.attach(attachId,entries[0]);
        else ({added,skipped}=await storage.save(prepare(),tick));
        if(!added){
          status.textContent=t('Nothing added. Check for duplicates or unreadable files.','추가된 자료가 없습니다. 중복되거나 읽을 수 없는 파일을 확인하세요.','追加されませんでした。重複や読み込めないファイルを確認してください。');
          return;
        }
        if(!attachId&&!records.some(r=>r.id.startsWith('R'))) {
          try {localStorage.setItem('reference-map:hide-samples','true');} catch {}
        }
        done=true;
        $('fieldset').hidden=true;
        status.textContent=t(added+' saved · '+skipped+' skipped',added+'개 저장 · '+skipped+'개 건너뜀',added+'件保存・'+skipped+'件スキップ');
        save.textContent=t('View map','지도 보기','マップを見る');
      });
    };
    $('.icon').onclick=()=>dialog.close();
    dialog.oncancel=event=>{if(busy)event.preventDefault();};
    dialog.onclose=()=>{
      if(busy||dialog.open)return;
      dialog.remove();
      if(done)location.reload();
    };
    switchSource('images');
    dialog.showModal();
  }

  window.referenceLibrary={
    open:records=>open(records),
    attach:id=>open([],id),
    load:()=>window.referenceStorage.load(),
    get help() {
      return '<h3>'+window.t('Your references','내 레퍼런스','自分の資料')+'</h3><p>'+localNote()+'</p>';
    }
  };
})();
