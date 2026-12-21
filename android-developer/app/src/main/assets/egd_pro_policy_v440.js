/**
 * EGD Drafting Studio — Website Free Education Policy & Interactive Sheet Guard (v4.4.0)
 * - Keeps GTU Papers, GTU Text Solutions, All Chapters Questions & Text Solutions,
 *   Chapter-wise Theory, PYQ Questions & Text Solutions, and AI Assistant 100% FREE.
 * - Website NEVER queries `pro_payloads` and NEVER delivers Pro Interactive Sheet payloads.
 * - Clicking any Pro Interactive Sheet feature on the Website opens the exact bilingual notice modal.
 */
(function initEgdWebsiteProPolicy() {
  'use strict';

  const OFFICIAL_ANDROID_APK_URL =
    'https://github.com/shivangmanvar337-design/EGD360DRAWING/releases/latest/download/EGD-PRO-RELEASE.apk';

  const NOTICE_EN =
    '🔒 Pro Content is Protected! Please download our official Android Application and log in to your account to access Pro version content.';
  const NOTICE_GU =
    'પ્રો વર્ઝનનું કન્ટેન્ટ સુરક્ષિત છે! પ્રો કન્ટેન્ટ જોવા માટે અમારી ઓફિશિયલ Android એપ્લિકેશન ડાઉનલોડ કરો અને તમારા એકાઉન્ટથી લોગીન કરો.';

  function isAndroidAppWebView() {
    return Boolean(window.AndroidDrmBridge || window.AndroidFileBridge || window.AndroidProBridge);
  }

  function showWebsiteProInteractiveModal() {
    const existing = document.getElementById('egd-website-pro-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'egd-website-pro-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483645;background:rgba(15,23,42,0.7);display:flex;align-items:center;justify-content:center;padding:16px;';

    const card = document.createElement('div');
    card.style.cssText =
      'width:100%;max-width:440px;background:#FFFFFF;border-radius:18px;padding:22px;box-shadow:0 20px 50px rgba(0,0,0,0.3);font-family:system-ui,-apple-system,sans-serif;color:#0F172A;';

    card.innerHTML = `
      <div style="font-size:17px;font-weight:900;color:#0B3EA8;margin-bottom:10px;">EGD PRO — ₹20 / 6 Months</div>
      <p style="font-size:14px;line-height:1.55;margin:0 0 12px;color:#0F172A;font-weight:600;">${NOTICE_EN}</p>
      <p style="font-size:13.5px;line-height:1.6;margin:0 0 18px;color:#334155;">${NOTICE_GU}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <a href="${OFFICIAL_ANDROID_APK_URL}" target="_blank" rel="noopener noreferrer"
           style="flex:1;min-width:160px;text-align:center;text-decoration:none;background:#0B3EA8;color:#FFFFFF;padding:12px 14px;border-radius:12px;font-size:13.5px;font-weight:800;">
           Download Android App
        </a>
        <button type="button" id="egdWebsiteProCloseBtn"
           style="border:1px solid #CBD5E1;background:#F8FAFC;color:#0F172A;padding:12px 16px;border-radius:12px;font-size:13.5px;font-weight:700;cursor:pointer;">
           Close
        </button>
      </div>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);
    const closeBtn = document.getElementById('egdWebsiteProCloseBtn');
    if (closeBtn) closeBtn.onclick = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  }

  window.EGD_PRO_POLICY = {
    version: '4.4.0',
    priceInr: 20,
    durationDays: 180,
    officialAndroidApkUrl: OFFICIAL_ANDROID_APK_URL,
    noticeEn: NOTICE_EN,
    noticeGu: NOTICE_GU,
    isAndroidAppWebView,
    showWebsiteProInteractiveModal,
    /**
     * Guards ONLY Interactive Sheet actions.
     * Never call for Free GTU papers, Chapter questions, PYQ questions, Text Solutions, Theory, or AI text answers.
     */
    guardInteractiveSheetAction(sourceType, questionId, onAuthorized) {
      if (!isAndroidAppWebView()) {
        showWebsiteProInteractiveModal();
        return false;
      }
      if (window.AndroidProBridge && typeof window.AndroidProBridge.openProActivation === 'function') {
        window.AndroidProBridge.verifyOrPromptPro(String(sourceType || 'CHAPTER'), String(questionId || ''));
        return true;
      }
      if (typeof onAuthorized === 'function') onAuthorized();
      return true;
    }
  };
})();
