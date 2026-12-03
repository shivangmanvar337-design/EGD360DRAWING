// EGD Drafting Studio — Gmail OTP delivery relay.
// Store RELAY_SECRET in Apps Script > Project Settings > Script Properties.
// Never paste the secret into this source file or commit it to a ZIP.
const RELAY_SECRET_PROPERTY = 'RELAY_SECRET';
const APPROVED_REPLY_TO = 'shivangmanvar2009@gmail.com';

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  // Public, non-sensitive deployment check. Does not reveal the secret.
  const configured = Boolean(PropertiesService.getScriptProperties().getProperty(RELAY_SECRET_PROPERTY));
  return jsonResponse({ ok: true, service: 'EGD OTP email relay', secretConfigured: configured });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Missing request body' });
    }
    if (e.postData.contents.length > 30000) {
      return jsonResponse({ ok: false, error: 'Request too large' });
    }

    const data = JSON.parse(e.postData.contents || '{}');
    const expectedSecret = PropertiesService.getScriptProperties().getProperty(RELAY_SECRET_PROPERTY);
    if (!expectedSecret || !data.secret || data.secret !== expectedSecret) {
      return jsonResponse({ ok: false, error: 'Unauthorized' });
    }

    const to = String(data.to || '').trim();
    const subject = String(data.subject || '').trim();
    const htmlBody = String(data.htmlBody || '');
    const requestedReplyTo = String(data.replyTo || '').trim().toLowerCase();
    if (requestedReplyTo && requestedReplyTo !== APPROVED_REPLY_TO) {
      return jsonResponse({ ok: false, error: 'Invalid reply-to address' });
    }
    if (!to || to.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !htmlBody) {
      return jsonResponse({ ok: false, error: 'Invalid or missing mail fields' });
    }

    const options = {
      to: to,
      subject: subject.slice(0, 180),
      htmlBody: htmlBody,
      name: 'EGD Drafting Studio'
    };
    // MailApp sends from the Google account that owns/runs this deployment.
    // replyTo is fixed to the confirmed project contact; it cannot be supplied by callers.
    options.replyTo = APPROVED_REPLY_TO;
    MailApp.sendEmail(options);
    return jsonResponse({ ok: true });
  } catch (err) {
    console.error(err);
    return jsonResponse({ ok: false, error: 'Email relay failed' });
  }
}
