import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { AlarmClock, BellRing, Plus, CheckCircle2, Trash2, CalendarDays } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import ReminderTimeFields, { fieldsFromDate, dateFromFields } from '../../components/reminders/ReminderTimeFields';
import { reminderService } from '../../services/reminderService';
import { bookmarkService } from '../../services/bookmarkService';
import { prettyDateTime } from '../../utils/dateUtils';
import { REMINDERS_CHANGED_EVENT } from '../../utils/dueReminders';

const CATEGORY = { all: 'All reminders', upcoming: 'Upcoming', due: 'Due / Overdue', completed: 'Completed' };
const broadcast = () => window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));

export default function RemindersPage() {
  const [reminders, setReminders] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarkId, setBookmarkId] = useState('');
  const [time, setTime] = useState(() => fieldsFromDate());
  const [filter, setFilter] = useState('all');
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [reminderError, setReminderError] = useState('');
  const [bookmarksError, setBookmarksError] = useState('');
  const [rescheduleId, setRescheduleId] = useState(null);
  const [rescheduleTime, setRescheduleTime] = useState(() => fieldsFromDate());

  const refresh = useCallback(async () => {
    // Reminder loading must succeed independently of bookmark loading.
    const [r, b] = await Promise.allSettled([reminderService.list(), bookmarkService.list()]);
    if (r.status === 'fulfilled' && Array.isArray(r.value)) {
      setReminders(r.value);
      setReminderError('');
    } else {
      setReminderError('Could not load your reminders. Please try again.');
      console.error('[SaveLoop] Reminder list failed:', r.status === 'rejected' ? r.reason : r.value);
    }
    if (b.status === 'fulfilled' && Array.isArray(b.value)) {
      setBookmarks(b.value);
      setBookmarksError('');
    } else {
      setBookmarksError('Saved bookmarks could not be loaded.');
      console.error('[SaveLoop] Bookmark list failed:', b.status === 'rejected' ? b.reason : b.value);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => {
      setNow(Date.now());
      void refresh();
    }, 20_000);
    const onChange = () => { setNow(Date.now()); void refresh(); };
    window.addEventListener(REMINDERS_CHANGED_EVENT, onChange);
    return () => { window.clearInterval(interval); window.removeEventListener(REMINDERS_CHANGED_EVENT, onChange); };
  }, [refresh]);

  const groups = useMemo(() => ({
    upcoming: reminders.filter((r) => !r.completed && new Date(r.remindAt).getTime() > now),
    due: reminders.filter((r) => !r.completed && new Date(r.remindAt).getTime() <= now),
    completed: reminders.filter((r) => r.completed),
  }), [reminders, now]);
  const visible = useMemo(() => (filter === 'all' ? reminders : groups[filter] || [])
    .slice().sort((a, b) => Number(a.completed) - Number(b.completed) || new Date(a.remindAt) - new Date(b.remindAt)), [filter, groups, reminders]);

  const create = async (event) => {
    event.preventDefault();
    if (!bookmarkId) { toast.error('Choose a bookmark'); return; }
    const date = dateFromFields(time);
    if (!date || date.getTime() <= Date.now()) { toast.error('Select a future reminder date and time'); return; }
    setBusy(true);
    try {
      await reminderService.create({ bookmarkId, remindAt: date.toISOString() });
      setBookmarkId('');
      setTime(fieldsFromDate());
      toast.success(`Reminder set for ${prettyDateTime(date)}`);
      broadcast();
      await refresh();
    } catch (error) {
      toast.error(error?.message || 'Could not save reminder');
    } finally { setBusy(false); }
  };

  const toggle = async (reminder) => {
    try {
      await reminderService.update(reminder._id, { completed: !reminder.completed });
      broadcast();
      await refresh();
      toast.success(reminder.completed ? 'Reminder moved to pending' : 'Reminder completed');
    } catch (error) { toast.error(error.message); }
  };

  const reschedule = async (id) => {
    const date = dateFromFields(rescheduleTime);
    if (!date || date.getTime() <= Date.now()) { toast.error('Select a future reminder date and time'); return; }
    try {
      await reminderService.update(id, { remindAt: date.toISOString(), completed: false });
      setRescheduleId(null);
      broadcast();
      await refresh();
      toast.success('Reminder rescheduled');
    } catch (error) { toast.error(error.message); }
  };

  const remove = async (reminder) => {
    if (!window.confirm('Delete this reminder?')) return;
    try {
      await reminderService.remove(reminder._id);
      broadcast();
      await refresh();
      toast.success('Reminder deleted');
    } catch (error) { toast.error(error.message); }
  };

  return (
    <>
      <PageHeader eyebrow="REVISIT WHAT YOU SAVED" title={<>Your <span className="accent">Reminders</span></>}
        description="Plan time to revisit your saved bookmarks." />
      <div className="stats-grid three-stats sl-reminder-filter-grid">
        {[
          { id: 'upcoming', icon: BellRing, count: groups.upcoming.length },
          { id: 'due', icon: AlarmClock, count: groups.due.length },
          { id: 'completed', icon: CheckCircle2, count: groups.completed.length },
        ].map(({ id, icon: Icon, count }) => (
          <button type="button" key={id} aria-pressed={filter === id}
            onClick={() => setFilter((prev) => prev === id ? 'all' : id)}
            className={`panel mini-stat sl-reminder-stat ${filter === id ? 'sl-selected' : ''}`}>
            <Icon size={23} /><strong>{count}</strong><span>{CATEGORY[id]}</span>
          </button>
        ))}
      </div>

      <form className="panel reminder-form sl-reminder-form" onSubmit={create}>
        <div className="sl-reminder-form-intro">
          <h3><Plus size={20} /> Add reminder</h3>
          <p>Choose a bookmark and a time.</p>
        </div>
        <select className="input" required value={bookmarkId} onChange={(event) => setBookmarkId(event.target.value)} aria-label="Choose bookmark">
          <option value="">Choose a bookmark...</option>
          {bookmarks.map((b) => <option key={b._id} value={b._id}>{b.title || b.url}</option>)}
        </select>
        <ReminderTimeFields prefix="new-reminder" value={time} onChange={setTime} />
        <Button type="submit" loading={busy}><Plus size={17} /> Set reminder</Button>
      </form>
      {reminderError && <p role="alert" className="sl-friendly-error">{reminderError}</p>}
      {bookmarksError && <p role="alert" className="sl-friendly-error">{bookmarksError}</p>}

      <div className="panel reminders-list">
        <div className="sl-reminder-list-head">
          <h2>{CATEGORY[filter]} ({visible.length})</h2>
          {filter !== 'all' && <button type="button" className="btn btn-outline btn-sm" onClick={() => setFilter('all')}>Show all</button>}
        </div>
        {visible.length ? visible.map((reminder) => (
          <div className={`reminder-row ${reminder.completed ? 'is-complete' : ''}`} key={reminder._id}>
            <span className="reminder-icon"><CalendarDays size={21} /></span>
            <div>
              <strong>{reminder.bookmarkId?.title || 'Saved bookmark'}</strong>
              <small>{prettyDateTime(reminder.remindAt)}
                {reminder.completed ? ' · Completed' : new Date(reminder.remindAt).getTime() <= now ? ' · Due / Overdue' : ' · Upcoming'}
              </small>
            </div>
            <div className="reminder-actions">
              <button className="btn btn-outline btn-sm" type="button" onClick={() => {
                setRescheduleId(reminder._id);
                setRescheduleTime(fieldsFromDate(reminder.remindAt));
              }}>Reschedule</button>
              <button className="btn btn-outline btn-sm" type="button" onClick={() => void toggle(reminder)}>
                {reminder.completed ? 'Mark pending' : 'Complete'}
              </button>
              <button type="button" title="Delete reminder" aria-label="Delete reminder" className="icon-btn" onClick={() => void remove(reminder)}><Trash2 size={17} /></button>
            </div>
            {rescheduleId === reminder._id && (
              <div className="reschedule-inline sl-reschedule-fields">
                <ReminderTimeFields prefix={`reschedule-${reminder._id}`} value={rescheduleTime} onChange={setRescheduleTime} />
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void reschedule(reminder._id)}>Save time</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setRescheduleId(null)}>Cancel</button>
              </div>
            )}
          </div>
        )) : <EmptyState title={filter === 'all' ? 'No reminders yet' : `No ${CATEGORY[filter].toLowerCase()} reminders`}
          description={filter === 'all' ? 'Choose a bookmark and set a reminder above.' : 'Try another reminder filter.'} />}
      </div>
    </>
  );
}
