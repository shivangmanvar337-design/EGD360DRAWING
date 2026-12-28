export const ALLOWED_CATEGORIES = [
  'General Announcements','New EGD Questions','New Solutions','Drawing Practice Updates',
  'New Study Materials','New PDF Materials','Exam Reminders','Important Student Notices',
  'Account Security Alerts','App and Website Updates'
];
export function validateDevicePayload(b) {
  if (!b || !b.deviceId || !b.fcmToken || !['android','web'].includes(b.platform)) return 'Invalid device payload';
  return null;
}
export function validateNotificationPayload(b) {
  if (!b || !b.title || !b.message) return 'title and message are required';
  if (b.category && !ALLOWED_CATEGORIES.includes(b.category)) return 'Invalid category';
  if (b.platform && !['android','web','both'].includes(b.platform)) return 'Invalid platform';
  if (b.audience && !['all','individual','selected','selected_users','topic'].includes(b.audience)) return 'Invalid audience';
  if (b.audience === 'individual' && !String(b.targetUid || '').trim()) return 'targetUid is required for individual audience';
  if ((b.audience === 'selected' || b.audience === 'selected_users') && !String(b.targetUid || '').trim() && !(Array.isArray(b.targetUids) && b.targetUids.some((x) => String(x || '').trim()))) {
    return 'targetUid or targetUids is required for selected audience';
  }
  return null;
}
