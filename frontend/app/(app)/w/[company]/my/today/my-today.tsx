"use client";

import { useCallback, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { useWorkplace, WorkplaceName, WorkplaceNotFound } from "@/components/current-workplace";
import { Button } from "@/components/ui";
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

  if (!data) {
    return (
      error && (
        <div role="alert" className="flex flex-wrap items-center gap-4">
          <p className="text-red">{errorMessage(error)}</p>
          <Button type="button" onClick={refresh}>
            Thử lại
          </Button>
        </div>
      )
    );
  }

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
      <div className="flex flex-wrap justify-between gap-x-6">
        <WorkplaceName workplace={workplace} />
        <p className="text-soft">{formatDate(data.work_date)}</p>
      </div>

      <section className="grid justify-items-center gap-5 pt-4 text-center lg:pt-8">
        <h1 className="text-[21px] text-balance text-soft">{greeting(day, now, givenName, timezone)}</h1>
        <p className="text-[clamp(88px,13vw,148px)] leading-none font-semibold tracking-[-0.03em]">
          {formatTime(now, timezone)}
        </p>
        {day.check_out_at ? (
          <p className="text-[17px]">
            Vào {formatTime(day.check_in_at!, timezone)}, ra {formatTime(day.check_out_at, timezone)}
            {day.early_minutes > 0 && <span className="text-red">, về sớm {formatMinutes(day.early_minutes)}</span>}
          </p>
        ) : question ? (
          <div role="alertdialog" aria-label={actionLabel} className="grid justify-items-center gap-4">
            <p className="max-w-[34em] text-[17px] text-balance">{question}</p>
            <div className="flex flex-wrap justify-center gap-3">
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
            className={`cursor-pointer rounded-full px-12 py-4 text-[19px] font-medium text-white disabled:cursor-default disabled:opacity-50 ${isIn ? "bg-ink hover:bg-[#3a3a3c]" : "bg-green hover:bg-[#186329]"}`}
          >
            {actionLabel}
          </button>
        )}
        <p role="alert" className="text-red empty:hidden">
          {failure || (error && errorMessage(error))}
        </p>
      </section>

      <Timeline today={data} now={now} />

      <dl className="grid gap-8 pt-4 text-center sm:grid-cols-3">
        <Total label="Hôm nay" worked={day.worked_minutes} required={day.required_minutes} />
        <Total label="Tuần này" worked={data.week.worked_minutes} required={data.week.required_minutes} />
        <Total label="Tháng này" worked={data.month.worked_minutes} required={data.month.required_minutes} />
      </dl>
    </>
  );
}

function Timeline({ today, now }: { today: Today; now: number }) {
  const { day, timezone } = today;
  if (!day.planned_start_at && !day.check_in_at) return null;
  const range = rangeOf(today.day_start_at, [day]);
  return (
    <div className="grid gap-2 py-4 lg:px-[8%]">
      <TimeAxis range={range} now={now} nowLabel={formatTime(now, timezone)} />
      <div className="h-8">
        <TimeBar day={day} range={range} now={now} showNow thick />
      </div>
    </div>
  );
}

function Total({ label, worked, required }: { label: string; worked: number; required: number }) {
  return (
    <div className="grid">
      <dt className="text-[13px] text-soft">{label}</dt>
      <dd className="text-[28px] font-semibold tracking-[-0.02em]">{formatMinutes(worked)}</dd>
      <dd className="text-[13px] text-soft">{required ? `trên ${formatMinutes(required)}` : "không có ca"}</dd>
    </div>
  );
}
