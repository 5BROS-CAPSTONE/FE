export const authMode = import.meta.env.VITE_AUTH_MODE === 'api' ? 'api' : 'demo'
const baseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/$/, '')

export class ApiError extends Error {
  status: number
  /** Mã lỗi của máy chủ, khi có. */
  code?: string
  constructor(message: string, status: number, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** Đổi access token đã hết hạn lấy token mới; null khi phiên không gia hạn được nữa. */
type SessionRefresher = (staleToken: string) => Promise<string | null>
let sessionRefresher: SessionRefresher | null = null

/** AuthProvider đăng ký cách gia hạn phiên, để mọi lời gọi API tự thử lại một lần khi access token hết hạn. */
export function registerSessionRefresher(refresher: SessionRefresher) {
  sessionRefresher = refresher
  return () => {
    if (sessionRefresher === refresher) sessionRefresher = null
  }
}

const errorMessages: Record<string, string> = {
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không chính xác.',
  ACCOUNT_DISABLED: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
  TOO_MANY_LOGIN_ATTEMPTS: 'Bạn đã nhập sai quá nhiều lần. Hãy đợi một lúc rồi thử lại, hoặc nhờ quản trị viên hỗ trợ.',
  REFRESH_TOKEN_INVALID: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  SELF_LOCK_NOT_ALLOWED: 'Bạn không thể tự khóa tài khoản đang đăng nhập.',
  CURRENT_PASSWORD_INCORRECT: 'Mật khẩu hiện tại không đúng.',
  DRONE_BATTERIES_INCOMPLETE: 'Drone chưa đủ pin đang hoạt động và đúng dòng UAV Profile.',
  DRONE_SERIAL_EXISTS: 'Serial drone đã tồn tại.',
  BATTERY_SERIAL_EXISTS: 'Mã pin đã tồn tại.',
  BATTERY_PROFILE_MISMATCH: 'Pin không thuộc dòng UAV Profile của drone.',
  UAV_PROFILE_IN_USE: 'Còn drone đang dùng UAV Profile này.',
  UAV_PROFILE_EXISTS: 'Hãng và model đã có trong danh sách.',
  MAINTENANCE_OPEN: 'Drone đang có phiếu bảo trì mở.',
  VERSION_CONFLICT: 'Dữ liệu vừa được người khác sửa. Hãy tải lại rồi thử lại.',
  MAINTENANCE_MESSAGE_REQUIRED: 'Nhập nội dung thông báo bảo trì.',
  MISSION_TYPE_CODE_EXISTS: 'Mã loại nhiệm vụ này đã có. Hãy đặt mã khác.',
  MISSION_TYPE_NOT_FOUND: 'Không tìm thấy loại nhiệm vụ. Hãy tải lại trang.',
  ACCESS_DENIED: 'Bạn không có quyền thực hiện thao tác này.',
  CANCELLATION_PENDING: 'Khách đang xin hủy phiếu này. Cần quyết định yêu cầu hủy trước.',
  FLIGHT_IN_PROGRESS: 'Còn chuyến đang bay. Hãy chờ chuyến kết thúc rồi hủy phiếu.',
  MISSION_DATE_IN_PAST:
    'Ngày hoặc khung giờ này không còn nhận đặt. Ca sáng hôm nay chỉ nhận trước 07:30, ca chiều trước 14:00.',
  TICKET_NOT_RESPONSIBLE: 'Chỉ Manager đã tiếp nhận được thu hồi về mình.',
  INVALID_TIME_SLOT: 'Chọn một ngày và một khung giờ: 06:00–11:00 hoặc 13:00–18:00.',
  WEATHER_UNAVAILABLE: 'Dịch vụ thời tiết đang không trả lời. Hãy thử lại sau ít phút.',
  FIELD_LOCATION_MISSING: 'Cánh đồng này chưa có vị trí trên bản đồ nên chưa xem được thời tiết.',
  INVALID_WEATHER_RANGE: 'Khoảng ngày không hợp lệ. Hãy chọn lại.',
  EMAIL_ALREADY_EXISTS: 'Email này đã được cấp cho một tài khoản khác.',
  USER_NOT_FOUND: 'Không tìm thấy tài khoản. Có thể ai đó vừa xoá hoặc đổi email.',
  LAST_ADMIN_REQUIRED: 'Hệ thống phải còn ít nhất một Quản trị viên đang hoạt động.',
  ACCOUNT_ROLES_REQUIRED: 'Tài khoản phải có một vai trò mới kích hoạt được.',
  ACTIVATION_TOKEN_INVALID: 'Link không hợp lệ hoặc đã được dùng. Hãy nhờ quản trị viên gửi link mới.',
  ACTIVATION_TOKEN_EXPIRED: 'Link đã hết hạn. Hãy nhờ quản trị viên gửi link mới.',
  CUSTOMER_PASSWORD_BY_LINK: 'Khách hàng tự đặt mật khẩu qua link. Hãy tạo link mới cho khách.',
  NOT_A_CUSTOMER: 'Tài khoản này không phải khách hàng.',
  TICKET_NOT_FOUND: 'Không tìm thấy phiếu này, hoặc bạn không được xem.',
  TICKET_STATE_CONFLICT: 'Phiếu đã đổi trạng thái nên không làm được thao tác này nữa.',
  TICKET_ACCESS_DENIED: 'Phiếu này không chờ bạn xử lý.',
  TICKET_NOT_ASSIGNED: 'Phiếu này đang do người khác xử lý.',
  TICKET_NOT_OWNED: 'Chỉ khách hàng sở hữu phiếu mới làm được thao tác này.',
  INVALID_TICKET_REQUIREMENTS: 'Nội dung phiếu còn thiếu hoặc chưa hợp lệ. Hãy kiểm tra lại các ô đã nhập.',
  REQUEST_ID_USED: 'Yêu cầu này đã được gửi. Hãy tải lại trang rồi thử lại.',
  LAND_DOCUMENT_REQUIRED: 'Vui lòng đính kèm giấy tờ đất.',
  PDF_TOO_LARGE: 'File PDF vượt dung lượng cho phép.',
  INVALID_DOCUMENT_FILE: 'File không hợp lệ. Chỉ nhận PDF, JPG hoặc PNG, tối đa 10 file mỗi phiếu.',
  TICKET_ATTACHMENT_NOT_FOUND: 'Không tìm thấy file này. Hãy tải lại trang.',
  ATTACHMENT_STORAGE_UNAVAILABLE: 'Nơi lưu file đang không trả lời. Hãy thử lại sau ít phút.',
  FLIGHT_NOT_FINISHED: 'Còn chuyến bay chưa kết thúc. Hãy chờ bay xong hoặc hủy chuyến đó trước.',
  FIELD_NOT_FOUND: 'Không tìm thấy cánh đồng này.',
  FIELD_INACTIVE: 'Cánh đồng này đã ngưng sử dụng.',
  AREA_REQUIRED: 'Cần nhập diện tích hoặc ranh giới cánh đồng.',
  REASON_OR_TICKET_REQUIRED: 'Hãy nhập lý do thay đổi.',
  CUSTOMER_NOT_FOUND: 'Không tìm thấy khách hàng này.',
  NOTIFICATION_NOT_FOUND: 'Không tìm thấy thông báo này.',
  PERMISSION_LOCKED: 'Có quyền không được đổi cho vai trò này. Hãy tải lại trang.',
  PERMISSION_DEPENDENCY: 'Có quyền cần kèm quyền xem. Hãy tải lại trang rồi chọn lại.',
  NO_CHANGES: 'Chưa có thay đổi nào để lưu.',
  CUSTOMER_ROLE_LOCKED: 'Không đổi được giữa vai trò khách hàng và nhân viên. Hãy tạo tài khoản mới.',
}

export interface ApiOptions extends RequestInit {
  /** Mặc định 12 giây; tải file lên hoặc xuống thì cần lâu hơn. */
  timeoutMs?: number
  /** `blob` để nhận nguyên file thay vì JSON. */
  as?: 'json' | 'blob'
}

export async function apiRequest<T>(path: string, token?: string, options: ApiOptions = {}): Promise<T> {
  try {
    return await send<T>(path, token, options)
  } catch (error) {
    if (!token || !(error instanceof ApiError) || error.status !== 401) throw error
    const renewed = await sessionRefresher?.(token)
    if (renewed) return send<T>(path, renewed, options)
    window.dispatchEvent(new CustomEvent('smartdronehub:unauthorized', { detail: token }))
    throw error
  }
}

async function send<T>(
  path: string,
  token: string | undefined,
  { timeoutMs = 12000, as = 'json', ...options }: ApiOptions,
): Promise<T> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      signal: options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal,
      credentials: 'omit',
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    })
    if (!response.ok) {
      const problem = (await response.json().catch(() => ({}))) as {
        code?: string
        detail?: string
        errors?: { row?: number; serial?: string; code?: string }[]
      }
      const rows = Array.isArray(problem?.errors)
        ? problem.errors
            .filter((item) => item?.row != null)
            .map((item) => 'Dòng ' + item.row + ' (' + (item.serial ?? '') + '): ' + item.code)
            .join('. ')
        : ''
      throw new ApiError(
        rows ||
          errorMessages[problem?.code ?? ''] ||
          (response.status === 401
            ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
            : problem?.detail || 'Không thể thực hiện yêu cầu. Vui lòng thử lại.'),
        response.status,
        problem?.code,
      )
    }
    if (response.status === 204) return undefined as T
    return (await (as === 'blob' ? response.blob() : response.json())) as T
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new Error('Không thể kết nối máy chủ. Kiểm tra BE, địa chỉ API và cấu hình CORS rồi thử lại.')
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * Đọc luồng sự kiện (SSE) cho tới khi máy chủ đóng. Dùng fetch chứ không dùng EventSource, vì EventSource không gửi
 * được header Authorization và để token trên đường dẫn thì token lọt vào nhật ký truy cập.
 */
export async function openEventStream(
  path: string,
  token: string,
  signal: AbortSignal,
  onData: () => void,
  onEvent: (name: string) => void,
): Promise<void> {
  const response = await fetch(`${baseUrl}${path}`, {
    signal,
    credentials: 'omit',
    cache: 'no-store',
    headers: { Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
  })
  if (!response.ok || !response.body) throw new ApiError('Không nghe được máy chủ.', response.status)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    onData()
    const lines = (rest + decoder.decode(value, { stream: true })).split(/\r?\n/)
    rest = lines.pop() ?? ''
    for (const line of lines) if (line.startsWith('event:')) onEvent(line.slice('event:'.length).trim())
  }
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Đã xảy ra lỗi. Vui lòng thử lại.'
