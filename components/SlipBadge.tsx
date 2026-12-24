"use client";

import { fmtDate } from "@/lib/dates";
import { useLang } from "@/lib/i18n";
import { slipDays } from "@/lib/slip";

/** How far a date is from its plan; nothing while it is on plan. */
export default function SlipBadge({
  planned,
  current,
}: {
  planned: string | null | undefined;
  current: string | null;
}) {
  const { t, locale } = useLang();
  const days = slipDays(planned, current);
  if (days === 0) return null;
  return (
    <span
      className="shrink-0 whitespace-nowrap rounded border px-1 text-[13px] font-medium text-ink-2"
      title={t("plannedWas", { date: fmtDate(planned, locale) })}
    >
      {t("slipDays", { n: `${days > 0 ? "+" : "−"}${Math.abs(days)}` })}
    </span>
  );
}
