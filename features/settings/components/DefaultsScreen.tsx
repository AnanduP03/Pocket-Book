"use client";

import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Coins, Globe, CalendarDays, Clock, Zap } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { SettingsScreen } from "./SettingsScreen";
import { SettingsSection } from "./SettingsSection";
import { SettingsRow } from "./SettingsRow";
import { SettingPickerSheet } from "./SettingPickerSheet";
import { type Option } from "./OptionList";
import { useSettingsAutosave } from "../hooks/useSettingsAutosave";
import { updateSettingsAction } from "../actions";
import { DEFAULT_TIME_ZONE } from "@/lib/format/date";
import type { PlainSettings } from "@/db/repositories/settings";

const CURRENCY_OPTIONS: Option<string>[] = [
  { value: "INR", label: "Indian Rupee", description: "INR · ₹" },
  { value: "USD", label: "US Dollar", description: "USD · $" },
  { value: "EUR", label: "Euro", description: "EUR · €" },
  { value: "GBP", label: "British Pound", description: "GBP · £" },
  { value: "JPY", label: "Japanese Yen", description: "JPY · ¥" },
  { value: "AUD", label: "Australian Dollar", description: "AUD · $" },
  { value: "CAD", label: "Canadian Dollar", description: "CAD · $" },
  { value: "SGD", label: "Singapore Dollar", description: "SGD · $" },
  { value: "AED", label: "UAE Dirham", description: "AED · د.إ" },
  { value: "CHF", label: "Swiss Franc", description: "CHF" },
];

const LOCALE_OPTIONS: Option<string>[] = [
  { value: "en-IN", label: "English (India)" },
  { value: "en-US", label: "English (United States)" },
  { value: "en-GB", label: "English (United Kingdom)" },
  { value: "en-AU", label: "English (Australia)" },
  { value: "de-DE", label: "German (Germany)" },
  { value: "fr-FR", label: "French (France)" },
  { value: "es-ES", label: "Spanish (Spain)" },
  { value: "ja-JP", label: "Japanese (Japan)" },
];

const WEEK_START_OPTIONS: Option<number>[] = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
];

/** Ensure the currently stored value is always selectable, even if it isn't in
 *  the curated list (preserves arbitrary values set before this redesign). */
function withCurrent<T extends string | number>(
  options: Option<T>[],
  value: T,
): Option<T>[] {
  return options.some((o) => o.value === value)
    ? options
    : [...options, { value, label: String(value) }];
}

/** IANA zones from the runtime, India Standard Time pinned first. */
function timeZoneOptions(): Option<string>[] {
  let zones: string[] = [];
  try {
    zones = Intl.supportedValuesOf("timeZone");
  } catch {
    zones = [DEFAULT_TIME_ZONE, "UTC"];
  }
  const label = (tz: string) =>
    (tz.split("/").pop() ?? tz).replace(/_/g, " ");
  const rest = zones
    .filter((z) => z !== DEFAULT_TIME_ZONE)
    .map((z) => ({ value: z, label: label(z), description: z }));
  return [
    {
      value: DEFAULT_TIME_ZONE,
      label: "India Standard Time",
      description: DEFAULT_TIME_ZONE,
    },
    ...rest,
  ];
}

type Picker = "currency" | "locale" | "weekStart" | "timeZone" | null;

export function DefaultsScreen({ initial }: { initial: PlainSettings }) {
  const { settings, save } = useSettingsAutosave(initial);
  const [picker, setPicker] = useState<Picker>(null);
  const close = (open: boolean) => {
    if (!open) setPicker(null);
  };

  const currencyOptions = withCurrent(CURRENCY_OPTIONS, settings.defaultCurrency);
  const localeOptions = withCurrent(LOCALE_OPTIONS, settings.locale);
  const localeLabel =
    localeOptions.find((o) => o.value === settings.locale)?.label ??
    settings.locale;
  const weekLabel = settings.weekStart === 0 ? "Sunday" : "Monday";

  // Time zone isn't part of the autosave hook's field set; persist it with
  // the same settings action, sending the current required fields.
  const [timeZone, setTimeZone] = useState(
    initial.timeZone || DEFAULT_TIME_ZONE,
  );
  const tzMutation = useMutation({ mutationFn: updateSettingsAction });
  const tzOptions = useMemo(
    () => withCurrent(timeZoneOptions(), timeZone),
    [timeZone],
  );
  const tzLabel =
    timeZone === DEFAULT_TIME_ZONE
      ? "India (IST)"
      : (tzOptions.find((o) => o.value === timeZone)?.label ?? timeZone);

  function saveTimeZone(next: string) {
    const prev = timeZone;
    setTimeZone(next);
    tzMutation.mutate(
      {
        defaultCurrency: settings.defaultCurrency,
        weekStart: settings.weekStart,
        locale: settings.locale,
        timeZone: next,
      },
      {
        onSuccess: (res) => {
          if (!res.ok) {
            toast.error(res.error.message);
            setTimeZone(prev);
            return;
          }
          toast.success("Saved");
        },
        onError: (err) => {
          toast.error(err.message);
          setTimeZone(prev);
        },
      },
    );
  }

  const [autoSettle, setAutoSettle] = useState(initial.autoSettleAutoDebits);
  const autoSettleMutation = useMutation({ mutationFn: updateSettingsAction });
  function saveAutoSettle(next: boolean) {
    const prev = autoSettle;
    setAutoSettle(next);
    autoSettleMutation.mutate(
      {
        defaultCurrency: settings.defaultCurrency,
        weekStart: settings.weekStart,
        locale: settings.locale,
        autoSettleAutoDebits: next,
      },
      {
        onSuccess: (res) => {
          if (!res.ok) {
            toast.error(res.error.message);
            setAutoSettle(prev);
            return;
          }
          toast.success("Saved");
        },
        onError: (err) => {
          toast.error(err.message);
          setAutoSettle(prev);
        },
      },
    );
  }

  return (
    <SettingsScreen
      title="Defaults"
      description="Currency, locale, time zone and the day your week starts. Changes save automatically."
    >
      <SettingsSection>
        <SettingsRow
          icon={<Coins className="h-4 w-4" />}
          label="Currency"
          value={settings.defaultCurrency}
          onClick={() => setPicker("currency")}
        />
        <SettingsRow
          icon={<Globe className="h-4 w-4" />}
          label="Locale"
          value={localeLabel}
          onClick={() => setPicker("locale")}
        />
        <SettingsRow
          icon={<CalendarDays className="h-4 w-4" />}
          label="Week starts"
          value={weekLabel}
          onClick={() => setPicker("weekStart")}
        />
        <SettingsRow
          icon={<Clock className="h-4 w-4" />}
          label="Time zone"
          value={tzLabel}
          onClick={() => setPicker("timeZone")}
        />
      </SettingsSection>

      <SettingsSection>
        <SettingsRow
          icon={<Zap className="h-4 w-4" />}
          label="Auto-debits pay themselves"
          description="Bills set to auto-debit count as paid on their due date. Turn off to confirm each one."
          trailing={
            <Switch
              checked={autoSettle}
              onCheckedChange={saveAutoSettle}
              disabled={autoSettleMutation.isPending}
              ariaLabel="Auto-debits pay themselves"
            />
          }
        />
      </SettingsSection>

      <SettingPickerSheet
        open={picker === "currency"}
        onOpenChange={close}
        title="Currency"
        description="Used to format amounts across the app."
        options={currencyOptions}
        value={settings.defaultCurrency}
        onSelect={(v) => save({ defaultCurrency: v })}
      />
      <SettingPickerSheet
        open={picker === "locale"}
        onOpenChange={close}
        title="Locale"
        description="Controls number, date, and currency formatting."
        options={localeOptions}
        value={settings.locale}
        onSelect={(v) => save({ locale: v })}
      />
      <SettingPickerSheet
        open={picker === "weekStart"}
        onOpenChange={close}
        title="Week starts on"
        options={WEEK_START_OPTIONS}
        value={settings.weekStart}
        onSelect={(v) => save({ weekStart: v as 0 | 1 })}
      />
      <SettingPickerSheet
        open={picker === "timeZone"}
        onOpenChange={close}
        title="Time zone"
        description="Decides when “today” starts and ends for your entries."
        options={tzOptions}
        value={timeZone}
        onSelect={saveTimeZone}
      />
    </SettingsScreen>
  );
}
