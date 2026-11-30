import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { BellRing, ExternalLink, X } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useBookmarkStore } from '../../store/bookmarkStore';
import { reminderService } from '../../services/reminderService';
import { prettyDateTime } from '../../utils/dateUtils';
import { getDueReminders, getSafeBookmarkUrl, REMINDERS_CHANGED_EVENT } from '../../utils/dueReminders';

const POLL_MS = 10_000;
const MAX_VISIBLE = 3;
const keyFor = (reminder) => `${reminder._id}:${new Date(reminder.remindAt).getTime()}`;
const getUserKey = (user) => user ? String(user.firebaseUid || user.uid || user._id || user.email || 'signed-in') : '';

/**
 * Installed once at App level. No debug panels, hidden status requirements, or
 * browser notification permissions. Pending due reminders appear immediately
 * on sign-in, then are checked every 10 seconds while SaveLoop is open.
 */
export default function ReminderNotifier() {
  const user = useAuthStore((state) => state.user);
  const userKey = getUserKey(user);
  const [due, setDue] = useState([]);
  const dismissed = useRef(new Set());
  const busy = useRef(false);
  const alive = useRef(true);
  const warned = useRef(false);

  const check = useCallback(async () => {
    if (!userKey || busy.current) return;
    busy.current = true;
    try {
      const items = await reminderService.list();
      if (!alive.current || getUserKey(useAuthStore.getState().user) !== userKey) return;
      if (!Array.isArray(items)) throw new Error('Invalid reminders response');
      // Never suppress a due reminder merely because it has already been
      // seen. Only a deliberate Dismiss or completed status hides it.
      setDue(getDueReminders(items).filter((reminder) => !dismissed.current.has(keyFor(reminder))).slice(0, MAX_VISIBLE));
      warned.current = false;
    } catch (error) {
      console.error('[SaveLoop] Failed to check due reminders:', error);
      if (alive.current && getUserKey(useAuthStore.getState().user) === userKey && !warned.current) {
        toast.error('Reminders could not be checked. Please check your connection.');
        warned.current = true;
      }
    } finally {
      busy.current = false;
    }
  }, [userKey]);

  useEffect(() => {
    alive.current = true;
    dismissed.current = new Set();
    warned.current = false;
    busy.current = false;
    if (!userKey) { setDue([]); return undefined; }

    void check();
    const interval = window.setInterval(check, POLL_MS);
    const onChanged = () => void check();
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    window.addEventListener(REMINDERS_CHANGED_EVENT, onChanged);
    window.addEventListener('focus', onChanged);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive.current = false;
      window.clearInterval(interval);
      window.removeEventListener(REMINDERS_CHANGED_EVENT, onChanged);
      window.removeEventListener('focus', onChanged);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check, userKey]);

  const dismiss = (reminder) => {
    dismissed.current.add(keyFor(reminder));
    setDue((existing) => existing.filter((item) => keyFor(item) !== keyFor(reminder)));
  };

  const openBookmark = async (reminder) => {
    const bookmark = reminder.bookmarkId;
    const url = getSafeBookmarkUrl(bookmark);
    if (!url) { toast.error('The original bookmark link is unavailable.'); return; }
    // This runs directly in the click handler, preventing popup blockers.
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    // Some browsers return null with noopener even though the tab opened.
    // Do not treat that return value alone as a failure.
    void opened;
    dismiss(reminder);
    try {
      await reminderService.update(reminder._id, { completed: true });
      if (bookmark?._id && bookmark.status === 'pending') {
        try { await useBookmarkStore.getState().update(bookmark._id, { status: 'completed' }); }
        catch (error) { console.error('[SaveLoop] Bookmark status update failed:', error); }
      }
      window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));
      toast.success('Reminder completed');
    } catch (error) {
      // A failed completion must be retried on the next poll instead of
      // silently marking the reminder as finished.
      dismissed.current.delete(keyFor(reminder));
      console.error('[SaveLoop] Reminder completion failed:', error);
      toast.error('Bookmark opened, but reminder completion failed.');
    }
  };

  if (!userKey || due.length === 0) return null;
  return createPortal(
    <div aria-live="polite" aria-label="Your reminders" className="sl-reminder-notifications">
      {due.map((reminder) => (
        <section role="alert" className="sl-reminder-toast" key={keyFor(reminder)}>
          <BellRing size={22} className="sl-reminder-toast-icon" aria-hidden="true" />
          <div className="sl-reminder-toast-content">
            <strong>Time to revisit your bookmark</strong>
            <p>{reminder.bookmarkId?.title || 'Your saved bookmark'}</p>
            <small>{prettyDateTime(reminder.remindAt)}</small>
            <button type="button" className="sl-reminder-open" onClick={() => void openBookmark(reminder)}>
              Open Bookmark <ExternalLink size={15} aria-hidden="true" />
            </button>
          </div>
          <button className="sl-reminder-dismiss" type="button" aria-label="Dismiss reminder" title="Dismiss"
            onClick={() => dismiss(reminder)}><X size={18} /></button>
        </section>
      ))}
    </div>,
    document.body,
  );
}
