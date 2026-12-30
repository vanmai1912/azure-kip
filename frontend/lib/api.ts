export type Workplace = {
  company_id: number;
  company_name: string;
  branch_id: number;
  branch_name: string;
  role: "owner" | "employee";
};

export type Me = { email: string; display_name: string; workplaces: Workplace[] };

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

async function send(path: string, method: string, body?: LoginInput | RegisterInput): Promise<Response> {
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
async function authorized<T>(path: string, method = "GET"): Promise<T> {
  if (!accessToken) await refreshSession();
  try {
    return await (await send(path, method)).json();
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "not_authenticated") throw error;
    await refreshSession();
    return (await send(path, method)).json();
  }
}

export const getMe = () => authorized<Me>("/me");

export const login = (input: LoginInput) => startSession("/auth/login", input);
export const register = (input: RegisterInput) => startSession("/auth/register", input);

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

export type BoardRow = { employment_id: number; full_name: string; job_title: string | null; day: WorkDay };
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
