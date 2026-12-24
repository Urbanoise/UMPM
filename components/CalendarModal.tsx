"use client";

import { useEffect, useState } from "react";
import type { CalendarStatus } from "@/lib/calendarSync";
import { useLang } from "@/lib/i18n";

async function send(method: string, body?: unknown) {
  const res = await fetch("/api/calendar", {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}

/** Connecting the managers' portal to their own Google calendars. */
export default function CalendarModal({ onClose }: { onClose: () => void }) {
  const { t, locale } = useLang();
  const [status, setStatus] = useState<CalendarStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    send("GET")
      .then((data) => !cancelled && setStatus(data))
      .catch(() => !cancelled && setMessage(t("calendarFailed")));
    return () => {
      cancelled = true;
    };
  }, [t]);

  async function act(job: () => Promise<CalendarStatus & { clean?: boolean }>) {
    setBusy(true);
    setMessage(null);
    try {
      const next = await job();
      setStatus(next);
      if (next.clean === false) setMessage(t("calendarLeftovers"));
    } catch {
      setMessage(t("calendarFailed"));
    } finally {
      setBusy(false);
    }
  }

  const names = status?.names?.join(", ") ?? "";

  function setManagers(on: boolean) {
    if (!confirm(t(on ? "calendarConfirmAll" : "calendarConfirmMe", { names }))) return;
    act(() => send("POST", { action: "managers", on }));
  }

  const when = status?.synced_at
    ? new Date(status.synced_at).toLocaleString(locale === "ka-GE" ? "en-GB" : locale, {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={t("calendarGoogleTitle")}
        onClick={(e) => e.stopPropagation()}
        className="card max-h-[85vh] w-full max-w-xl overflow-y-auto p-6 shadow-xl"
      >
        <h2 className="text-lg font-semibold">{t("calendarGoogleTitle")}</h2>
        <p className="mt-1 text-sm text-ink-2">{t("calendarHint")}</p>

        {!status && !message && (
          <p className="mt-4 text-sm text-ink-3">{t("loading")}</p>
        )}
        {status && !status.connected && (
          <>
            <p className="mt-4 text-sm">{t("calendarConnectHint")}</p>
            <a className="btn btn-primary mt-3 inline-block" href="/api/auth/calendar">
              {t("calendarConnect")}
            </a>
          </>
        )}
        {status?.connected && (
          <div className="mt-4 space-y-3 text-sm">
            <p className="break-words">
              {t("calendarAccount", { email: status.email ?? "" })}
              <br />
              {t("calendarCount", { n: String(status.events ?? 0), when })}
            </p>
            {status.error && (
              <p className="break-words text-[var(--status-critical)]">
                {status.error === "access"
                  ? t("calendarAccess")
                  : t("calendarError", { error: status.error })}{" "}
                {status.error === "access" && (
                  <a className="underline" href="/api/auth/calendar">
                    {t("calendarConnect")}
                  </a>
                )}
              </p>
            )}
            <p className="font-medium">
              {t(status.managers ? "calendarAll" : "calendarMe", { names })}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={`btn ${status.managers ? "" : "btn-primary"}`}
                disabled={busy}
                onClick={() => setManagers(!status.managers)}
              >
                {t(status.managers ? "calendarOnlyMe" : "calendarTurnOnAll")}
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => act(() => send("POST", { action: "sync" }))}
              >
                {t("calendarSync")}
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() =>
                  confirm(t("calendarConfirmOff")) && act(() => send("DELETE"))
                }
              >
                {t("calendarOff")}
              </button>
            </div>
          </div>
        )}
        <p role="status" className="mt-3 text-sm text-[var(--status-critical)]">
          {message}
        </p>
        <div className="mt-4 flex justify-end">
          <button type="button" className="btn" onClick={onClose}>
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
}
