export type Workplace = {
  company_id: number;
  company_name: string;
  branch_id: number;
  branch_name: string;
  role: "owner" | "employee";
};

export type Me = {
  email: string;
  display_name: string;
  /** Still using the temporary password their manager handed over. */
  must_change_password: boolean;
  workplaces: Workplace[];
};

export type LoginInput = { email: string; password: string };

export type RegisterInput = LoginInput & {
  company_name: string;
  branch_name: string;
  company_type: string;
  size_range: string;
  address: string | null;
  representative_name: string;
  phone: string | null;
};

/** `code` comes from the API, or is "network" / "server" when there is no API answer. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(code);
  }
}

// Kept in memory only, so a script injected later cannot read it from storage
let accessToken: string | null = null;

async function send(path: string, method: string, body?: object): Promise<Response> {
  const headers = new Headers();
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (body) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, { method, headers, body: body && JSON.stringify(body) });
  } catch {
    throw new ApiError("network");
  }
  if (response.ok) return response;

  let error: { code?: string; fields?: Record<string, string> } = {};
  try {
    error = await response.json();
  } catch {
    // Not from the API, for example a gateway error page
  }
  throw new ApiError(error.code ?? "server", error.fields);
}

async function startSession(path: string, body?: LoginInput | RegisterInput): Promise<void> {
  const response = await send(path, "POST", body);
  const data: { access_token: string } = await response.json();
  accessToken = data.access_token;
}

/** The refresh cookie works once, so only one tab may use it at a time. */
async function refreshInTurn(): Promise<void> {
  const run = () => startSession("/auth/refresh");
  if (!navigator.locks) return run();
  await navigator.locks.request("kip-refresh", run);
}

let refreshing: Promise<void> | null = null;

function refreshSession(): Promise<void> {
  const current = refreshing ?? refreshInTurn();
  refreshing = current;
  return current.finally(() => {
    refreshing = null;
  });
}

/** For every API behind the login: gets a new access token when the old one has run out. */
async function sendAuthorized(path: string, method: string, body?: object): Promise<Response> {
  if (!accessToken) await refreshSession();
  try {
    return await send(path, method, body);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "not_authenticated") throw error;
    await refreshSession();
    return send(path, method, body);
  }
}

async function authorized<T>(path: string, method = "GET", body?: object): Promise<T> {
  return (await sendAuthorized(path, method, body)).json();
}

export const getMe = () => authorized<Me>("/me");

export const login = (input: LoginInput) => startSession("/auth/login", input);
export const register = (input: RegisterInput) => startSession("/auth/register", input);

export async function setFirstPassword(password: string): Promise<void> {
  await sendAuthorized("/auth/first-password", "PUT", { password });
}

export async function logout(): Promise<void> {
  await send("/auth/logout", "POST");
  accessToken = null;
}

/** One employee's working day. Times are ISO strings; the company's timezone comes with the response. */
export type WorkDay = {
  planned_start_at: string | null;
  planned_end_at: string | null;
  required_minutes: number;
  check_in_at: string | null;
  check_out_at: string | null;
  is_working: boolean;
  worked_minutes: number;
  late_minutes: number;
  early_minutes: number;
};

/** `now` is the server's clock: the phone's own clock can be wrong. */
export type DayFrame = { now: string; timezone: string; work_date: string; day_start_at: string };

export type BoardRow = {
  employment_id: number;
  full_name: string;
  job_title: string | null;
  phone: string | null;
  day: WorkDay;
};
export type Board = DayFrame & { rows: BoardRow[] };

export type Totals = { worked_minutes: number; required_minutes: number };
export type MyToday = DayFrame & { day: WorkDay; week: Totals; month: Totals };

export function getBoard(companyId: number, branchId: number, date: string | null): Promise<Board> {
  const query = new URLSearchParams({ branch_id: String(branchId) });
  if (date) query.set("date", date);
  return authorized(`/companies/${companyId}/attendance/board?${query}`);
}

export const getMyToday = (companyId: number) => authorized<MyToday>(`/companies/${companyId}/me/today`);
export const checkIn = (companyId: number) => authorized<MyToday>(`/companies/${companyId}/me/check-in`, "POST");
export const checkOut = (companyId: number) => authorized<MyToday>(`/companies/${companyId}/me/check-out`, "POST");

export type EmploymentType = "full_time" | "part_time";

export type JobTitle = { id: number; name: string };

/** weekday: 1 = Monday .. 7 = Sunday. Times are "HH:MM:SS" in the company's timezone. */
export type WorkHours = { weekday: number; start_time: string; end_time: string };
export type WorkSchedule = { id: number; name: string; days: WorkHours[] };
export type WorkScheduleInput = {
  name: string;
  days: (WorkHours & { break_start: string | null; break_end: string | null })[];
};

/** Ends the next day when `end_time` is not later than `start_time`. */
export type Shift = { id: number; name: string; start_time: string; end_time: string; break_minutes: number };

/** Everything the employee forms let you pick from. */
export type CompanyOptions = { jobTitles: JobTitle[]; schedules: WorkSchedule[]; shifts: Shift[] };

export type AssignmentInput = {
  employment_type: EmploymentType;
  schedule_id: number | null;
  shifts: { weekday: number; shift_id: number }[];
};

export type EmployeeInput = {
  full_name: string;
  phone: string | null;
  date_of_birth: string | null;
  gender: string | null;
  id_number: string | null;
  address: string | null;
  branch_id: number;
  job_title_id: number | null;
  started_on: string;
  probation_ends_on: string | null;
  contract_ends_on: string | null;
  salary: string | null;
};
export type NewEmployeeInput = EmployeeInput & { email: string; assignment: AssignmentInput };
/** No password when the email already had an account. */
export type NewEmployee = { id: number; email: string; temporary_password: string | null };

export type EmployeeRow = {
  id: number;
  full_name: string;
  job_title: string | null;
  phone: string | null;
  employment_type: EmploymentType;
  started_on: string;
  is_on_probation: boolean;
  plan_names: string[];
};

export type Assignment = {
  effective_from: string;
  effective_to: string | null;
  schedule_id: number | null;
  days: (WorkHours & { shift_id: number | null; name: string })[];
};

export type Employee = EmployeeInput & {
  id: number;
  email: string;
  job_title: string | null;
  employment_type: EmploymentType;
  is_on_probation: boolean;
  /** The one in use today, then the ones already planned. */
  assignments: Assignment[];
  today: string;
  can_reset_password: boolean;
};

export async function getCompanyOptions(companyId: number): Promise<CompanyOptions> {
  const base = `/companies/${companyId}`;
  const [jobTitles, schedules, shifts] = await Promise.all([
    authorized<JobTitle[]>(`${base}/job-titles`),
    authorized<WorkSchedule[]>(`${base}/work-schedules`),
    authorized<Shift[]>(`${base}/shifts`),
  ]);
  return { jobTitles, schedules, shifts };
}

export const addJobTitle = (companyId: number, name: string) =>
  authorized<JobTitle>(`/companies/${companyId}/job-titles`, "POST", { name });
export const addWorkSchedule = (companyId: number, input: WorkScheduleInput) =>
  authorized<WorkSchedule>(`/companies/${companyId}/work-schedules`, "POST", input);
export const addShift = (companyId: number, input: Omit<Shift, "id">) =>
  authorized<Shift>(`/companies/${companyId}/shifts`, "POST", input);

export const getEmployees = (companyId: number, branchId: number) =>
  authorized<{ items: EmployeeRow[] }>(`/companies/${companyId}/employees?branch_id=${branchId}`);
export const addEmployee = (companyId: number, input: NewEmployeeInput) =>
  authorized<NewEmployee>(`/companies/${companyId}/employees`, "POST", input);
export const getEmployee = (companyId: number, id: string) =>
  authorized<Employee>(`/companies/${companyId}/employees/${id}`);
export const changeEmployee = (companyId: number, id: number, input: EmployeeInput) =>
  authorized<Employee>(`/companies/${companyId}/employees/${id}`, "PUT", input);
export const changeAssignment = (companyId: number, id: number, input: AssignmentInput & { effective_from: string }) =>
  authorized<Employee>(`/companies/${companyId}/employees/${id}/assignment`, "PUT", input);
export const resetTemporaryPassword = (companyId: number, id: number) =>
  authorized<{ temporary_password: string }>(`/companies/${companyId}/employees/${id}/temporary-password`, "POST");
