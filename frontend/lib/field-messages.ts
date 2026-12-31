import type { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/messages";

const FIELDS = {
  full_name: "Nhập họ tên, tối đa 200 ký tự.",
  email: "Nhập email đúng dạng, ví dụ ten@congty.com.",
  phone: "Nhập số điện thoại từ 8 đến 20 ký tự, không có chữ.",
  date_of_birth: "Ngày sinh phải là một ngày đã qua.",
  gender: "Chọn giới tính.",
  id_number: "Nhập tối đa 200 ký tự.",
  address: "Nhập tối đa 200 ký tự.",
  branch_id: "Chọn chi nhánh.",
  job_title_id: "Chọn chức danh trong danh sách.",
  started_on: "Chọn ngày bắt đầu làm.",
  probation_ends_on: "Phải từ ngày bắt đầu làm trở đi.",
  contract_ends_on: "Phải từ ngày bắt đầu làm trở đi.",
  salary: "Nhập số tiền, ví dụ 8.000.000.",
  schedule_id: "Chọn lịch trong danh sách.",
  shifts: "Chọn ca trong danh sách.",
  effective_from: "Chọn từ hôm nay trở đi.",
  name: "Nhập tên, tối đa 200 ký tự.",
  days: "Chọn ít nhất một ngày trong tuần.",
  start_time: "Nhập giờ bắt đầu.",
  end_time: "Giờ kết thúc phải khác giờ bắt đầu, và với lịch tuần thì phải sau giờ bắt đầu.",
  break_start: "Nhập giờ nghỉ.",
  break_end: "Giờ nghỉ cần đủ hai đầu và nằm trong giờ làm.",
  break_minutes: "Nhập số phút, ngắn hơn cả ca.",
  password: "Mật khẩu cần từ 8 đến 128 ký tự.",
  password_again: "Hai mật khẩu chưa giống nhau.",
};

type FieldName = keyof typeof FIELDS;
export type FieldMessages = Partial<Record<FieldName, string>>;

const isKnown = (name: string): name is FieldName => name in FIELDS;

/** What to show next to each field the API refused. */
export function fieldMessages(error: ApiError): FieldMessages {
  const messages: FieldMessages = {};
  for (const [name, reason] of Object.entries(error.fields)) {
    if (!isKnown(name)) continue;
    // Other codes say more than the general rule of the field
    if (error.code !== "invalid_input") messages[name] = errorMessage(error);
    else messages[name] = reason === "same_password" ? "Chọn mật khẩu khác mật khẩu tạm." : FIELDS[name];
  }
  return messages;
}
