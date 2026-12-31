// Attendance shift windows (Dilip, 2026-12-31):
// Morning members can mark IN from 5:00 AM to 10:00 AM IST and
// Evening members from 4:00 PM to 10:00 PM IST. The closing minute is
// inclusive, so 10:00 AM / 10:00 PM is allowed and the next minute is not.
// EXIT is handled separately and is never blocked by this helper.
export const SHIFT_WINDOWS = {
  morning: {
    label: 'Morning',
    startMinute: 5 * 60,
    endMinute: 10 * 60,
    message: 'Morning shift attendance is open from 5:00 AM to 10:00 AM.'
  },
  evening: {
    label: 'Evening',
    startMinute: 16 * 60,
    endMinute: 22 * 60,
    message: 'Evening shift attendance is open from 4:00 PM to 10:00 PM.'
  }
};

export function normalizeShift(shift) {
  const key = String(shift || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(SHIFT_WINDOWS, key) ? key : '';
}

export function minutesIST(at = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(at);
  const hour = Number(parts.find(p => p.type === 'hour')?.value || 0) % 24;
  const minute = Number(parts.find(p => p.type === 'minute')?.value || 0);
  return hour * 60 + minute;
}

export function attendanceShiftStatus(shift, at = new Date()) {
  const key = normalizeShift(shift);
  if (!key) {
    // Legacy members should always have Morning/Evening because join and
    // admin-add require it. If an old record is missing/unknown, do not
    // lock that member out forever; existing login + 50 m rules still apply.
    return { known: false, allowed: true, shift: '', message: '' };
  }
  const win = SHIFT_WINDOWS[key];
  const nowMinute = minutesIST(at);
  return {
    known: true,
    allowed: nowMinute >= win.startMinute && nowMinute <= win.endMinute,
    shift: win.label,
    message: win.message,
    startMinute: win.startMinute,
    endMinute: win.endMinute,
    nowMinute
  };
}
