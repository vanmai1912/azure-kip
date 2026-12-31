"use client";

import { useCallback, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { useWorkplace, WorkplaceNotFound } from "@/components/current-workplace";
import { Button, ErrorNotice, PageSkeleton, PageTitle } from "@/components/ui";
import { rangeOf, TimeAxis, TimeBar } from "@/components/work-timeline";
import { useLiveData, useServerMinute } from "@/hooks/use-live-data";
import { checkIn, checkOut, getMyToday, type MyToday as Today, type WorkDay, type Workplace } from "@/lib/api";
import { formatDate, formatMinutes, formatTime } from "@/lib/attendance";
import { errorMessage } from "@/lib/messages";

const HOUR = 3_600_000;
// Checking in earlier than this is probably a slip, so ask first
const EARLY_CHECK_IN = 2 * HOUR;

export function MyToday() {
  const workplace = useWorkplace("employee");
  if (!workplace) return <WorkplaceNotFound />;
  return <MyDay key={workplace.company_id} workplace={workplace} />;
}

function greeting(day: WorkDay, now: number, name: string, timeZone: string): string {
  if (day.check_out_at) return "Bạn đã tan ca";
  if (day.check_in_at) {
    return day.late_minutes ? `Bạn đang trong ca, vào muộn ${formatMinutes(day.late_minutes)}` : "Bạn đang trong ca";
  }
  if (!day.planned_start_at || !day.planned_end_at) return `Chào ${name}, hôm nay bạn không có ca`;
  if (now >= Date.parse(day.planned_end_at)) {
    return `Chào ${name}, ca của bạn đã kết thúc lúc ${formatTime(day.planned_end_at, timeZone)}`;
  }
  const verb = now < Date.parse(day.planned_start_at) ? "bắt đầu" : "đã bắt đầu";
  return `Chào ${name}, ca của bạn ${verb} lúc ${formatTime(day.planned_start_at, timeZone)}`;
}

/** A press cannot be undone, so unusual ones need a second press. */
function warning(day: WorkDay, now: number, timeZone: string): string | null {
  if (day.check_in_at) {
    const left = day.planned_end_at ? Math.floor((Date.parse(day.planned_end_at) - now) / 60_000) : 0;
    if (left <= 0) return null;
    return `Ca kết thúc lúc ${formatTime(day.planned_end_at!, timeZone)}. Tan ca bây giờ là về sớm ${formatMinutes(left)}.`;
  }
  if (!day.planned_start_at) {
    return "Bạn không có ca. Giờ vào và giờ ra vẫn được ghi lại, nhưng không cộng vào tổng giờ làm.";
  }
  if (Date.parse(day.planned_start_at) - now > EARLY_CHECK_IN) {
    return `Ca của bạn đến ${formatTime(day.planned_start_at, timeZone)} mới bắt đầu. Vào ca luôn bây giờ?`;
  }
  return null;
}

function MyDay({ workplace }: { workplace: Workplace }) {
  const { company_id: companyId } = workplace;
  const { state } = useAuth();
  const load = useCallback(() => getMyToday(companyId), [companyId]);
  const { data, error, clockOffset, refresh, run } = useLiveData(load);
  const now = useServerMinute(clockOffset);
  const [question, setQuestion] = useState<string | null>(null);
  const [failure, setFailure] = useState("");
  const [isSending, setIsSending] = useState(false);

  if (!data) return error ? <ErrorNotice error={error} onRetry={refresh} /> : <PageSkeleton />;

  const { day, timezone } = data;
  const isIn = Boolean(day.check_in_at);
  const actionLabel = isIn ? "Tan ca" : "Vào ca";
  const givenName = state.status === "signed-in" ? state.me.display_name.split(/\s+/).at(-1)! : "";

  async function send() {
    setQuestion(null);
    setFailure("");
    setIsSending(true);
    const failed = await run(() => (isIn ? checkOut(companyId) : checkIn(companyId)));
    if (failed && failed.code !== "not_authenticated") {
      setFailure(errorMessage(failed));
      // The press may have counted before the connection dropped, or on another device
      await refresh();
    }
    setIsSending(false);
  }

  function press() {
    const doubt = warning(day, now, timezone);
    if (doubt) setQuestion(doubt);
    else send();
  }

  return (
    <>
      <header>
        <PageTitle>{greeting(day, now, givenName, timezone)}</PageTitle>
        <p className="mt-1 text-soft">{formatDate(data.work_date)}</p>
      </header>

      <div className="grid grid-cols-1 gap-[18px] lg:min-h-[min(72dvh,820px)] lg:grid-cols-[1.4fr_1fr]">
        <section className="@container card grid content-center gap-7 px-5 py-8 sm:px-10 sm:py-12">
          <p className="text-center text-[clamp(76px,11vw,132px)] leading-none font-bold tracking-[-0.045em]">
            {formatTime(now, timezone)}
          </p>
          <ShiftBar today={data} now={now} />
          <div className="mx-auto grid w-full max-w-[460px] gap-4 text-center">
            {day.check_out_at ? (
              <p className="text-[17px]">
                Vào {formatTime(day.check_in_at!, timezone)}, ra {formatTime(day.check_out_at, timezone)}
                {day.early_minutes > 0 && <span className="text-red">, về sớm {formatMinutes(day.early_minutes)}</span>}
              </p>
            ) : question ? (
              <div role="alertdialog" aria-label={actionLabel} className="grid gap-4">
                <p className="text-[17px] text-balance">{question}</p>
                <div className="grid grid-cols-2 gap-3">
                  <Button type="button" onClick={() => setQuestion(null)} autoFocus>
                    {isIn ? "Làm tiếp" : "Để sau"}
                  </Button>
                  <Button type="button" primary onClick={send}>
                    {actionLabel}
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={isSending}
                onClick={press}
                className={`cursor-pointer rounded-[20px] py-5 text-[22px] font-bold text-white disabled:cursor-default disabled:opacity-50 ${isIn ? "bg-ink hover:bg-[#3a3a3c]" : "bg-green shadow-[0_12px_26px_-10px_#1f7a35] hover:bg-[#186329]"}`}
              >
                {actionLabel}
              </button>
            )}
            <p role="alert" className="text-red empty:hidden">
              {failure || (error && errorMessage(error))}
            </p>
          </div>
        </section>

        <dl className="grid gap-[18px] sm:grid-cols-3 lg:grid-cols-1">
          <Total label="Hôm nay" worked={day.worked_minutes} required={day.required_minutes} />
          <Total label="Tuần này" worked={data.week.worked_minutes} required={data.week.required_minutes} />
          <Total label="Tháng này" worked={data.month.worked_minutes} required={data.month.required_minutes} />
        </dl>
      </div>
    </>
  );
}

function ShiftBar({ today, now }: { today: Today; now: number }) {
  const { day, timezone } = today;
  if (!day.planned_start_at && !day.check_in_at) return null;
  const range = rangeOf(today.day_start_at, [day]);
  return (
    <div className="grid gap-2.5">
      <TimeAxis range={range} now={now} nowLabel={formatTime(now, timezone)} />
      <TimeBar day={day} range={range} now={now} showNow />
    </div>
  );
}

function Total({ label, worked, required }: { label: string; worked: number; required: number }) {
  return (
    <div className="card grid content-center gap-1 p-6">
      <dt className="font-medium text-soft">{label}</dt>
      <dd className="text-[28px] leading-[1.2] font-bold tracking-[-0.025em]">{formatMinutes(worked)}</dd>
      <dd className="grid gap-2 text-[13px] text-soft">
        {required ? `trên ${formatMinutes(required)}` : "không có ca"}
        {required > 0 && (
          <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-plan">
            <i
              className="block h-full rounded-full bar-working"
              style={{ width: `${Math.min(100, (worked / required) * 100)}%` }}
            />
          </span>
        )}
      </dd>
    </div>
  );
}
