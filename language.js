(() => {
  'use strict';
  const select=document.querySelector('#language');
  const key='reference-map:language';
  let lang='en';
  try { lang=localStorage.getItem(key)||lang; } catch {}
  if(!['en','ko','ja'].includes(lang))lang='en';
  window.lang=document.documentElement.lang=select.value=lang;
  const t=window.t=(en,ko,ja)=>lang==='ja'?ja:lang==='ko'?ko:en;
  select.onchange=()=>{
    try { localStorage.setItem(key,select.value); location.reload(); }
    catch { select.value=lang; }
  };
  const $=s=>document.querySelector(s);
  function label(s,label){
    const el=$(s);
    el.title=label;
    el.setAttribute('aria-label',label);
  }
  document.title='Refmix · '+t('Reference map','레퍼런스 지도','リファレンスマップ');
  label('#language',t('Language','언어','言語'));
  label('.brand',t('Home','처음으로','ホーム'));
  label('#q',t('Search and add keywords','키워드 검색 및 추가','キーワードを検索して追加'));
  label('[data-act=tray]',t('Compare two images','사진 두 장 나란히 비교','画像を2枚並べて比較'));
  label('.help',t('Help','사용법','使い方'));
  label('[data-act=minus]',t('Zoom out','축소','縮小'));
  label('[data-act=plus]',t('Zoom in','확대','拡大'));
  for(const s of ['#fit','#fitView'])label(s,t('Fit map','화면에 맞추기','全体表示'));
  $('nav').setAttribute('aria-label',t('View and filters','보기와 필터','表示と絞り込み'));
  $('#detail').setAttribute('aria-label',t('Image details','사진 정보','画像の詳細'));
  $('[data-act=add]').textContent=t('＋ Add','＋ 자료 추가','＋ 追加');
  $('[data-act=tray]').firstChild.nodeValue=t('My pair ','내 조합 ','マイペア ');
  $('[data-act=map]').lastChild.nodeValue=t('Map','관계도','マップ');
  $('[data-act=grid]').lastChild.nodeValue=t('Gallery','사진','一覧');
  $('#all').textContent=t('All','전체','すべて');
})();
