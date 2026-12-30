import { ApiError } from "@/lib/api";

const MESSAGES: Record<string, string> = {
  network: "Không kết nối được. Kiểm tra mạng rồi thử lại.",
  wrong_credentials: "Email hoặc mật khẩu không đúng.",
  too_many_attempts: "Bạn đã nhập sai quá nhiều lần. Thử lại sau 15 phút.",
  invalid_input: "Có thông tin chưa đúng. Kiểm tra lại các ô bên trên.",
  forbidden: "Bạn không có quyền xem nơi làm việc này.",
  not_found: "Không tìm thấy dữ liệu này.",
  already_checked_in: "Bạn đã vào ca trước đó rồi.",
  already_checked_out: "Bạn đã tan ca trước đó rồi.",
  not_checked_in: "Bạn chưa vào ca nên chưa thể tan ca.",
  email_taken: "Email này đã có tài khoản. Hãy đăng nhập hoặc dùng email khác.",
};

export function errorMessage(error: ApiError): string {
  return MESSAGES[error.code] ?? "Hệ thống đang gặp lỗi. Thử lại sau ít phút.";
}
