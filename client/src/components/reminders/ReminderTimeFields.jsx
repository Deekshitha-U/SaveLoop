
import { prettyDateTime } from '../../utils/dateUtils';

const pad = (n) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => pad(i));

export function fieldsFromDate(date = new Date(Date.now() + 3 * 60_000)) {
  const d = new Date(date);
  const hour = d.getHours();

  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    hour: String(hour % 12 || 12),
    minute: pad(d.getMinutes()),
    period: hour >= 12 ? 'PM' : 'AM',
  };
}

export function dateFromFields(fields) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fields?.date || '');
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(fields.hour);
  const minute = Number(fields.minute);

  if (
    !Number.isInteger(hour) || hour < 1 || hour > 12 ||
    !Number.isInteger(minute) || minute < 0 || minute > 59 ||
    !['AM', 'PM'].includes(fields.period)
  ) {
    return null;
  }

  const hour24 = (hour % 12) + (fields.period === 'PM' ? 12 : 0);
  const result = new Date(year, month - 1, day, hour24, minute, 0, 0);

  if (
    result.getFullYear() !== year ||
    result.getMonth() !== month - 1 ||
    result.getDate() !== day ||
    result.getHours() !== hour24
  ) {
    return null;
  }

  return result;
}

export default function ReminderTimeFields({
  value,
  onChange,
  prefix = 'reminder',
}) {
  const patch = (field, next) => {
    onChange((previous) => ({ ...previous, [field]: next }));
  };

  const selectedDate = dateFromFields(value);

  return (
    <div className="sl-time-fields">
      <label>
        <span>Date</span>
        <input
          className="input"
          type="date"
          id={`${prefix}-date`}
          min={fieldsFromDate(new Date()).date}
          value={value.date}
          required
          onChange={(e) => patch('date', e.target.value)}
        />
      </label>

      <label>
        <span>Hour</span>
        <select
          className="input"
          value={value.hour}
          onChange={(e) => patch('hour', e.target.value)}
        >
          {HOURS.map((hour) => (
            <option key={hour} value={hour}>
              {pad(hour)}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span>Minute</span>
        <select
          className="input"
          value={value.minute}
          onChange={(e) => patch('minute', e.target.value)}
        >
          {MINUTES.map((minute) => (
            <option key={minute} value={minute}>
              {minute}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span>AM / PM</span>
        <select
          className="input"
          value={value.period}
          onChange={(e) => patch('period', e.target.value)}
        >
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      </label>

      <small className="sl-time-preview">
        {selectedDate
          ? prettyDateTime(selectedDate)
          : 'Choose a valid date and time'}
      </small>
    </div>
  );
}
