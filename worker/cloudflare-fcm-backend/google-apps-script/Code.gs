const RELAY_SECRET = 'egd360_gas_94a7c2e1f8b3d605'; // Must match GMAIL_GAS_SECRET in Cloudflare Worker

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents || '{}');
    if (!data.secret || data.secret !== RELAY_SECRET) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unauthorized' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (!data.to || !data.subject || !data.htmlBody) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Missing fields' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    MailApp.sendEmail({
      to: String(data.to).trim(),
      subject: String(data.subject),
      htmlBody: String(data.htmlBody),
      name: String(data.appName || 'EGD Drafting Studio')
    });
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
