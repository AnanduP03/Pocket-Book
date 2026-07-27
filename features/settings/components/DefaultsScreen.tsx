"use client";

import { useState } from "react";
import { Coins, Globe, CalendarDays } from "lucide-react";
import { SettingsScreen } from "./SettingsScreen";
import { SettingsSection } from "./SettingsSection";
import { SettingsRow } from "./SettingsRow";
import { SettingPickerSheet } from "./SettingPickerSheet";
import { type Option } from "./OptionList";
import { useSettingsAutosave } from "../hooks/useSettingsAutosave";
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

type Picker = "currency" | "locale" | "weekStart" | null;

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

  return (
    <SettingsScreen
      title="Defaults"
      description="Currency, locale, and the day your week starts. Changes save automatically."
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
    </SettingsScreen>
  );
}
