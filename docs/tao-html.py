"""Build thiet-ke-kip.html from thiet-ke-kip.md and schema.sql. Run: python3 tao-html.py"""
import html
import re
from pathlib import Path

HERE = Path(__file__).parent
MD = (HERE / "thiet-ke-kip.md").read_text()
SQL = (HERE / "schema.sql").read_text()

GROUPS = [
    ("Tài khoản", ["users", "refresh_tokens", "password_reset_codes"]),
    ("Công ty", ["companies", "branches", "job_titles"]),
    ("Nhân viên", ["employments", "branch_managers", "employment_reviews"]),
    ("Lịch làm", ["work_schedules", "work_schedule_days", "shifts", "employment_schedules", "employment_shifts"]),
    ("Ngày nghỉ và phép", ["holidays", "leave_types", "leave_type_job_titles", "leave_balances"]),
    ("Nơi chấm công", ["check_in_places", "check_in_place_branches"]),
    ("Chấm công", ["attendance_days", "attendance_events"]),
    ("Đơn từ", ["requests", "request_decisions"]),
    ("Công việc", ["task_categories", "task_series", "task_series_assignees", "tasks", "task_assignees", "task_reports", "task_report_files", "files"]),
    ("Liên lạc", ["notifications", "notification_settings", "announcements", "qa_tags", "qa_questions", "tutorial_videos"]),
]

# table -> (what one row means, table-level rules)
TABLES = {
    "users": ("Mỗi người một dòng. Dùng chung một tài khoản cho mọi công ty.", []),
    "refresh_tokens": ("Mỗi thiết bị đang đăng nhập một dòng. Huỷ hết các dòng là đăng xuất khỏi mọi nơi.", []),
    "password_reset_codes": ("Mã OTP khi quên mật khẩu.", []),
    "companies": ("Mỗi công ty một dòng.", []),
    "branches": ("Chi nhánh của công ty.", ["Tên chi nhánh không trùng trong cùng công ty."]),
    "job_titles": ("Chức danh, ví dụ Thu ngân.", ["Tên không trùng trong cùng công ty."]),
    "employments": ("Một lần làm việc của một người ở một công ty. Nhận lại nhân viên cũ thì thêm dòng mới.", ["Mỗi người chỉ có một lần làm việc đang hoạt động ở mỗi công ty.", "Đang làm thì chưa có ngày nghỉ; đã nghỉ thì bắt buộc có.", "Ngày hết thử việc và hết hợp đồng không được trước ngày vào làm."]),
    "branch_managers": ("Ai quản lý chi nhánh nào. Có dòng ở đây là có quyền quản lý.", ["Một người quản lý được nhiều chi nhánh."]),
    "employment_reviews": ("Đánh giá khi nhân viên nghỉ việc, không bắt buộc.", ["Mỗi lần làm việc tối đa một đánh giá."]),
    "work_schedules": ("Lịch cố định theo tuần, dành cho nhân viên toàn thời gian.", ["Mỗi công ty chỉ có một lịch mặc định.", "Tên không trùng trong cùng công ty."]),
    "work_schedule_days": ("Giờ làm của từng thứ trong lịch cố định. Thứ nào không có dòng là ngày nghỉ.", ["Giờ ra phải sau giờ vào.", "Giờ nghỉ trưa phải nằm trong giờ làm, và phải có đủ cả bắt đầu lẫn kết thúc."]),
    "shifts": ("Ca làm, dành cho nhân viên bán thời gian.", ["Giờ ra nhỏ hơn hoặc bằng giờ vào nghĩa là ca kết thúc vào hôm sau.", "Tên không trùng trong cùng công ty."]),
    "employment_schedules": ("Nhân viên toàn thời gian theo lịch nào, từ ngày nào.", ["Cùng một người không thể có hai lịch chồng ngày nhau."]),
    "employment_shifts": ("Nhân viên bán thời gian làm ca nào vào thứ mấy.", ["Mỗi thứ chỉ một ca. Database tự chặn ca trùng."]),
    "holidays": ("Ngày nghỉ lễ của công ty.", ["Ngày kết thúc không trước ngày bắt đầu."]),
    "leave_types": ("Loại nghỉ phép. Giai đoạn 1 chỉ cần tên và có lương hay không.", ["Tên không trùng trong cùng công ty."]),
    "leave_type_job_titles": ("Loại phép chỉ dành cho một số chức danh.", []),
    "leave_balances": ("Số phép được cấp mỗi năm. Số đã dùng thì đếm từ đơn được duyệt, không lưu ở đây.", ["Mỗi người, mỗi loại phép, mỗi năm một dòng."]),
    "check_in_places": ("Nơi được phép chấm công: một vị trí GPS hoặc một mạng.", ["Loại GPS phải có toạ độ và bán kính. Loại mạng phải có dải IP. Không trộn hai loại."]),
    "check_in_place_branches": ("Chi nhánh nào được chấm công ở nơi nào.", ["Mỗi nơi có một chi nhánh chính, còn lại là chi nhánh phụ."]),
    "attendance_days": ("Kết quả công của một người trong một ngày. Lưu cả giờ dự kiến, nên đổi lịch sau này không làm sai công cũ.", ["Mỗi người mỗi ngày một dòng.", "Phải có giờ vào mới có giờ ra, và giờ ra phải sau giờ vào."]),
    "attendance_events": ("Nhật ký từng lần bấm chấm công, kể cả lần bị từ chối. Chỉ thêm, không sửa.", []),
    "requests": ("Cả năm loại đơn dùng chung bảng này.", ["Chỉ đơn nghỉ phép được kéo dài nhiều ngày và bắt buộc có loại phép.", "Đơn tăng ca phải có giờ bắt đầu và kết thúc. Đơn đi muộn phải có giờ đến. Đơn về sớm phải có giờ về.", "Đơn sửa giờ công phải có ít nhất giờ vào đúng hoặc giờ ra đúng.", "Đã duyệt hoặc từ chối thì phải có thời điểm quyết định."]),
    "request_decisions": ("Lịch sử quyết định, vì đơn đã duyệt có thể đổi thành từ chối và ngược lại.", []),
    "task_categories": ("Loại công việc, ví dụ Vệ sinh.", ["Tên không trùng trong cùng công ty."]),
    "task_series": ("Quy tắc của việc lặp lại. Mỗi đêm hệ thống tạo việc mới từ đây.", ["Lặp hằng tuần phải chọn thứ. Lặp hằng tháng phải chọn ngày."]),
    "task_series_assignees": ("Người làm của việc lặp lại.", []),
    "tasks": ("Một việc cụ thể. Quá hạn không lưu, mà tính từ hạn và trạng thái.", ["Mỗi quy tắc lặp chỉ sinh một việc cho mỗi ngày.", "Đã bắt đầu thì phải có giờ bắt đầu; chờ xác nhận thì phải có giờ gửi; xong thì phải có giờ xác nhận."]),
    "task_assignees": ("Người làm của một việc, có thể nhiều người.", []),
    "task_reports": ("Báo cáo nhân viên viết khi hoàn thành.", ["Mỗi việc một báo cáo."]),
    "task_report_files": ("Ảnh đính kèm báo cáo.", []),
    "files": ("Thông tin file. Bản thân file nằm ở Azure Blob Storage.", []),
    "notifications": ("Thông báo gửi cho từng người.", []),
    "notification_settings": ("Bật hoặc tắt từng loại thông báo. Không có dòng nghĩa là đang bật.", []),
    "announcements": ("Tin nội bộ của công ty.", ["Ngày kết thúc không trước ngày bắt đầu."]),
    "qa_tags": ("Chủ đề của câu hỏi.", []),
    "qa_questions": ("Câu hỏi của người dùng và câu hỏi thường gặp.", ["Phải có câu trả lời thì mới được công khai."]),
    "tutorial_videos": ("Video hướng dẫn.", []),
}

# "table.column" beats "column"
COLS = {
    "id": "Mã tự tăng", "created_at": "Lúc tạo", "updated_at": "Lúc sửa gần nhất", "company_id": "Công ty", "branch_id": "Chi nhánh",
    "user_id": "Tài khoản", "employment_id": "Nhân viên", "created_by": "Người tạo", "name": "Tên", "title": "Tiêu đề", "description": "Mô tả",
    "address": "Địa chỉ", "phone": "Điện thoại", "expires_at": "Lúc hết hạn", "start_date": "Từ ngày", "end_date": "Đến ngày",
    "start_time": "Giờ vào", "end_time": "Giờ ra", "effective_from": "Áp dụng từ ngày", "effective_to": "Đến ngày. Trống = chưa kết thúc",
    "weekday": "1 = thứ Hai … 7 = Chủ nhật", "job_title_id": "Chức danh", "leave_type_id": "Loại phép", "task_id": "Việc", "file_id": "File",
    "series_id": "Quy tắc lặp", "schedule_id": "Lịch cố định", "shift_id": "Ca", "place_id": "Nơi chấm công", "category_id": "Loại việc", "decided_by": "Người quyết định",
    "users.email": "Email đăng nhập, không phân biệt hoa thường", "users.password_hash": "Mật khẩu đã băm", "users.display_name": "Tên hiển thị", "users.locale": "Ngôn ngữ",
    "users.must_change_password": "Bắt đổi mật khẩu ở lần đăng nhập đầu", "users.is_platform_admin": "Quản trị hệ thống Kíp",
    "refresh_tokens.token_hash": "Token đã băm", "refresh_tokens.user_agent": "Trình duyệt, thiết bị", "refresh_tokens.revoked_at": "Lúc bị huỷ",
    "password_reset_codes.code_hash": "Mã OTP đã băm", "password_reset_codes.attempts": "Số lần nhập sai", "password_reset_codes.used_at": "Lúc đã dùng",
    "companies.owner_user_id": "Chủ công ty", "companies.company_type": "Loại hình", "companies.size_range": "Quy mô", "companies.representative_name": "Người đại diện",
    "companies.representative_email": "Email người đại diện", "companies.representative_phone": "Điện thoại người đại diện", "companies.timezone": "Múi giờ, dùng để xác định ngày công",
    "companies.check_in_method": "Cách chấm công: GPS và mạng, chỉ GPS, chỉ mạng", "companies.onboarding_step": "Bước thiết lập đang dở",
    "branches.area_name": "Khu vực", "employments.full_name": "Họ tên", "employments.date_of_birth": "Ngày sinh", "employments.gender": "Giới tính", "employments.id_number": "Số giấy tờ tuỳ thân",
    "employments.employment_type": "Toàn thời gian hoặc bán thời gian", "employments.started_on": "Ngày vào làm", "employments.probation_ends_on": "Hết thử việc. Trống = không thử việc",
    "employments.contract_ends_on": "Hết hợp đồng. Trống = không thời hạn", "employments.salary": "Lương", "employments.status": "Đang làm, tự nghỉ, bị cho nghỉ", "employments.ended_on": "Ngày nghỉ việc",
    "branch_managers.granted_by": "Người cấp quyền", "employment_reviews.reviewer_id": "Người đánh giá", "employment_reviews.rating": "Số sao, 1 đến 5", "employment_reviews.comment": "Nhận xét",
    "work_schedules.is_default": "Là lịch mặc định", "work_schedule_days.break_start": "Bắt đầu nghỉ trưa", "work_schedule_days.break_end": "Hết nghỉ trưa", "shifts.break_minutes": "Số phút nghỉ giữa ca",
    "leave_types.is_paid": "Có lương hay không", "leave_types.days_per_year": "Số ngày mỗi năm", "leave_types.carry_over": "Phép dư chuyển sang năm sau. Không thì huỷ", "leave_types.applies_to": "Áp dụng cho ai", "leave_types.archived_at": "Lúc ẩn đi",
    "leave_balances.year": "Năm", "leave_balances.granted_days": "Số ngày được cấp", "leave_balances.carried_days": "Số ngày chuyển từ năm trước",
    "check_in_places.kind": "GPS hoặc mạng", "check_in_places.latitude": "Vĩ độ", "check_in_places.longitude": "Kinh độ", "check_in_places.radius_m": "Khoảng cách cho phép, mét", "check_in_places.ip_range": "Dải IP công khai của công ty", "check_in_place_branches.is_primary": "Là chi nhánh chính",
    "attendance_days.work_date": "Ngày công", "attendance_days.planned_start_at": "Giờ vào theo lịch", "attendance_days.planned_end_at": "Giờ ra theo lịch", "attendance_days.required_minutes": "Số phút yêu cầu", "attendance_days.check_in_at": "Giờ vào thực tế", "attendance_days.check_out_at": "Giờ ra thực tế",
    "attendance_days.worked_minutes": "Số phút đã làm", "attendance_days.late_minutes": "Số phút đi muộn", "attendance_days.early_minutes": "Số phút về sớm", "attendance_days.overtime_minutes": "Số phút tăng ca được duyệt", "attendance_days.leave_minutes": "Số phút nghỉ phép có lương",
    "attendance_events.kind": "Vào ca hoặc tan ca", "attendance_events.occurred_at": "Lúc bấm, lấy theo giờ server", "attendance_events.latitude": "Vĩ độ", "attendance_events.longitude": "Kinh độ", "attendance_events.accuracy_m": "Sai số GPS, mét", "attendance_events.distance_m": "Khoảng cách tới nơi chấm công, mét", "attendance_events.ip_address": "IP của người bấm",
    "attendance_events.gps_place_id": "Vị trí khớp", "attendance_events.network_place_id": "Mạng khớp", "attendance_events.result": "Hợp lệ, sai vị trí, sai mạng, sai cả hai",
    "requests.kind": "Sửa giờ công, tăng ca, đi muộn, về sớm, nghỉ phép", "requests.status": "Chờ duyệt, đã duyệt, từ chối, đã rút", "requests.reason": "Lý do", "requests.date_from": "Từ ngày", "requests.date_to": "Đến ngày", "requests.start_at": "Giờ bắt đầu, giờ đến hoặc giờ vào đúng", "requests.end_at": "Giờ kết thúc, giờ về hoặc giờ ra đúng", "requests.decided_at": "Lúc quyết định",
    "request_decisions.request_id": "Đơn", "request_decisions.decision": "Duyệt hoặc từ chối", "files.uploaded_by": "Người tải lên", "files.blob_path": "Đường dẫn trên Azure Blob Storage", "files.content_type": "Loại file", "files.size_bytes": "Dung lượng, byte",
    "task_series.title": "Tên việc", "task_series.frequency": "Hằng ngày, hằng tuần, hằng tháng", "task_series.weekdays": "Các thứ lặp lại", "task_series.month_day": "Ngày trong tháng", "task_series.starts_on": "Lặp từ ngày", "task_series.ends_on": "Lặp đến ngày", "task_series.due_time": "Giờ phải xong",
    "tasks.title": "Tên việc", "tasks.series_id": "Quy tắc lặp. Trống = việc một lần", "tasks.assigned_on": "Ngày giao", "tasks.due_at": "Hạn", "tasks.status": "Chưa làm, đang làm, chờ xác nhận, xong", "tasks.started_at": "Lúc bắt đầu", "tasks.submitted_at": "Lúc gửi báo cáo", "tasks.confirmed_at": "Lúc xác nhận", "tasks.confirmed_by": "Người xác nhận",
    "task_reports.employment_id": "Người viết", "task_reports.content": "Nội dung", "notifications.kind": "Loại thông báo", "notifications.payload": "Dữ liệu để hiện nội dung và link", "notifications.read_at": "Lúc đọc. Trống = chưa đọc", "notification_settings.kind": "Loại thông báo", "notification_settings.enabled": "Đang bật",
    "announcements.body": "Nội dung", "announcements.start_date": "Hiện từ ngày", "announcements.end_date": "Hiện đến ngày", "qa_questions.tag_id": "Chủ đề", "qa_questions.asked_by": "Người hỏi. Trống = câu hỏi thường gặp", "qa_questions.question": "Câu hỏi", "qa_questions.answer": "Câu trả lời", "qa_questions.answered_by": "Người trả lời", "qa_questions.answered_at": "Lúc trả lời", "qa_questions.is_published": "Hiện cho mọi người",
    "tutorial_videos.url": "Link video", "tutorial_videos.audience": "Dành cho ai",
}

ROLE_SHORT = {"C": "Chủ", "Q": "Quản lý", "N": "Nhân viên", "H": "Hệ thống"}
ROLE_LONG = {"C": "chủ công ty", "Q": "quản lý", "N": "nhân viên", "H": "quản trị hệ thống"}


def split_top(body):
    """Split a CREATE TABLE body on commas that are not inside parentheses or brackets."""
    parts, depth, cur = [], 0, ""
    for ch in body:
        depth += (ch in "([") - (ch in ")]")
        if ch == "," and depth == 0:
            parts.append(cur)
            cur = ""
        else:
            cur += ch
    return [re.sub(r"\s+", " ", p).strip() for p in parts + [cur] if p.strip()]


def parse_sql():
    out = {}
    for m in re.finditer(r"((?:--[^\n]*\n)*)CREATE TABLE (\w+) \((.*?)\n\);((?:\nCREATE[^;]*;|\n--(?! \[P)(?! -)[^\n]*)*)", SQL, re.S):
        phase = re.search(r"\[P(\d)\]", m[1])[1]
        body = re.sub(r"--[^\n]*", "", m[3])
        cols, pk = [], []
        for part in split_top(body):
            if re.match(r"(UNIQUE|CHECK|EXCLUDE|PRIMARY KEY)\b", part):
                if part.startswith("PRIMARY KEY"):
                    pk = re.search(r"\((.*)\)", part)[1].split(", ")
                continue
            name, rest = part.split(" ", 1)
            cut = re.search(r" (GENERATED|PRIMARY|NOT NULL|UNIQUE|DEFAULT|CHECK|REFERENCES)\b", " " + rest)
            kind = (" " + rest)[: cut.start()].strip() if cut else rest
            fk = re.search(r"REFERENCES (\w+)", rest)
            allowed = re.search(r"IN \((.*?)\)", rest)
            default = re.search(r"DEFAULT ('[^']*'|[\w()]+)", rest)
            cols.append(dict(name=name, type=kind, pk="PRIMARY KEY" in rest, required="NOT NULL" in rest or "PRIMARY KEY" in rest, unique=" UNIQUE" in rest,
                             fk=fk and fk[1], allowed=allowed and re.findall(r"'([^']*)'", allowed[1]), default=default and default[1]))
        for c in cols:
            c["pk"] = c["pk"] or c["name"] in pk
        out[m[2]] = dict(phase=phase, cols=cols, sql=(f"CREATE TABLE {m[2]} ({m[3]}\n);" + m[4]).strip())
    return out


def inline(text, roles=ROLE_LONG):
    """Markdown inline syntax to HTML. Role letters are spelled out outside code."""
    out = []
    for i, part in enumerate(re.split(r"`([^`]*)`", text)):
        if i % 2:
            out.append(f"<code>{html.escape(part)}</code>" if part not in TABLES else f'<a class="t" href="#t-{part}">{part}</a>')
            continue
        part = html.escape(part, quote=False)
        part = re.sub(r"(?<![\w/])([CQNH])(?![\w/=])(?! =)", lambda m: roles[m[1]], part)
        part = part.replace("GĐ", "Giai đoạn")
        part = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", lambda m: f'<a href="{"#database" if m[2] == "schema.sql" else m[2]}">{m[1]}</a>', part)
        out.append(part)
    text = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", "".join(out))
    # spelling out a role letter can leave a lower-case sentence start
    return re.sub(r"(^|[.:] )((?:<b>)?)(chủ công ty|quản lý|nhân viên|quản trị)", lambda m: m[1] + m[2] + m[3][0].upper() + m[3][1:], text)


def slug(text):
    import unicodedata
    text = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return re.sub(r"[^a-z0-9]+", "-", "".join(c for c in text if not unicodedata.combining(c))).strip("-")


def phases(text):
    nums = [int(n) for n in re.findall(r"\d", text)]
    return " ".join(str(n) for n in range(nums[0], nums[-1] + 1)) if nums else ""


def md_table(rows):
    cells = [[c.strip() for c in re.split(r"(?<!\\)\|", r.strip().strip("|"))] for r in rows]
    head, body = cells[0], cells[2:]
    names = {"GĐ": "Giai đoạn", "": ""}
    out = ["<div class='scroll'><table><thead><tr>" + "".join(f"<th{' class=p' if h == 'GĐ' else ''}>{names.get(h, h)}</th>" for h in head) + "</tr></thead><tbody>"]
    gd = head.index("GĐ") if "GĐ" in head else None
    for r in body:
        attr = f' data-p="{phases(r[gd])}"' if gd is not None else ""
        tds = []
        for h, c in zip(head, r):
            if h == "Quyền":
                val = c if c == "—" else re.sub(r"\b([CQNH])\b", lambda m: ROLE_SHORT[m[1]], re.sub(r"(?<=[CQNH]) (?=[CQNH]\b)", ", ", c))
            elif h == "Mã màu":
                val = re.sub(r"`(#\w{6})`", r'<span class="sw" style="background:\1"></span><code>\1</code>', c)
            else:
                val = inline(c)
            cls = {"GĐ": "p", "Method": "m", "Quyền": "q", "Đường dẫn": "u"}.get(h, "")
            tds.append(f"<td{f' class={cls}' if cls else ''}>{val}</td>")
        out.append(f"<tr{attr}>{''.join(tds)}</tr>")
    return "".join(out) + "</tbody></table></div>"


def md_blocks(text, prefix):
    """Convert the small Markdown subset used by the design file. Returns (html, [(id, title)])."""
    out, toc, lines, i = [], [], text.strip().split("\n"), 0
    while i < len(lines):
        ln = lines[i]
        if ln.startswith("### "):
            t = ln[4:]
            toc.append((f"{prefix}-{slug(t)}", t))
            out.append(f'<h3 id="{prefix}-{slug(t)}">{html.escape(t)}</h3>')
        elif ln.startswith("|"):
            j = i
            while j < len(lines) and lines[j].startswith("|"):
                j += 1
            out.append(md_table(lines[i:j]))
            i = j - 1
        elif ln.startswith("- "):
            j = i
            while j < len(lines) and lines[j].startswith("- "):
                j += 1
            out.append("<ul>" + "".join(f"<li>{inline(x[2:])}</li>" for x in lines[i:j]) + "</ul>")
            i = j - 1
        elif ln.strip() and ln != "---":
            out.append(f"<p>{inline(ln)}</p>")
        i += 1
    return "\n".join(out), toc


def diagram():
    """Main tables only. Every line reads: one row on the 'one' side has many rows on the other."""
    box = {"users": (20, 150), "companies": (20, 30), "branches": (270, 30), "employments": (270, 150), "branch_managers": (560, 20), "employment_schedules": (560, 74), "employment_shifts": (560, 128),
           "attendance_days": (560, 182), "attendance_events": (560, 236), "requests": (560, 290), "task_assignees": (560, 344), "tasks": (270, 344), "task_reports": (20, 344), "task_series": (270, 440), "leave_types": (270, 290)}
    label = {"users": "Tài khoản", "companies": "Công ty", "branches": "Chi nhánh", "employments": "Nhân viên", "branch_managers": "Người quản lý", "employment_schedules": "Lịch toàn thời gian", "employment_shifts": "Ca bán thời gian", "attendance_days": "Công theo ngày",
             "attendance_events": "Nhật ký bấm", "requests": "Đơn từ", "task_assignees": "Người làm việc", "tasks": "Công việc", "task_reports": "Báo cáo", "task_series": "Quy tắc lặp", "leave_types": "Loại phép"}
    w, hgt, s, dots = 190, 44, [], []
    mid = lambda k: (box[k][0], box[k][1] + hgt / 2)
    def path(d, many=None):
        s.append(f'<path d="{d}"/>')
        if many:
            dots.append(f'<circle cx="{many[0]}" cy="{many[1]}" r="4"/>')
    path("M210 52H270", (270, 52)); path("M115 150V74", (115, 74)); path("M210 172H270", (270, 172)); path("M365 74V150", (365, 150))
    for k in ["branch_managers", "employment_schedules", "employment_shifts", "attendance_days", "attendance_events", "requests", "task_assignees"]:
        y = mid(k)[1]
        path(f"M460 172H510V{y}H560", (560, y))
    path("M460 312H560", (560, 312)); path("M460 366H560", (560, 366)); path("M270 366H210"); path("M365 440V388", (365, 388))
    for k, (x, y) in box.items():
        s.append(f'<a href="#t-{k}"><rect x="{x}" y="{y}" width="{w}" height="{hgt}" rx="11"/><text x="{x + 14}" y="{y + 19}" class="a">{label[k]}</text><text x="{x + 14}" y="{y + 35}" class="b">{k}</text></a>')
    return f'<div class="scroll"><svg class="erd" viewBox="0 0 770 500" role="img" aria-label="Sơ đồ quan hệ giữa các bảng chính">{"".join(s + dots)}</svg></div><p class="hint">Đầu có chấm tròn là phía "nhiều". Ví dụ một công ty có nhiều chi nhánh. Bấm vào ô để xem bảng.</p>'


# (title, link into ui-mau.html, phases)
SCREENS = [
    ("Chủ công ty và quản lý", [
        ("Hôm nay", "#today", "1"), ("Bảng công", "#attendance", "1"), ("Đơn từ", "#requests", "1"), ("Lịch làm", "#roster", "1"),
        ("Công việc", "#tasks", "3"), ("Danh sách nhân viên", "#employees", "1"), ("Hồ sơ nhân viên", "#employee", "1"), ("Thêm nhân viên", "#add", "1"),
        ("Ngày nghỉ và loại phép", "#timeoff", "2"), ("Tin nội bộ", "#news", "4"), ("Cài đặt", "#settings", "1 2"), ("Hỏi đáp", "#help", "4"),
    ]),
    ("Góc nhân viên", [
        ("Chấm công", "?role=emp#mytoday", "1"), ("Công của tôi", "?role=emp#myattendance", "1"), ("Đơn của tôi", "?role=emp#myrequests", "1"),
        ("Việc của tôi", "?role=emp#mytasks", "3"), ("Hồ sơ của tôi", "?role=emp#myprofile", "1"),
    ]),
    ("Vào hệ thống", [
        ("Đăng nhập", "?gate=login#gate", "1"), ("Đăng ký công ty", "?gate=register#gate", "1"), ("Chọn nơi làm việc", "?gate=choose#gate", "1"),
        ("Quên mật khẩu", "?gate=forgot#gate", "2"), ("Nhập mã OTP", "?gate=otp#gate", "2"), ("Thiết lập ban đầu", "#setup", "1"),
    ]),
]


def screens_html():
    """Gallery of every screen. Previews are the real prototype in small lazy frames, so they never go stale."""
    out, toc = [], []
    for group, items in SCREENS:
        gid = "man-hinh-" + slug(group)
        toc.append((gid, group))
        cards = []
        for title, link, phase in items:
            query, anchor = link.split("#")
            thumb = f"ui-mau.html{query + '&' if query else '?'}thumb#{anchor}"
            cards.append(f'<a class="shot" data-p="{phase}" href="ui-mau.html{html.escape(link)}" target="_blank"><span class="fr"><iframe src="{html.escape(thumb)}" loading="lazy" tabindex="-1" aria-hidden="true" title=""></iframe></span><b>{title}</b><span>Giai đoạn {phase.replace(" ", "–")}</span></a>')
        out.append(f'<h3 id="{gid}">{group}</h3><div class="shots">{"".join(cards)}</div>')
    return "".join(out), toc


def schema_html(tables):
    out, toc = [], []
    for g, names in GROUPS:
        gid = "nhom-" + slug(g)
        toc.append((gid, "Bảng: " + g))
        out.append(f'<h3 id="{gid}">{g}</h3>')
        for n in names:
            t = tables[n]
            about, rules = TABLES[n]
            rows = []
            for c in t["cols"]:
                note = COLS.get(f"{n}.{c['name']}") or COLS.get(c["name"])
                assert note, f"no Vietnamese note for {n}.{c['name']}"
                extra = []
                if c["fk"]:
                    extra.append(f'Trỏ tới <a class="t" href="#t-{c["fk"]}">{c["fk"]}</a>')
                if c["unique"]:
                    extra.append("Không trùng")
                if c["allowed"]:
                    extra.append(" ".join(f"<code>{a}</code>" for a in c["allowed"]))
                if c["default"] and c["default"] != "now()":
                    extra.append(f"Mặc định <code>{html.escape(c['default'])}</code>")
                rows.append(f'<tr><td><code class="c">{c["name"]}</code>{"<span class=k>khoá chính</span>" if c["pk"] else ""}</td><td class="ty">{c["type"]}</td><td class="rq">{"Có" if c["required"] or c["pk"] else ""}</td><td>{note}{f"<div class=ex>{'. '.join(extra)}</div>" if extra else ""}</td></tr>')
            rule = "<ul class='rules'>" + "".join(f"<li>{r}</li>" for r in rules) + "</ul>" if rules else ""
            out.append(f'<section class="tb" id="t-{n}" data-p="{t["phase"]}"><header><h4>{n}</h4><span>Giai đoạn {t["phase"]}</span></header><p>{about}</p><div class="scroll"><table><thead><tr><th>Cột</th><th>Kiểu</th><th>Bắt buộc</th><th>Ý nghĩa</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div>{rule}<details><summary>Xem câu lệnh SQL</summary><pre>{html.escape(t["sql"])}</pre></details></section>')
    return "\n".join(out), toc


CSS = """
:root { --fill: #F5F5F7; --fill2: #E8E8ED; --ink: #1D1D1F; --soft: #6E6E73; --line: #E5E5EA; --green: #1F7A35; }
* { box-sizing: border-box; } html { scroll-padding-top: 76px; -webkit-text-size-adjust: 100%; }
body { margin: 0; color: var(--ink); background: #fff; font: 400 16px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", "Be Vietnam Pro", sans-serif; -webkit-font-smoothing: antialiased; }
.wrap { display: grid; grid-template-columns: 268px minmax(0, 1fr); }
nav { position: sticky; top: 0; height: 100vh; overflow-y: auto; background: var(--fill); padding: 26px 14px 40px; font-size: 14px; }
nav .mark { font-size: 24px; font-weight: 700; letter-spacing: -.03em; padding: 0 10px 14px; } nav a { display: block; padding: 5px 10px; border-radius: 8px; color: var(--soft); text-decoration: none; } nav a:hover { background: #ECECF0; color: var(--ink); } nav a.h { color: var(--ink); font-weight: 600; margin-top: 14px; } nav a.on { background: var(--fill2); color: var(--ink); }
main { max-width: 1160px; width: 100%; margin: 0 auto; padding: 0 48px 96px; min-width: 0; }
.bar { position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; background: #fff; padding: 14px 0; border-bottom: 1px solid var(--line); font-size: 14px; color: var(--soft); }
.seg { display: inline-flex; background: var(--fill2); border-radius: 10px; padding: 2px; } .seg button { border: 0; background: none; font: inherit; color: var(--ink); padding: 4px 13px; border-radius: 8px; cursor: pointer; } .seg button[aria-pressed=true] { background: #fff; font-weight: 600; box-shadow: 0 1px 3px rgba(0, 0, 0, .12); }
h1 { font-size: 46px; line-height: 1.12; letter-spacing: -.03em; margin: 52px 0 12px; } h2 { font-size: 34px; line-height: 1.2; letter-spacing: -.02em; margin: 92px 0 8px; padding-top: 8px; } h3 { font-size: 22px; letter-spacing: -.01em; line-height: 1.3; margin: 48px 0 12px; } p { margin: 0 0 14px; max-width: 74ch; } ul { padding-left: 20px; margin: 0 0 16px; max-width: 76ch; } li { margin: 6px 0; } li::marker { color: #AEAEB2; }
.lead { font-size: 20px; color: var(--soft); } a { color: var(--green); } b { font-weight: 600; }
.scroll { overflow-x: auto; margin: 0 0 18px; } table { width: 100%; border-collapse: collapse; font-size: 15px; } th { text-align: left; font-weight: 400; font-size: 13px; color: var(--soft); padding: 0 18px 8px 0; white-space: nowrap; } td { padding: 11px 18px 11px 0; border-top: 1px solid var(--line); vertical-align: top; } td:last-child, th:last-child { padding-right: 0; }
td.p, th.p { text-align: right; width: 84px; } td.q { color: var(--soft); min-width: 180px; } td.u code { white-space: nowrap; } td.m { font-weight: 600; font-size: 13px; min-width: 96px; line-height: 1.9; }
code, pre { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; } code { font-size: .87em; background: var(--fill); border-radius: 6px; padding: 2px 6px; } td code { overflow-wrap: anywhere; } a.t { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: .87em; text-decoration: none; } a.t:hover { text-decoration: underline; }
.sw { display: inline-block; width: 16px; height: 16px; border-radius: 50%; border: 1px solid #D1D1D6; vertical-align: -3px; margin-right: 6px; }
.tb { background: var(--fill); border-radius: 18px; padding: 22px 26px; margin: 0 0 16px; } .tb:target { box-shadow: 0 0 0 2px var(--green); } .tb header { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; font-size: 13px; color: var(--soft); } .tb h4 { margin: 0; font: 600 18px/1.4 ui-monospace, "SF Mono", Menlo, monospace; color: var(--ink); } .tb > p { margin: 4px 0 18px; } .tb td { border-color: var(--fill2); padding-top: 9px; padding-bottom: 9px; } .tb code { background: var(--fill2); } .tb code.c { background: none; padding: 0; font-size: 14px; overflow-wrap: normal; white-space: nowrap; } .tb .scroll { margin-bottom: 10px; }
.k { font-size: 12px; color: var(--green); margin-left: 8px; white-space: nowrap; } .ty { color: var(--soft); font-size: 14px; white-space: nowrap; } .rq { font-size: 14px; color: var(--soft); } .ex { font-size: 13.5px; color: var(--soft); margin-top: 2px; line-height: 1.7; } .rules { font-size: 14.5px; margin: 6px 0 10px; } summary { cursor: pointer; font-size: 14px; color: var(--green); } pre { overflow-x: auto; background: #fff; border-radius: 12px; padding: 16px 18px; font-size: 12.5px; line-height: 1.6; margin: 10px 0 0; }
.erd { display: block; width: 100%; min-width: 700px; } .erd rect { fill: var(--fill); } .erd a:hover rect { fill: var(--fill2); } .erd path { fill: none; stroke: #AEAEB2; stroke-width: 1.3; } .erd circle { fill: var(--green); } .erd .a { font-size: 13.5px; font-weight: 600; fill: var(--ink); } .erd .b { font: 11px ui-monospace, Menlo, monospace; fill: var(--soft); } .hint { font-size: 14px; color: var(--soft); }
.shots { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 26px 20px; } .shot { display: block; color: var(--ink); text-decoration: none; font-size: 13px; } .shot b { display: block; font-size: 15px; margin-top: 10px; } .shot > span:last-child { color: var(--soft); } .fr { display: block; position: relative; aspect-ratio: 16 / 10; overflow: hidden; border: 1px solid var(--line); border-radius: 14px; background: #fff; } .shot:hover .fr { border-color: #AEAEB2; } .shot:focus-visible { outline: 3px solid var(--green); outline-offset: 4px; border-radius: 14px; }
.fr iframe { position: absolute; top: 0; left: 0; width: 1280px; height: 800px; border: 0; pointer-events: none; transform-origin: 0 0; transform: scale(var(--s, .25)); }
.links { display: flex; flex-wrap: wrap; gap: 10px; margin: 24px 0 0; } .links a { background: var(--ink); color: #fff; text-decoration: none; border-radius: 980px; padding: 9px 20px; font-weight: 500; } [hidden] { display: none !important; }
@media (max-width: 900px) { .wrap { display: block; } nav { position: static; height: auto; max-height: 46vh; } main { padding: 0 18px 60px; } h1 { font-size: 34px; margin-top: 32px; } h2 { font-size: 28px; margin-top: 64px; } .tb { padding: 18px 16px; } table { min-width: 560px; } }
@media print { nav, .bar, .links, details { display: none; } .wrap { display: block; } main { max-width: none; padding: 0; } }
"""

JS = """
// shrink the 1280px wide previews to the width of their cards
const fit = () => { const f = [...document.querySelectorAll('.fr')].find(x => x.clientWidth); if (f) document.documentElement.style.setProperty('--s', f.clientWidth / 1280); };
fit(); addEventListener('resize', fit);
const seg = document.querySelector('.seg');
seg.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  const p = b.dataset.v;
  document.querySelectorAll('[data-p]').forEach(x => { x.hidden = p !== '0' && x.dataset.p && !x.dataset.p.split(' ').includes(p); });
  // hide a heading when the filter leaves nothing under it
  document.querySelectorAll('main h3').forEach(h => {
    const box = []; let n = h.nextElementSibling;
    while (n && !/^H[123]$/.test(n.tagName)) { box.push(n); n = n.nextElementSibling; }
    const items = box.flatMap(x => x.matches('[data-p]') ? [x] : [...x.querySelectorAll('[data-p]')]);
    const empty = items.length > 0 && items.every(x => x.hidden);
    h.hidden = empty; box.forEach(x => { if (!x.matches('[data-p]')) x.hidden = empty; });
    const a = document.querySelector(`nav a[href="#${h.id}"]`); if (a) a.hidden = empty;
  });
});
// a link to a table that the filter hides must still work
addEventListener('hashchange', () => { const t = document.querySelector(location.hash || 'body'); if (t && t.closest('[hidden]')) { seg.querySelector('[data-v="0"]').click(); t.scrollIntoView(); } });
const links = new Map([...document.querySelectorAll('nav a')].map(a => [a.hash.slice(1), a]));
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { links.forEach(a => a.classList.remove('on')); const a = links.get(e.target.id); if (a) a.classList.add('on'); } }), { rootMargin: '-80px 0px -75% 0px' });
document.querySelectorAll('main h2, main h3').forEach(h => seen.observe(h));
"""


def main():
    tables = parse_sql()
    listed = [n for _, names in GROUPS for n in names]
    assert sorted(listed) == sorted(tables) == sorted(TABLES) and len(tables) == SQL.count("\nCREATE TABLE"), "table lists differ"

    chapters = re.split(r"^## \d+\. ", MD, flags=re.M)[1:]
    ids = {"Danh sách chức năng": "chuc-nang", "Database": "database", "API": "api", "UI": "ui", "Câu hỏi chưa chốt": "cau-hoi"}
    shots, toc = screens_html()
    body = [f'<h2 id="man-hinh">Các màn UI</h2><p>Bấm vào một màn để mở và dùng thử. Dữ liệu là mẫu.</p>{shots}']
    nav = ['<a class="h" href="#man-hinh">Các màn UI</a>'] + [f'<a href="#{i}">{t}</a>' for i, t in toc]
    for ch in chapters:
        title, text = ch.split("\n", 1)
        cid = ids[title.strip()]
        nav.append(f'<a class="h" href="#{cid}">{title.strip()}</a>')
        body.append(f'<h2 id="{cid}">{title.strip()}</h2>')
        if cid == "database":
            # the diagram and the per-table sections replace the Mermaid block and the plain table list
            text = re.sub(r"```mermaid.*?```", "@@ERD@@", text, flags=re.S)
            text = re.sub(r"### Danh sách bảng\n.*?(?=### )", "", text, flags=re.S)
            text = re.sub(r" Cột và ràng buộc đầy đủ nằm trong \[schema\.sql\]\(schema\.sql\)\.", "", text)
        content, toc = md_blocks(text, cid)
        content = content.replace("<p>@@ERD@@</p>", diagram())
        if cid == "database":
            extra, more = schema_html(tables)
            content, toc = content + extra, toc + more
        body.append(content)
        nav += [f'<a href="#{i}">{html.escape(t)}</a>' for i, t in toc]

    page = f"""<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kíp – thiết kế</title><style>{CSS}</style></head>
<body><div class="wrap"><nav aria-label="Mục lục"><div class="mark">Kíp</div>{''.join(nav)}</nav><main>
<div class="bar"><span>Giai đoạn</span><div class="seg"><button data-v="0" aria-pressed="true">Tất cả</button>{''.join(f'<button data-v="{n}" aria-pressed="false">{n}</button>' for n in range(1, 5))}</div></div>
<h1>Thiết kế Kíp</h1><p class="lead">Web chấm công, quản lý nhân viên và giao việc. Next.js, FastAPI, PostgreSQL, chạy trên Azure.</p>
<ul><li>Một website duy nhất. Quyền của tài khoản quyết định thấy màn nào.</li><li>Làm theo 4 giai đoạn. Giai đoạn 1 đủ để deploy lên Azure.</li><li>Quản lý chi nhánh chỉ thấy và sửa dữ liệu của chi nhánh mình.</li></ul>
<div class="links"><a href="#man-hinh">Xem các màn UI</a></div>
{''.join(body)}
</main></div><script>{JS}</script></body></html>"""
    (HERE / "thiet-ke-kip.html").write_text(page)
    print(f"thiet-ke-kip.html: {len(tables)} tables, {sum(len(t['cols']) for t in tables.values())} columns")


main()
