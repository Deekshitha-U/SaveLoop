// Reminder helpers used by the page and in-app notifier.
export const REMINDER_POLL_INTERVAL_MS = 10_000;
export const REMINDERS_CHANGED_EVENT = 'saveloop:reminders-changed';

export function getDueReminders(reminders, now = Date.now()) {
  if (!Array.isArray(reminders)) return [];
  return reminders
    .filter((r) => {
      if (!r?._id || r.completed || !r.remindAt) return false;
      const timestamp = new Date(r.remindAt).getTime();
      return Number.isFinite(timestamp) && timestamp <= now;
    })
    .sort((a, b) => new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime());
}

export function getReminderNoticeKey(uid, reminder) {
  // A rescheduled reminder has a new key, so it can alert again.
  return `saveloop:reminder-dismissed:v2:${uid}:${reminder._id}:${new Date(reminder.remindAt).getTime()}`;
}

export function getSafeBookmarkUrl(bookmark) {
  try {
    const url = new URL(bookmark?.url);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
