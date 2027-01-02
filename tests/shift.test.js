import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeShift, minutesIST, attendanceShiftStatus } from '../api/_attendance-shift.js';

// IST = UTC+05:30, so 05:00 IST = 23:30 UTC (previous day).
const at = (utc) => new Date(utc);

test('normalizeShift trims, lowercases, rejects unknown', () => {
  assert.equal(normalizeShift(' Morning '), 'morning');
  assert.equal(normalizeShift('EVENING'), 'evening');
  assert.equal(normalizeShift('night'), '');
  assert.equal(normalizeShift(''), '');
  assert.equal(normalizeShift(null), '');
});

test('minutesIST converts UTC to IST minutes', () => {
  assert.equal(minutesIST(at('2027-01-01T23:30:00Z')), 5 * 60); // 05:00 IST
  assert.equal(minutesIST(at('2027-01-01T00:00:00Z')), 5 * 60 + 30); // 05:30 IST
});

test('morning window: 05:00-10:00 IST inclusive', () => {
  assert.equal(attendanceShiftStatus('Morning', at('2027-01-01T23:29:00Z')).allowed, false); // 04:59
  assert.equal(attendanceShiftStatus('Morning', at('2027-01-01T23:30:00Z')).allowed, true); // 05:00
  assert.equal(attendanceShiftStatus('Morning', at('2027-01-02T04:30:00Z')).allowed, true); // 10:00
  assert.equal(attendanceShiftStatus('Morning', at('2027-01-02T04:31:00Z')).allowed, false); // 10:01
});

test('evening window: 16:00-22:00 IST inclusive', () => {
  assert.equal(attendanceShiftStatus('Evening', at('2027-01-02T10:29:00Z')).allowed, false); // 15:59
  assert.equal(attendanceShiftStatus('Evening', at('2027-01-02T10:30:00Z')).allowed, true); // 16:00
  assert.equal(attendanceShiftStatus('Evening', at('2027-01-02T16:30:00Z')).allowed, true); // 22:00
  assert.equal(attendanceShiftStatus('Evening', at('2027-01-02T16:31:00Z')).allowed, false); // 22:01
});

test('shifts do not leak into each other', () => {
  assert.equal(attendanceShiftStatus('Morning', at('2027-01-02T12:30:00Z')).allowed, false); // 18:00 IST
  assert.equal(attendanceShiftStatus('Evening', at('2027-01-02T02:30:00Z')).allowed, false); // 08:00 IST
});

test('unknown/legacy shift fails closed for IN with a clear message', () => {
  const s = attendanceShiftStatus('', at('2027-01-02T12:30:00Z'));
  assert.equal(s.known, false);
  assert.equal(s.allowed, false);
  assert.match(s.message, /shift is not set correctly/);
});

test('admin exemption: any time, any shift, even unknown shift', () => {
  // 02:00 IST (20:30 UTC prev day) — outside both windows
  assert.equal(attendanceShiftStatus('Morning', at('2027-01-01T20:30:00Z'), { isAdmin: true }).allowed, true);
  assert.equal(attendanceShiftStatus('Evening', at('2027-01-01T20:30:00Z'), { isAdmin: true }).allowed, true);
  assert.equal(attendanceShiftStatus('', at('2027-01-01T20:30:00Z'), { isAdmin: true }).allowed, true);
  assert.equal(attendanceShiftStatus('Morning', at('2027-01-01T20:30:00Z'), { isAdmin: true }).exempt, true);
  // Member rule unchanged at the same time
  assert.equal(attendanceShiftStatus('Morning', at('2027-01-01T20:30:00Z')).allowed, false);
  assert.equal(attendanceShiftStatus('Evening', at('2027-01-01T20:30:00Z'), { isAdmin: false }).allowed, false);
});
