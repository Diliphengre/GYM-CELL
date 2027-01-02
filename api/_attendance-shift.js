// Attendance shift windows (Dilip, 2026-12-31):
// Morning members can mark IN from 5:00 AM to 10:00 AM IST and
// Evening members from 4:00 PM to 10:00 PM IST. The closing minute is
// inclusive, so 10:00 AM / 10:00 PM is allowed and the next minute is not.
// EXIT is handled separately and is never blocked by this helper.
// Admin Panel exemption (Dilip, 2027-01-02): a valid Admin Panel
// session has no fixed shift — admin attendance IN is allowed at any
// time. Members keep their Morning/Evening window exactly as before.
// The 50 m location rule is separate and still applies to admin IN.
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

export function attendanceShiftStatus(shift, at = new Date(), options = {}) {
  if (options && options.isAdmin) {
    return { known: true, allowed: true, exempt: true, shift: '',
      message: 'Admin attendance can be marked at any time.' };
  }
  const key = normalizeShift(shift);
  if (!key) {
    // Fail closed (audit fix): join/admin-add/profile all require
    // Morning/Evening, so an unknown shift means a corrupt/legacy record.
    // IN is blocked with a clear next step; EXIT never reaches this
    // helper, so nobody is trapped inside. Admin fixes the shift via
    // profile update / member edit, then IN works again.
    return { known: false, allowed: false, shift: '',
      message: 'Your shift is not set correctly, so attendance IN cannot be marked. Please contact IC Gym Cell to fix your shift (Morning/Evening).' };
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
