import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  competitionBreakdown, rankCompetition, monthlyCompetition, competitionGaps,
} from '../api/_competition.js';

test('breakdown: 10 points per day, no bonuses below milestones', () => {
  const b = competitionBreakdown(5, 5);
  assert.equal(b.attendancePoints, 50);
  assert.equal(b.streakBonus, 0);
  assert.equal(b.consistencyBonus, 0);
  assert.equal(b.points, 50);
});

test('breakdown: streak + consistency bonuses are cumulative', () => {
  const b = competitionBreakdown(25, 30);
  assert.equal(b.attendancePoints, 250);
  assert.equal(b.streakBonus, 20 + 40 + 80);
  assert.equal(b.consistencyBonus, 30 + 50);
  assert.equal(b.points, 250 + 140 + 80);
  assert.equal(competitionBreakdown(20, 15).points, 200 + 60 + 30);
  assert.equal(competitionBreakdown(19, 6).points, 190);
});

test('breakdown: negative / junk input is clamped to zero', () => {
  assert.equal(competitionBreakdown(-3, 'x').points, 0);
  assert.equal(competitionBreakdown(undefined, null).points, 0);
});

test('ranking: points, then days, then streak; exact ties share rank', () => {
  const rows = rankCompetition([
    { name: 'A', days: 10, longestStreak: 10 },
    { name: 'B', days: 10, longestStreak: 10 },
    { name: 'C', days: 9, longestStreak: 9 },
    { name: 'D', days: 1, longestStreak: 1 },
  ]);
  assert.deepEqual(rows.map(r => [r.name, r.rank]), [['A', 1], ['B', 1], ['C', 3], ['D', 4]]);
  assert.equal(rows[0].certificateType, 'place');
  assert.equal(rows[2].certificateType, 'place'); // rank 3
  assert.equal(rows[3].certificateType, 'appreciation'); // rank 4
});

test('certificates: ranks 4-10 appreciation, 11+ none, ties at 10 included', () => {
  const input = Array.from({ length: 12 }, (_, i) => ({
    name: 'M' + i, days: 20 - i, longestStreak: 1,
  }));
  input[11] = { name: 'M11', days: 11, longestStreak: 1 }; // tie with rank 10 row (days 11)
  const rows = rankCompetition(input);
  assert.equal(rows.find(r => r.rank === 10).certificateType, 'appreciation');
  assert.equal(rows.filter(r => r.eligible).length, 11); // tie at 10 both eligible
  const none = rankCompetition(Array.from({ length: 12 }, (_, i) => ({
    name: 'N' + i, days: 20 - i, longestStreak: 1,
  })));
  assert.equal(none[11].rank, 12);
  assert.equal(none[11].certificateType, 'none');
  assert.equal(none[11].eligible, false);
});

test('monthlyCompetition: unique IST days per member, other months ignored', () => {
  const members = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const visits = [
    { memberId: 'a', inAt: '2027-01-02T01:00:00Z' },
    { memberId: 'a', inAt: '2027-01-02T12:00:00Z' }, // same IST day as above
    { memberId: 'a', inAt: '2027-01-03T01:00:00Z' },
    { memberId: 'b', inAt: '2027-01-02T01:00:00Z' },
    { memberId: 'b', inAt: '2026-12-31T01:00:00Z' }, // other month
    { memberId: 'b', inAt: 'not-a-date' },
  ];
  const dayOf = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(iso));
  const bestStreakOf = (set) => set.size; // stub: streak logic lives in state.js
  const rows = monthlyCompetition(members, visits, '2027-01', dayOf, bestStreakOf);
  assert.equal(rows.length, 2); // C has no visits
  assert.equal(rows[0].memberId, 'a');
  assert.equal(rows[0].days, 2);
  assert.equal(rows[0].entries, 3);
  assert.equal(rows[1].days, 1);
});

test('competitionGaps: distance to rank 3 and rank 10 points', () => {
  const rows = rankCompetition(Array.from({ length: 12 }, (_, i) => ({
    name: 'G' + i, days: 20 - i, longestStreak: 1,
  })));
  const last = rows[11];
  const gaps = competitionGaps(rows, last);
  assert.equal(gaps.top3Points, rows[2].points);
  assert.equal(gaps.top10Points, rows[9].points);
  assert.equal(gaps.gapToTop10, rows[9].points - last.points);
  assert.equal(competitionGaps(rows, rows[0]).gapToTop3, 0);
  assert.deepEqual(competitionGaps([], null),
    { top3Points: null, top10Points: null, gapToTop3: 0, gapToTop10: 0 });
});
