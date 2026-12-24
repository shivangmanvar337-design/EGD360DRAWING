/**
 * EGD Drafting Studio — Responsive Copyright Footer & Real-Time Firebase Visitor Counter (v4.6.1)
 * Uses Firebase Realtime Database (Spark Free Plan) with atomic transaction (+1)
 * and sessionStorage deduplication (page refresh in same session does NOT increment).
 */
(function initEgdFooterAndVisitorCounter() {
  'use strict';

  const FOOTER_ID = 'egdGlobalCopyrightFooter';
  const SESSION_KEY = 'egd_website_visitor_counted_v1';
  const RTDB_PATH = 'site_stats/total_visitors';

  function isAndroidAppWebView() {
    if (typeof window.EgdNativeBridge !== 'undefined') return true;
    const ua = navigator.userAgent || '';
    return /EGDStudentApp|EGDDeveloperApp|;\s*wv\)/i.test(ua) || window.location.protocol === 'file:';
  }

  function injectStyles() {
    if (document.getElementById('egdFooterStylesV461')) return;
    const style = document.createElement('style');
    style.id = 'egdFooterStylesV461';
    style.textContent = `
      #${FOOTER_ID} {
        width: 100%;
        box-sizing: border-box;
        margin-top: 28px;
        padding: 18px 16px 24px;
        background: linear-gradient(180deg, #0f172a 0%, #0b1120 100%);
        border-top: 1px solid rgba(148, 163, 184, 0.22);
        color: #cbd5e1;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        text-align: center;
      }
      #${FOOTER_ID}.egd-android-footer {
        margin-top: 16px;
        padding: 14px 12px 76px;
        background: transparent;
        border-top: 1px solid rgba(148, 163, 184, 0.18);
        color: #64748b;
      }
      .egd-footer-inner {
        max-width: 1120px;
        margin: 0 auto;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 10px 18px;
      }
      .egd-visitor-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 5px 13px;
        border-radius: 999px;
        background: rgba(30, 58, 95, 0.65);
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: #e0f2fe;
        font-size: 12.5px;
        font-weight: 600;
        letter-spacing: 0.01em;
      }
      .egd-visitor-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #22c55e;
        box-shadow: 0 0 8px rgba(34, 197, 94, 0.75);
        flex-shrink: 0;
      }
      .egd-visitor-num {
        font-variant-numeric: tabular-nums;
        color: #ffffff;
        font-weight: 700;
      }
      .egd-copyright-text {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.5;
        color: inherit;
      }
      @media (max-width: 600px) {
        .egd-footer-inner {
          flex-direction: column;
          gap: 8px;
        }
        .egd-copyright-text {
          font-size: 12px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function renderFooter(inAndroidApp) {
    if (document.getElementById(FOOTER_ID)) return;
    injectStyles();

    const footer = document.createElement('footer');
    footer.id = FOOTER_ID;
    footer.setAttribute('role', 'contentinfo');
    if (inAndroidApp) footer.classList.add('egd-android-footer');

    const visitorHtml = inAndroidApp
      ? ''
      : `<div class="egd-visitor-pill" aria-live="polite">
           <span class="egd-visitor-dot" aria-hidden="true"></span>
           <span>Total Visitors:</span>
           <span id="egdTotalVisitorsValue" class="egd-visitor-num">...</span>
         </div>`;

    footer.innerHTML = `
      <div class="egd-footer-inner">
        ${visitorHtml}
        <p class="egd-copyright-text">&copy; 2026 EGD Drafting Studio. All Rights Reserved.</p>
      </div>
    `;

    document.body.appendChild(footer);
  }

  function formatCount(n) {
    const num = Number(n);
    return Number.isFinite(num) && num >= 0 ? num.toLocaleString('en-IN') : '0';
  }

  function connectRealtimeVisitorCounter() {
    const countEl = document.getElementById('egdTotalVisitorsValue');
    if (!countEl) return;

    let attempts = 0;
    const maxAttempts = 25;

    function attach() {
      if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length || typeof firebase.database !== 'function') {
        attempts += 1;
        if (attempts < maxAttempts) {
          setTimeout(attach, 250);
        } else {
          countEl.textContent = '—';
        }
        return;
      }

      const db = firebase.database();
      const counterRef = db.ref(RTDB_PATH);

      counterRef.on(
        'value',
        (snapshot) => {
          const val = snapshot.val();
          countEl.textContent = formatCount(val || 0);
        },
        (err) => {
          console.warn('[EGD Visitor Counter] Read error:', err && err.message ? err.message : err);
          countEl.textContent = '—';
        }
      );

      let alreadyCounted = false;
      try {
        alreadyCounted = sessionStorage.getItem(SESSION_KEY) === '1';
      } catch (e) {
        alreadyCounted = false;
      }

      if (!alreadyCounted) {
        counterRef
          .transaction((current) => (typeof current === 'number' ? current + 1 : 1))
          .then((result) => {
            if (result && result.committed) {
              try {
                sessionStorage.setItem(SESSION_KEY, '1');
              } catch (e) {}
            }
          })
          .catch((err) => {
            console.warn('[EGD Visitor Counter] Increment error:', err && err.message ? err.message : err);
          });
      }
    }

    attach();
  }

  function boot() {
    const inAndroidApp = isAndroidAppWebView();
    renderFooter(inAndroidApp);
    if (!inAndroidApp) {
      connectRealtimeVisitorCounter();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
