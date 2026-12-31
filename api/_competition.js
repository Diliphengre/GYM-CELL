// Monthly Championship Points (Dilip, 2026-12-31).
// Attendance day: 10 points once per IST day. Streak and consistency
// bonuses are cumulative milestones.
export function competitionBreakdown(daysInput, longestStreakInput) {
  const days = Math.max(0, Number(daysInput) || 0);
  const longestStreak = Math.max(0, Number(longestStreakInput) || 0);
  const streakMilestones = [
    { days: 7, points: 20, earned: longestStreak >= 7 },
    { days: 15, points: 40, earned: longestStreak >= 15 },
    { days: 30, points: 80, earned: longestStreak >= 30 },
  ];
  const consistencyMilestones = [
    { days: 20, points: 30, earned: days >= 20 },
    { days: 25, points: 50, earned: days >= 25 },
  ];
  const attendancePoints = days * 10;
  const streakBonus = streakMilestones.reduce((sum, m) => sum + (m.earned ? m.points : 0), 0);
  const consistencyBonus = consistencyMilestones.reduce((sum, m) => sum + (m.earned ? m.points : 0), 0);
  return {
    days,
    longestStreak,
    attendancePoints,
    streakBonus,
    consistencyBonus,
    points: attendancePoints + streakBonus + consistencyBonus,
    streakMilestones,
    consistencyMilestones,
  };
}

export function rankCompetition(rowsInput) {
  const rows = (rowsInput || []).map(row => {
    const breakdown = row.breakdown || competitionBreakdown(row.days, row.longestStreak ?? row.streak);
    return {
      ...row,
      days: breakdown.days,
      longestStreak: breakdown.longestStreak,
      streak: breakdown.longestStreak,
      points: breakdown.points,
      breakdown,
    };
  }).sort((a, b) =>
    b.points - a.points ||
    b.days - a.days ||
    b.longestStreak - a.longestStreak ||
    String(a.name || '').localeCompare(String(b.name || '')));

  let previous = null;
  rows.forEach((row, index) => {
    const tied = previous &&
      row.points === previous.points &&
      row.days === previous.days &&
      row.longestStreak === previous.longestStreak;
    row.rank = tied ? previous.rank : index + 1;
    row.certificateType = row.rank <= 3 ? 'place' : row.rank <= 10 ? 'appreciation' : 'none';
    row.eligible = row.rank <= 10;
    previous = row;
  });
  return rows;
}

export function monthlyCompetition(members, visits, ym, dayOf, bestStreakOf) {
  const per = {};
  for (const visit of visits || []) {
    if (!visit || !visit.inAt || Number.isNaN(Date.parse(visit.inAt))) continue;
    const day = dayOf(visit.inAt);
    if (!day.startsWith(ym)) continue;
    const entry = per[visit.memberId] || (per[visit.memberId] = { days: new Set(), entries: 0 });
    entry.days.add(day);
    entry.entries++;
  }
  const rows = (members || []).map(member => {
    const entry = per[member.id];
    const daySet = entry ? entry.days : new Set();
    const longestStreak = bestStreakOf(daySet);
    return {
      memberId: member.id,
      name: member.name,
      batch: member.batch || '',
      shift: member.shift || '',
      designation: member.designation || '',
      days: daySet.size,
      entries: entry ? entry.entries : 0,
      longestStreak,
      breakdown: competitionBreakdown(daySet.size, longestStreak),
    };
  }).filter(row => row.days > 0);
  return rankCompetition(rows);
}

export function competitionGaps(ranked, row) {
  const pointsAtRank = target => {
    const found = (ranked || []).find(item => item.rank === target) ||
      [...(ranked || [])].reverse().find(item => item.rank < target);
    return found ? found.points : null;
  };
  const top3Points = pointsAtRank(3);
  const top10Points = pointsAtRank(10);
  const ownPoints = row ? row.points : 0;
  return {
    top3Points,
    top10Points,
    gapToTop3: top3Points === null ? 0 : Math.max(0, top3Points - ownPoints),
    gapToTop10: top10Points === null ? 0 : Math.max(0, top10Points - ownPoints),
  };
}
