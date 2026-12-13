(() => {
  'use strict';

  const t = (en, ko, ja) => window.t?.(en, ko, ja) ?? en;
  // Public browser settings from one Google Cloud project. Never put an OAuth client secret here.
  const clientId = '';     // Web application OAuth client ID
  const developerKey = ''; // Browser API key restricted to the deployment and Google Picker
  const appId = '';        // Numeric Cloud project number
  const configured = Boolean(clientId && developerKey && appId);
  const scope = 'https://www.googleapis.com/auth/drive.file';
  const images = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error(t('Cannot connect to Google. Check your network and browser blocking settings.',
          'Google에 연결할 수 없습니다. 네트워크와 브라우저 차단 설정을 확인하세요.',
          'Google に接続できません。ネットワークとブラウザのブロック設定を確認してください。')));
      };
      document.head.append(script);
    });
  }

  async function loadPicker() {
    if (window.google?.picker) return;
    if (!window.gapi?.load) await loadScript('https://apis.google.com/js/api.js');
    await new Promise((resolve, reject) => {
      const fail = () => reject(new Error(t('Could not load the Google Drive file picker. Try again.',
        'Google Drive 파일 선택기를 불러오지 못했습니다. 다시 시도하세요.',
        'Google ドライブのファイル選択画面を読み込めません。もう一度お試しください。')));
      window.gapi.load('picker', {callback: resolve, onerror: fail, timeout: 15000, ontimeout: fail});
    });
  }

  function authorize() {
    const oauth = window.google.accounts.oauth2;
    return new Promise((resolve, reject) => {
      oauth.initTokenClient({
        client_id: clientId,
        scope,
        include_granted_scopes: false,
        callback(response) {
          if (response.error === 'access_denied') return resolve(null);
          if (!response.access_token || !oauth.hasGrantedAllScopes(response, scope)) {
            return reject(new Error(t('Allow Google Drive access to import the selected files.',
              '선택한 파일을 가져오려면 Google Drive 접근을 허용하세요.',
              '選択したファイルを取り込むには Google ドライブへのアクセスを許可してください。')));
          }
          resolve(response.access_token);
        },
        error_callback(error) {
          if (error.type === 'popup_closed') return resolve(null);
          reject(new Error(t('Could not open Google sign-in. Allow pop-ups and try again.',
            'Google 로그인 창을 열 수 없습니다. 팝업을 허용한 뒤 다시 시도하세요.',
            'Google のログイン画面を開けません。ポップアップを許可してもう一度お試しください。')));
        }
      }).requestAccessToken();
    });
  }

  function selectImages(token) {
    const picker = window.google.picker;
    const types = images.join(',');
    const view = new picker.DocsView(picker.ViewId.DOCS)
      .setMode(picker.DocsViewMode.LIST).setIncludeFolders(true).setMimeTypes(types);
    return new Promise((resolve, reject) => {
      const dialog = new picker.PickerBuilder()
        .setAppId(appId).setDeveloperKey(developerKey).setOAuthToken(token)
        .setLocale(t('en', 'ko', 'ja')).setTitle(t('Choose photos to import', '가져올 사진 선택', '取り込む写真を選択')).addView(view)
        .setSelectableMimeTypes(types).enableFeature(picker.Feature.MULTISELECT_ENABLED)
        .setCallback(({action, docs}) => {
          if (action === picker.Action.PICKED) resolve(docs);
          else if (action === picker.Action.CANCEL) resolve([]);
          else if (action === picker.Action.ERROR) reject(new Error(t('Could not select photos from Google Drive.',
            'Google Drive에서 사진을 선택하지 못했습니다.', 'Google ドライブで写真を選択できません。')));
          else return;
          dialog.dispose();
        }).build();
      dialog.setVisible(true);
    });
  }

  async function download({id, resourceKey}, token) {
    const headers = {Authorization: 'Bearer ' + token};
    if (resourceKey) headers['X-Goog-Drive-Resource-Keys'] = id + '/' + resourceKey;
    const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?supportsAllDrives=true&';
    async function get(query) {
      const response = await fetch(url + query, {headers, cache: 'no-store'}).catch(() => {
        throw new Error(t('Lost connection to Google Drive. Check your internet connection and try again.',
          'Google Drive 연결이 끊겼습니다. 인터넷 연결을 확인한 뒤 다시 시도하세요.',
          'Google ドライブとの接続が切れました。インターネット接続を確認してもう一度お試しください。'));
      });
      if (response.status === 401) throw new Error(t('Your Google session expired. Sign in again.',
        'Google 로그인이 만료되었습니다. 다시 연결하세요.', 'Google のセッションが切れました。もう一度ログインしてください。'));
      if (!response.ok) throw new Error(t('Could not read the photo from Google Drive. Check file permissions.',
        'Google Drive에서 사진을 읽지 못했습니다. 파일 접근 권한을 확인하세요.',
        'Google ドライブの写真を読み込めません。ファイルのアクセス権を確認してください。'));
      return response;
    }
    const metadata = await get('fields=name,mimeType,capabilities(canDownload)');
    const meta = await metadata.json();
    if (!meta.capabilities?.canDownload) throw new Error(t('Select only photos that allow downloads.',
      '다운로드가 제한된 사진을 제외하고 다시 선택하세요.', 'ダウンロードが許可された写真だけを選んでください。'));
    if (!images.includes(meta.mimeType)) throw new Error(t('Choose a supported image format.',
      '지원하는 이미지 형식만 선택하세요.', '対応している画像形式を選んでください。'));
    const media = await get('alt=media');
    const blob = await media.blob();
    return new File([blob], meta.name, {type: meta.mimeType});
  }

  async function pick() {
    if (!configured) throw new Error(t('Google Drive is not configured. You can add photos from your device.',
      '운영자가 Google Drive 연결을 설정해야 합니다. 기기에서 사진을 추가할 수 있습니다.',
      'Google ドライブ連携は未設定です。端末から写真を追加できます。'));
    await Promise.all([
      window.google?.accounts?.oauth2 || loadScript('https://accounts.google.com/gsi/client'),
      loadPicker()
    ]);
    const token = await authorize();
    if (!token) return [];
    const selected = await selectImages(token);
    const files = [];
    for (const item of selected) files.push(await download(item, token));
    return files;
  }

  window.referenceDrive = {configured, pick};
})();
