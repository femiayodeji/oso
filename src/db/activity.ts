import { nowIso, todayLocal } from '../lib/dates';
import { computeBestStreak, computeStreak } from '../streak/computeStreak';
import type { StreakInfo } from '../types';
import { getDb, withTransaction } from './index';
import { getSettings, updateSettings } from './settings';

export async function listActiveDates(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ date: string }>(
    'SELECT date FROM daily_activity WHERE sessions_completed > 0 ORDER BY date',
    [],
  );
  return rows.map((r) => r.date);
}

// The streak is always derived from daily_activity; only the all-time best is stored.
export async function getStreak(today: string = todayLocal()): Promise<StreakInfo> {
  const dates = await listActiveDates();
  const best = computeBestStreak(dates);
  const settings = await getSettings();
  if (best > settings.bestStreak) await updateSettings({ bestStreak: best });
  return computeStreak(dates, today);
}

// A finished retake counts as the day's activity for the streak and moves its topic to the top,
// like a completed session. Completed sessions themselves stay immutable.
export async function recordRetake(topicId: number, today: string): Promise<void> {
  await withTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO daily_activity (date, sessions_completed) VALUES (?, 1)
       ON CONFLICT(date) DO UPDATE SET sessions_completed = sessions_completed + 1`,
      [today],
    );
    await db.runAsync('UPDATE topics SET retaken_at = ? WHERE id = ?', [nowIso(), topicId]);
  });
}
