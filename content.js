/**
 * TVer Screenshot Extension
 * https://github.com/your-username/tver-screenshot
 *
 * TVerの動画プレイヤーにスクリーンショットボタンを追加するChrome拡張機能。
 * 全画面ボタンの隣にカメラアイコンを注入し、クリックで現在フレームをPNG保存する。
 *
 * ファイル命名規則: {番組名}_{エピソードタイトル}_{分}-{秒}.png
 *
 * --- TVerのDOM構造メモ ---
 * プレイヤー : .video-js#vjs_video_3
 * ボタン共通 : Button_button__ZKEys Button_plain__kX08y Button_md__xiSS7
 * 全画面     : [class*="Fullscreen_icon"]  44×44px, padding:0, color:#fff
 * 画質       : [class*="Quality_label"]
 * 速度       : [class*="Speed_label"]
 * 番組名     : [class*="EpisodeDescription_seriesTitle"]  (h2)
 * 話タイトル : [class*="EpisodeDescription_title"]        (h1)
 */

(function () {
  'use strict';

  const BUTTON_ID = 'tver-ss-btn';

  // ------------------------------------------------------------------
  // スクリーンショット撮影
  // ------------------------------------------------------------------

  function captureScreenshot() {
    const video = document.querySelector('video');
    if (!video) { showToast('動画が見つかりません', 'error'); return; }

    try {
      const canvas = document.createElement('canvas');
      canvas.width  = video.videoWidth  || 1280;
      canvas.height = video.videoHeight || 720;
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

      canvas.toBlob((blob) => {
        if (!blob) { showToast('画像の生成に失敗しました', 'error'); return; }

        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement('a'), {
          href: url,
          download: buildFilename(video),
          style: 'display:none',
        });
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);

        showToast('📸 保存しました！');
        flashButton();
      }, 'image/png');
    } catch (e) {
      showToast('エラー: ' + e.message, 'error');
    }
  }

  /**
   * ファイル名を生成する
   * 形式: {番組名}_{エピソードタイトル}_{分}-{秒}.png
   * タイトル部分は最大200文字でカット
   */
  function buildFilename(video) {
    const sanitize = (s) => (s || '').replace(/[\\/:*?"<>|]/g, '_').trim();

    const series  = sanitize(document.querySelector('[class*="EpisodeDescription_seriesTitle"]')?.innerText);
    const episode = sanitize(document.querySelector('[class*="EpisodeDescription_title"]')?.innerText);
    const title   = [series, episode].filter(Boolean).join('_').slice(0, 200) || 'tver';

    const t   = Math.floor(video.currentTime);
    const min = Math.floor(t / 60);
    const sec = String(t % 60).padStart(2, '0');

    return `${title}_${min}-${sec}.png`;
  }

  // ------------------------------------------------------------------
  // UI
  // ------------------------------------------------------------------

  function showToast(msg, type = 'success') {
    document.getElementById('tver-ss-toast')?.remove();
    const el = document.createElement('div');
    el.id        = 'tver-ss-toast';
    el.className = `tver-ss-toast tver-ss-toast--${type}`;
    el.textContent = msg;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('tver-ss-toast--show'));
    setTimeout(() => {
      el.classList.remove('tver-ss-toast--show');
      setTimeout(() => el.remove(), 350);
    }, 2200);
  }

  function flashButton() {
    const btn = document.getElementById(BUTTON_ID);
    btn?.classList.add('tver-ss-btn--ok');
    setTimeout(() => btn?.classList.remove('tver-ss-btn--ok'), 700);
  }

  function createButton() {
    const btn = document.createElement('button');
    btn.id        = BUTTON_ID;
    btn.type      = 'button';
    btn.className = 'tver-ss-btn Button_button__ZKEys Button_plain__kX08y Button_md__xiSS7';
    btn.setAttribute('aria-label', 'スクリーンショット');
    btn.setAttribute('title', 'スクリーンショットを保存');
    btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
        fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round" stroke-linejoin="round" width="20" height="20">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
      <circle cx="12" cy="13" r="4"/>
    </svg>`;

    // キャプチャフェーズで全ポインターイベントを遮断（プレイヤーへの伝播を防ぐ）
    ['mousedown', 'mouseup', 'click', 'pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(ev => {
      btn.addEventListener(ev, (e) => {
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (ev === 'click') captureScreenshot();
      }, true);
    });

    return btn;
  }

  // ------------------------------------------------------------------
  // ボタン注入
  // ------------------------------------------------------------------

  function tryInject() {
    if (document.getElementById(BUTTON_ID)) return true;

    // 全画面ボタンの直前に挿入（最優先）
    const fullscreenBtn = document.querySelector('[class*="Fullscreen_icon"]');
    if (fullscreenBtn) {
      fullscreenBtn.parentElement.insertBefore(createButton(), fullscreenBtn);
      return true;
    }

    // 画質ボタンの直後（フォールバック1）
    const qualityBtn = document.querySelector('[class*="Quality_label"]');
    if (qualityBtn) {
      qualityBtn.parentElement.insertBefore(createButton(), qualityBtn.nextSibling);
      return true;
    }

    // video-js 内の末尾ボタンの直前（フォールバック2）
    const videoJs = document.querySelector('.video-js');
    if (videoJs) {
      const btns = videoJs.querySelectorAll('button');
      if (btns.length > 0) {
        const last = btns[btns.length - 1];
        last.parentElement.insertBefore(createButton(), last);
        return true;
      }
    }

    return false;
  }

  // ------------------------------------------------------------------
  // 起動・監視
  // ------------------------------------------------------------------

  let attempts = 0;

  function attempt() {
    if (tryInject()) return;
    if (++attempts < 40) setTimeout(attempt, 500);
  }

  // SPA遷移・動的DOM変化に対応
  new MutationObserver(() => {
    if (!document.getElementById(BUTTON_ID)) {
      attempts = 0;
      attempt();
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  attempt();
})();
