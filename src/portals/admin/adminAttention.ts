import type { NavCounts } from '@/app/navigation'
import type { AccountSummary } from './adminOverview'

export interface Attention {
  to: string
  text: string
  tone: 'danger' | 'warning' | 'info'
}

interface AdminConfig {
  /** Số loại nhiệm vụ đang dùng. */
  missionTypes: number
  /** Bản thiết lập vận hành đang áp dụng. */
  activeConfig?: number
  waitingReview: number
}

/** Mục "Cần chú ý" ở Tổng quan của Admin. */
export function adminAttention(
  accounts?: Pick<AccountSummary, 'activeAdmins' | 'pendingActivation' | 'disabled'>,
  config?: AdminConfig,
): Attention[] {
  return [
    accounts &&
      accounts.activeAdmins <= 1 && {
        to: '/admin/tai-khoan',
        tone: 'danger' as const,
        text:
          accounts.activeAdmins === 1
            ? 'Chỉ còn 1 quản trị viên đang hoạt động. Nên cấp thêm một người dự phòng.'
            : 'Không có quản trị viên nào đang hoạt động.',
      },
    accounts &&
      accounts.pendingActivation > 0 && {
        to: '/admin/tai-khoan',
        tone: 'warning' as const,
        text: `${accounts.pendingActivation} khách hàng chưa kích hoạt tài khoản.`,
      },
    accounts &&
      accounts.disabled > 0 && {
        to: '/admin/tai-khoan',
        tone: 'info' as const,
        text: `${accounts.disabled} tài khoản đang bị khóa.`,
      },
    config &&
      !config.activeConfig && {
        to: '/admin/thiet-lap',
        tone: 'warning' as const,
        text: 'Expert chưa nhập thiết lập vận hành.',
      },
    config &&
      !config.missionTypes && {
        to: '/admin/loai-nhiem-vu',
        tone: 'warning' as const,
        text: 'Chưa có loại nhiệm vụ đang dùng cho khách đặt.',
      },
    config &&
      config.waitingReview > 0 && {
        to: '/admin/model',
        tone: 'info' as const,
        text: `${config.waitingReview} cấu hình model đang chờ Expert rà soát.`,
      },
  ].filter((item) => !!item)
}

/** Số trên thanh bên: chỉ đếm việc Admin nên làm, bỏ các dòng chỉ để biết. */
export function adminCounts(items: Attention[]): NavCounts {
  const counts: NavCounts = {}
  for (const { to, tone } of items) if (tone !== 'info') counts[to] = (counts[to] ?? 0) + 1
  return counts
}
