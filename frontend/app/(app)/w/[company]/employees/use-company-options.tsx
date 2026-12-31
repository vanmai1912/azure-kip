"use client";

import { useCallback, useState } from "react";

import { useLoad } from "@/hooks/use-load";
import { getCompanyOptions, type CompanyOptions } from "@/lib/api";

import { JobTitleDialog, ScheduleDialog, ShiftDialog } from "./setup-dialogs";

type DialogName = "job-title" | "schedule" | "shift";
type Chosen = { onJobTitle?: (id: number) => void; onSchedule?: (id: number) => void };

/** Job titles, schedules and shifts to pick from, and the dialogs that add one without leaving the form. */
export function useCompanyOptions(companyId: number, { onJobTitle, onSchedule }: Chosen) {
  const load = useCallback(() => getCompanyOptions(companyId), [companyId]);
  const { data: options, error, reload, setData } = useLoad(load);
  const [dialog, setDialog] = useState<DialogName | null>(null);

  function add(changes: Partial<CompanyOptions>) {
    if (options) setData({ ...options, ...changes });
    setDialog(null);
  }

  const common = { companyId, onClose: () => setDialog(null) };
  // Must be placed outside the page's own form
  const dialogs = options && (
    <>
      {dialog === "job-title" && (
        <JobTitleDialog
          {...common}
          onAdded={(item) => {
            add({ jobTitles: [...options.jobTitles, item] });
            onJobTitle?.(item.id);
          }}
        />
      )}
      {dialog === "schedule" && (
        <ScheduleDialog
          {...common}
          onAdded={(item) => {
            add({ schedules: [...options.schedules, item] });
            onSchedule?.(item.id);
          }}
        />
      )}
      {dialog === "shift" && (
        <ShiftDialog {...common} onAdded={(item) => add({ shifts: [...options.shifts, item] })} />
      )}
    </>
  );

  return { options, error, reload, dialogs, openDialog: setDialog };
}
