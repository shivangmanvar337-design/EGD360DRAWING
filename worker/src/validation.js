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
  if (b.audience && !['all','individual','selected','topic'].includes(b.audience)) return 'Invalid audience';
  return null;
}
