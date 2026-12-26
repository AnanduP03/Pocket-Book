import "server-only";
import {
  DEFAULT_NOTIFICATION_PREFS,
  type NotificationPrefs,
} from "@/features/notifications/lib/build";
import {
  Settings,
  type SettingsDoc,
  type ThemeMode,
} from "@/db/models/Settings";
import { connectDb } from "@/db/client";
import { cache } from "react";
import type { ClientSession } from "mongoose";
import { DEFAULT_TIME_ZONE, isValidTimeZone } from "@/lib/format/date";

/**
 * Stable id for a goal migrated from the legacy single `savingsGoal` field.
 * Must not change between reads: sweeps / per-goal balances key off it.
 */
export const LEGACY_GOAL_ID = "legacy-general";

export type PlainSavingsGoal = {
  amountPaise: number;
  targetDate: Date;
};

/** A named savings goal — extends the legacy single-goal shape with id /
 *  name / share. */
export type PlainNamedSavingsGoal = PlainSavingsGoal & {
  id: string;
  name: string;
  sharePct: number;
};

export type PlainQuickPreset = {
  id: string;
  label: string;
  amountPaise: number;
  categoryId: string;
};

export type PlainSettings = {
  defaultCurrency: string;
  theme: ThemeMode;
  weekStart: 0 | 1;
  locale: string;
  /** IANA time zone (defaults to Asia/Kolkata for legacy documents). */
  timeZone: string;
  /** Auto-debit bills settle themselves on their due date. */
  autoSettleAutoDebits: boolean;
  notifications: NotificationPrefs;
  onboardingDismissed: boolean;
  countExpectedIncome: boolean;
  incomeMigrated: boolean;
  /** Derived: the first named goal (or legacy single goal) for callers that
   *  haven't been updated yet. New code should use `savingsGoals`. */
  savingsGoal: PlainSavingsGoal | null;
  savingsGoals: PlainNamedSavingsGoal[];
  quickPresets: PlainQuickPreset[];
  updatedAt: Date;
};

function migrateGoals(d: SettingsDoc): PlainNamedSavingsGoal[] {
  // Prefer the new array. Fall back to wrapping the legacy single goal as
  // a single-entry array named "General" with full share. Idempotent: once
  // the array is populated, the legacy field is ignored.
  if (Array.isArray(d.savingsGoals) && d.savingsGoals.length > 0) {
    return d.savingsGoals.map((g) => ({
      id: g.id,
      name: g.name,
      amountPaise: g.amountPaise,
      targetDate: g.targetDate,
      sharePct: g.sharePct,
    }));
  }
  if (d.savingsGoal) {
    return [
      {
        id: LEGACY_GOAL_ID,
        name: "General",
        amountPaise: d.savingsGoal.amountPaise,
        targetDate: d.savingsGoal.targetDate,
        sharePct: 100,
      },
    ];
  }
  return [];
}

function toPlain(d: SettingsDoc): PlainSettings {
  const goals = migrateGoals(d);
  const firstGoal = goals[0]
    ? {
        amountPaise: goals[0].amountPaise,
        targetDate: goals[0].targetDate,
      }
    : null;
  return {
    defaultCurrency: d.defaultCurrency,
    theme: d.theme,
    weekStart: d.weekStart,
    locale: d.locale,
    timeZone: isValidTimeZone(d.timeZone) ? d.timeZone : DEFAULT_TIME_ZONE,
    // Absent on documents created before the setting existed: default on.
    autoSettleAutoDebits: d.autoSettleAutoDebits !== false,
    onboardingDismissed: d.onboardingDismissed === true,
    countExpectedIncome: d.countExpectedIncome !== false,
    incomeMigrated: d.incomeMigrated === true,
    notifications: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...(d.notifications ?? {}),
    },
    savingsGoal: firstGoal,
    savingsGoals: goals,
    quickPresets: Array.isArray(d.quickPresets)
      ? d.quickPresets.map((p) => ({
          id: p.id,
          label: p.label,
          amountPaise: p.amountPaise,
          categoryId: p.categoryId.toString(),
        }))
      : [],
    updatedAt: d.updatedAt,
  };
}

export const getSettings = cache(
  async (userId: string): Promise<PlainSettings> => {
    await connectDb();
    const doc = await Settings.findOneAndUpdate(
      { userId },
      { $setOnInsert: { userId } },
      {
        upsert: true,
        returnDocument: "after",
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    )
      .lean<SettingsDoc>()
      .exec();
    return toPlain(doc);
  },
);

/** Ids of the goals that exist right now, read inside a transaction. */
export async function liveGoalIds(
  userId: string,
  session: ClientSession,
): Promise<string[]> {
  const doc = await Settings.findOne({ userId })
    .session(session)
    .lean<SettingsDoc | null>()
    .exec();
  return doc ? migrateGoals(doc).map((g) => g.id) : [];
}

export type SettingsPatch = Partial<Omit<PlainSettings, "updatedAt">>;

function omitLegacyGoal<T extends { savingsGoal?: unknown }>(
  patch: T,
): Omit<T, "savingsGoal"> {
  const copy = { ...patch };
  delete copy.savingsGoal;
  return copy;
}

export async function updateSettings(
  userId: string,
  patch: SettingsPatch,
): Promise<PlainSettings> {
  await connectDb();

  // Strip the derived savingsGoal from the patch — only savingsGoals is
  // persisted. If the caller explicitly set savingsGoals, we also
  // unset the legacy field so the document is clean.
  const { savingsGoals, ...rest } = omitLegacyGoal(patch);
  const update: Record<string, unknown> = { ...rest };
  if (savingsGoals !== undefined) {
    update.savingsGoals = savingsGoals;
    update.savingsGoal = null;
  }

  const doc = await Settings.findOneAndUpdate({ userId }, update, {
    returnDocument: "after",
    upsert: true,
    runValidators: true,
    setDefaultsOnInsert: true,
  })
    .lean<SettingsDoc>()
    .exec();
  return toPlain(doc);
}
