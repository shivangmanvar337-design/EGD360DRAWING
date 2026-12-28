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
  const rawAud = String(b.audience || b.targetAudience || b.recipientType || '').trim().toLowerCase();
  if (rawAud && !['all','all_users','all_students','individual','user','single','selected','selected_users','topic'].includes(rawAud) && !rawAud.startsWith('topic_')) {
    return 'Invalid audience';
  }
  const singleUid = String(b.targetUid || b.selectedUid || b.uid || b.studentUid || b.recipientUid || '').trim();
  const isIndividual = rawAud === 'individual' || rawAud === 'user' || rawAud === 'single';
  if (isIndividual && (!singleUid || singleUid.toLowerCase() === 'all')) {
    return 'targetUid is required for individual audience';
  }
  if (rawAud === 'selected' || rawAud === 'selected_users') {
    const hasList = Array.isArray(b.targetUids) && b.targetUids.some((x) => {
      const s = String(x || '').trim();
      return s && s.toLowerCase() !== 'all';
    });
    if ((!singleUid || singleUid.toLowerCase() === 'all') && !hasList) {
      return 'targetUid or targetUids is required for selected audience';
    }
  }
  return null;
}
