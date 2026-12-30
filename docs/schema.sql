-- Kip: PostgreSQL schema (design reference).
-- The real app should create these tables through Alembic migrations.
-- [P1]..[P4] = the phase in which the table is first needed.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------------------------------------------------------------- accounts

-- [P1] One row per person. The same login is used in every company.
CREATE TABLE users (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email                citext NOT NULL UNIQUE,
  password_hash        text NOT NULL,
  display_name         text NOT NULL,
  locale               text NOT NULL DEFAULT 'vi',
  must_change_password boolean NOT NULL DEFAULT false,
  is_platform_admin    boolean NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- [P1] One row per signed-in device. Revoke all rows to log out everywhere.
CREATE TABLE refresh_tokens (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  user_agent text,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON refresh_tokens (user_id);

-- [P1] Recent failed logins. Kept here so every server shares the same limit.
CREATE TABLE login_failures (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       citext NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON login_failures (email);
CREATE INDEX ON login_failures (occurred_at);

-- [P2] OTP for forgot password. Only the hash is stored.
CREATE TABLE password_reset_codes (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  code_hash  text NOT NULL,
  attempts   smallint NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON password_reset_codes (user_id, created_at DESC);

-- ---------------------------------------------------------------- company

-- [P1]
CREATE TABLE companies (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id        bigint NOT NULL REFERENCES users,
  name                 text NOT NULL,
  company_type         text,
  size_range           text,
  address              text,
  representative_name  text NOT NULL,
  representative_email citext NOT NULL,
  representative_phone text,
  timezone             text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  check_in_method      text NOT NULL DEFAULT 'gps'
                       CHECK (check_in_method IN ('gps_and_network', 'gps', 'network')),
  onboarding_step      text NOT NULL DEFAULT 'schedule'
                       CHECK (onboarding_step IN ('schedule', 'holiday', 'task_category', 'job_title',
                                                  'leave', 'check_in_method', 'gps', 'network', 'done')),
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON companies (owner_user_id);

-- [P1]
CREATE TABLE branches (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  name       text NOT NULL,
  area_name  text,
  phone      text,
  address    text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

-- [P1]
CREATE TABLE job_titles (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  name       text NOT NULL,
  UNIQUE (company_id, name)
);

-- ---------------------------------------------------------------- employees

-- [P1] One row per working period of a person in a company.
-- Rehiring creates a new row, so past periods stay untouched ("previous works").
-- Personal data is copied here because each company edits its own HR record.
CREATE TABLE employments (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id        bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  user_id           bigint NOT NULL REFERENCES users,
  branch_id         bigint NOT NULL REFERENCES branches,
  job_title_id      bigint REFERENCES job_titles,
  full_name         text NOT NULL,
  date_of_birth     date,
  gender            text CHECK (gender IN ('male', 'female', 'other')),
  id_number         text,
  phone             text,
  address           text,
  employment_type   text NOT NULL CHECK (employment_type IN ('full_time', 'part_time')),
  started_on        date NOT NULL,
  probation_ends_on date,
  contract_ends_on  date,
  salary            numeric(14, 2) CHECK (salary >= 0),
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resigned', 'fired')),
  ended_on          date,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'active') = (ended_on IS NULL)),
  CHECK (probation_ends_on IS NULL OR probation_ends_on >= started_on),
  CHECK (contract_ends_on IS NULL OR contract_ends_on >= started_on)
);
-- A person can have only one active period per company.
CREATE UNIQUE INDEX employments_one_active ON employments (company_id, user_id) WHERE status = 'active';
CREATE INDEX ON employments (branch_id, status);
CREATE INDEX ON employments (user_id);
CREATE INDEX ON employments (contract_ends_on) WHERE status = 'active';

-- [P2] Admin right = a row here. One admin can manage several branches.
CREATE TABLE branch_managers (
  employment_id bigint NOT NULL REFERENCES employments ON DELETE CASCADE,
  branch_id     bigint NOT NULL REFERENCES branches ON DELETE CASCADE,
  granted_by    bigint NOT NULL REFERENCES users,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (employment_id, branch_id)
);
CREATE INDEX ON branch_managers (branch_id);

-- [P4] Optional review written when someone resigns or is fired.
CREATE TABLE employment_reviews (
  employment_id bigint PRIMARY KEY REFERENCES employments ON DELETE CASCADE,
  reviewer_id   bigint NOT NULL REFERENCES users,
  rating        smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment       text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- schedules

-- [P1] Weekly schedule for full-time employees.
CREATE TABLE work_schedules (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  name       text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  UNIQUE (company_id, name)
);
CREATE UNIQUE INDEX work_schedules_one_default ON work_schedules (company_id) WHERE is_default;

-- [P1] weekday: 1 = Monday .. 7 = Sunday. A missing weekday is a day off.
CREATE TABLE work_schedule_days (
  schedule_id bigint NOT NULL REFERENCES work_schedules ON DELETE CASCADE,
  weekday     smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_time  time NOT NULL,
  end_time    time NOT NULL,
  break_start time,
  break_end   time,
  PRIMARY KEY (schedule_id, weekday),
  CHECK (end_time > start_time),
  CHECK ((break_start IS NULL) = (break_end IS NULL)),
  CHECK (break_start IS NULL OR (break_start >= start_time AND break_end > break_start AND break_end <= end_time))
);

-- [P1] A shift ends the next day when end_time <= start_time.
CREATE TABLE shifts (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id    bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  name          text NOT NULL,
  start_time    time NOT NULL,
  end_time      time NOT NULL,
  break_minutes smallint NOT NULL DEFAULT 0 CHECK (break_minutes >= 0),
  UNIQUE (company_id, name)
);

-- [P1] Which weekly schedule a full-time employee follows, and when.
CREATE TABLE employment_schedules (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employment_id  bigint NOT NULL REFERENCES employments ON DELETE CASCADE,
  schedule_id    bigint NOT NULL REFERENCES work_schedules,
  effective_from date NOT NULL,
  effective_to   date,
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  EXCLUDE USING gist (employment_id WITH =, daterange(effective_from, effective_to, '[]') WITH &&)
);

-- [P1] Which shift a part-time employee works on each weekday.
-- The exclusion constraint enforces "one shift per day".
CREATE TABLE employment_shifts (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employment_id  bigint NOT NULL REFERENCES employments ON DELETE CASCADE,
  shift_id       bigint NOT NULL REFERENCES shifts,
  weekday        smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  effective_from date NOT NULL,
  effective_to   date,
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  EXCLUDE USING gist (employment_id WITH =, weekday WITH =,
                      daterange(effective_from, effective_to, '[]') WITH &&)
);

-- ---------------------------------------------------------------- holidays and leave

-- [P2]
CREATE TABLE holidays (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  name       text NOT NULL,
  start_date date NOT NULL,
  end_date   date NOT NULL,
  CHECK (end_date >= start_date)
);
CREATE INDEX ON holidays (company_id, start_date);

-- [P1] Phase 1 only needs name + is_paid; the rest is used from phase 2.
CREATE TABLE leave_types (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id    bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  name          text NOT NULL,
  is_paid       boolean NOT NULL,
  days_per_year numeric(4, 1) NOT NULL DEFAULT 0 CHECK (days_per_year >= 0),
  carry_over    boolean NOT NULL DEFAULT false,
  applies_to    text NOT NULL DEFAULT 'all'
                CHECK (applies_to IN ('all', 'official', 'probation', 'full_time', 'part_time', 'job_titles')),
  archived_at   timestamptz,
  UNIQUE (company_id, name)
);

-- [P2] Used only when applies_to = 'job_titles'.
CREATE TABLE leave_type_job_titles (
  leave_type_id bigint NOT NULL REFERENCES leave_types ON DELETE CASCADE,
  job_title_id  bigint NOT NULL REFERENCES job_titles ON DELETE CASCADE,
  PRIMARY KEY (leave_type_id, job_title_id)
);

-- [P2] Days used are counted from approved requests, not stored here.
CREATE TABLE leave_balances (
  employment_id bigint NOT NULL REFERENCES employments ON DELETE CASCADE,
  leave_type_id bigint NOT NULL REFERENCES leave_types ON DELETE CASCADE,
  year          smallint NOT NULL,
  granted_days  numeric(4, 1) NOT NULL DEFAULT 0,
  carried_days  numeric(4, 1) NOT NULL DEFAULT 0,
  PRIMARY KEY (employment_id, leave_type_id, year)
);

-- ---------------------------------------------------------------- check-in places

-- [P2] kind = 'gps'     -> latitude, longitude, radius_m
--      kind = 'network' -> ip_range (public IP of the office, replaces Wifi)
CREATE TABLE check_in_places (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('gps', 'network')),
  name       text NOT NULL,
  address    text,
  latitude   numeric(9, 6) CHECK (latitude BETWEEN -90 AND 90),
  longitude  numeric(9, 6) CHECK (longitude BETWEEN -180 AND 180),
  radius_m   integer CHECK (radius_m > 0),
  ip_range   cidr,
  CHECK (
    (kind = 'gps' AND latitude IS NOT NULL AND longitude IS NOT NULL AND radius_m IS NOT NULL AND ip_range IS NULL)
    OR
    (kind = 'network' AND ip_range IS NOT NULL AND latitude IS NULL AND longitude IS NULL AND radius_m IS NULL)
  )
);
CREATE INDEX ON check_in_places (company_id);

-- [P2] One main branch plus any number of secondary branches per place.
CREATE TABLE check_in_place_branches (
  place_id   bigint NOT NULL REFERENCES check_in_places ON DELETE CASCADE,
  branch_id  bigint NOT NULL REFERENCES branches ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT false,
  PRIMARY KEY (place_id, branch_id)
);
CREATE UNIQUE INDEX check_in_place_one_primary ON check_in_place_branches (place_id) WHERE is_primary;
CREATE INDEX ON check_in_place_branches (branch_id);

-- ---------------------------------------------------------------- attendance

-- [P1] One row per employee per working day. The planned times are a snapshot,
-- so changing a schedule later never rewrites past days.
CREATE TABLE attendance_days (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employment_id    bigint NOT NULL REFERENCES employments ON DELETE CASCADE,
  branch_id        bigint NOT NULL REFERENCES branches,
  work_date        date NOT NULL,
  planned_start_at timestamptz,
  planned_end_at   timestamptz,
  break_start_at   timestamptz,
  break_end_at     timestamptz,
  required_minutes integer NOT NULL DEFAULT 0 CHECK (required_minutes >= 0),
  check_in_at      timestamptz,
  check_out_at     timestamptz,
  worked_minutes   integer NOT NULL DEFAULT 0 CHECK (worked_minutes >= 0),
  late_minutes     integer NOT NULL DEFAULT 0 CHECK (late_minutes >= 0),
  early_minutes    integer NOT NULL DEFAULT 0 CHECK (early_minutes >= 0),
  overtime_minutes integer NOT NULL DEFAULT 0 CHECK (overtime_minutes >= 0), -- added with overtime requests
  leave_minutes    integer NOT NULL DEFAULT 0 CHECK (leave_minutes >= 0),    -- added with leave requests
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employment_id, work_date),
  CHECK (check_out_at IS NULL OR (check_in_at IS NOT NULL AND check_out_at > check_in_at)),
  CHECK ((break_start_at IS NULL) = (break_end_at IS NULL))
);
CREATE INDEX ON attendance_days (branch_id, work_date);

-- [P1] Raw log of every button press, including rejected ones. Never updated.
-- The location, network and result columns are added in P2, together with those checks.
CREATE TABLE attendance_events (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employment_id bigint NOT NULL REFERENCES employments ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('check_in', 'check_out')),
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  latitude      numeric(9, 6),
  longitude     numeric(9, 6),
  accuracy_m    integer,
  distance_m    integer,
  ip_address    inet,
  gps_place_id     bigint REFERENCES check_in_places ON DELETE SET NULL,
  network_place_id bigint REFERENCES check_in_places ON DELETE SET NULL,
  result        text NOT NULL CHECK (result IN ('accepted', 'wrong_location', 'wrong_network', 'both_wrong'))
);
CREATE INDEX ON attendance_events (employment_id, occurred_at DESC);

-- ---------------------------------------------------------------- requests

-- [P1] leave; [P2] the other four kinds.
CREATE TABLE requests (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employment_id   bigint NOT NULL REFERENCES employments ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('attendance_fix', 'overtime', 'late', 'early', 'leave')),
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  reason          text NOT NULL,
  date_from       date NOT NULL,
  date_to         date NOT NULL,
  -- overtime: start and end; late: arrival time; early: leaving time;
  -- attendance_fix: the correct check-in and check-out
  start_at        timestamptz,
  end_at          timestamptz,
  leave_type_id   bigint REFERENCES leave_types,
  decided_by      bigint REFERENCES users,
  decided_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (date_to >= date_from),
  CHECK (kind = 'leave' OR date_to = date_from),
  CHECK ((kind = 'leave') = (leave_type_id IS NOT NULL)),
  CHECK (kind <> 'overtime' OR (start_at IS NOT NULL AND end_at > start_at)),
  CHECK (kind <> 'late' OR start_at IS NOT NULL),
  CHECK (kind <> 'early' OR end_at IS NOT NULL),
  CHECK (kind <> 'attendance_fix' OR start_at IS NOT NULL OR end_at IS NOT NULL),
  CHECK ((status IN ('approved', 'rejected')) = (decided_at IS NOT NULL))
);
CREATE INDEX ON requests (employment_id, date_from);
CREATE INDEX ON requests (status, created_at DESC);

-- [P2] History, because an approved request can later be rejected and vice versa.
CREATE TABLE request_decisions (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id bigint NOT NULL REFERENCES requests ON DELETE CASCADE,
  decision   text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  decided_by bigint NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON request_decisions (request_id);

-- ---------------------------------------------------------------- files

-- [P3] The file itself lives in Azure Blob Storage.
CREATE TABLE files (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id   bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  uploaded_by  bigint NOT NULL REFERENCES users,
  blob_path    text NOT NULL UNIQUE,
  content_type text NOT NULL,
  size_bytes   bigint NOT NULL CHECK (size_bytes > 0),
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- tasks

-- [P3]
CREATE TABLE task_categories (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  name       text NOT NULL,
  UNIQUE (company_id, name)
);

-- [P3] The repeating rule. A nightly job creates one row in tasks per occurrence.
CREATE TABLE task_series (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id   bigint NOT NULL REFERENCES branches ON DELETE CASCADE,
  category_id bigint NOT NULL REFERENCES task_categories,
  title       text NOT NULL,
  description text,
  frequency   text NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  weekdays    smallint[],
  month_day   smallint CHECK (month_day BETWEEN 1 AND 31),
  starts_on   date NOT NULL,
  ends_on     date NOT NULL,
  due_time    time NOT NULL,
  created_by  bigint NOT NULL REFERENCES users,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on),
  CHECK ((frequency = 'weekly') = (weekdays IS NOT NULL)),
  CHECK (weekdays IS NULL OR (cardinality(weekdays) > 0 AND weekdays <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[])),
  CHECK ((frequency = 'monthly') = (month_day IS NOT NULL))
);

-- [P3]
CREATE TABLE task_series_assignees (
  series_id     bigint NOT NULL REFERENCES task_series ON DELETE CASCADE,
  employment_id bigint NOT NULL REFERENCES employments ON DELETE CASCADE,
  PRIMARY KEY (series_id, employment_id)
);

-- [P3] "Overdue" is not stored: due_at < now() AND status IN ('todo', 'in_progress').
CREATE TABLE tasks (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  series_id    bigint REFERENCES task_series ON DELETE SET NULL,
  branch_id    bigint NOT NULL REFERENCES branches ON DELETE CASCADE,
  category_id  bigint NOT NULL REFERENCES task_categories,
  title        text NOT NULL,
  description  text,
  assigned_on  date NOT NULL,
  due_at       timestamptz NOT NULL,
  status       text NOT NULL DEFAULT 'todo'
               CHECK (status IN ('todo', 'in_progress', 'waiting_confirm', 'done')),
  started_at   timestamptz,
  submitted_at timestamptz,
  confirmed_at timestamptz,
  confirmed_by bigint REFERENCES users,
  created_by   bigint NOT NULL REFERENCES users,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (series_id, assigned_on),
  CHECK (status = 'todo' OR started_at IS NOT NULL),
  CHECK (status NOT IN ('waiting_confirm', 'done') OR submitted_at IS NOT NULL),
  CHECK ((status = 'done') = (confirmed_at IS NOT NULL))
);
CREATE INDEX ON tasks (branch_id, status, due_at);

-- [P3]
CREATE TABLE task_assignees (
  task_id       bigint NOT NULL REFERENCES tasks ON DELETE CASCADE,
  employment_id bigint NOT NULL REFERENCES employments ON DELETE CASCADE,
  PRIMARY KEY (task_id, employment_id)
);
CREATE INDEX ON task_assignees (employment_id);

-- [P3] Written by the employee when pressing Done.
CREATE TABLE task_reports (
  task_id       bigint PRIMARY KEY REFERENCES tasks ON DELETE CASCADE,
  employment_id bigint NOT NULL REFERENCES employments,
  content       text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- [P3]
CREATE TABLE task_report_files (
  task_id bigint NOT NULL REFERENCES task_reports ON DELETE CASCADE,
  file_id bigint NOT NULL REFERENCES files ON DELETE CASCADE,
  PRIMARY KEY (task_id, file_id)
);

-- ---------------------------------------------------------------- communication

-- [P2]
CREATE TABLE notifications (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  company_id bigint REFERENCES companies ON DELETE CASCADE,
  kind       text NOT NULL,
  payload    jsonb NOT NULL DEFAULT '{}',
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_unread ON notifications (user_id) WHERE read_at IS NULL;

-- [P2] A missing row means "on".
CREATE TABLE notification_settings (
  user_id bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  kind    text NOT NULL,
  enabled boolean NOT NULL,
  PRIMARY KEY (user_id, kind)
);

-- [P4]
CREATE TABLE announcements (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id bigint NOT NULL REFERENCES companies ON DELETE CASCADE,
  title      text NOT NULL,
  body       text NOT NULL,
  start_date date NOT NULL,
  end_date   date NOT NULL,
  created_by bigint NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
CREATE INDEX ON announcements (company_id, start_date DESC);

-- [P4]
CREATE TABLE qa_tags (
  id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE
);

-- [P4] asked_by NULL = an FAQ entry written by the platform admin.
CREATE TABLE qa_questions (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tag_id       bigint REFERENCES qa_tags ON DELETE SET NULL,
  asked_by     bigint REFERENCES users ON DELETE CASCADE,
  question     text NOT NULL,
  answer       text,
  answered_by  bigint REFERENCES users,
  answered_at  timestamptz,
  is_published boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK ((answer IS NULL) = (answered_at IS NULL)),
  CHECK (NOT is_published OR answer IS NOT NULL)
);
CREATE INDEX ON qa_questions (asked_by);

-- [P4]
CREATE TABLE tutorial_videos (
  id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title    text NOT NULL,
  url      text NOT NULL,
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'company', 'employee'))
);
