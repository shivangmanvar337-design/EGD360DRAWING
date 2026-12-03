/**
 * EGD Drafting Studio v3.9.7 — Secure Google Apps Script Email OTP Relay
 * Setup in Apps Script Editor:
 *   1. Project Settings -> Script Properties -> Add property:
 *      Name : RELAY_SECRET
 *      Value: <same random secret you set as GMAIL_GAS_SECRET in Cloudflare Worker>
 *   2. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone)
 */
function doPost(e) {
  try {
    const expectedSecret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET');
    if (!expectedSecret || expectedSecret.length < 16) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Server relay secret not configured' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!data.secret || data.secret !== expectedSecret) {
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
