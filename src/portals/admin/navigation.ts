import type { NavItem } from '@/app/navigation'
export const adminNavigation: NavItem[] = [
  { to: '/admin', label: 'Tổng quan', icon: 'space_dashboard', exact: true },
  {
    label: 'Người dùng',
    icon: 'manage_accounts',
    children: [
      { to: '/admin/tai-khoan', label: 'Tài khoản', icon: 'group' },
      { to: '/admin/vai-tro', label: 'Vai trò và quyền', icon: 'verified_user' },
      { to: '/admin/nhat-ky', label: 'Nhật ký hoạt động', icon: 'history' },
    ],
  },
  {
    label: 'Cấu hình',
    icon: 'tune',
    children: [
      { to: '/admin/he-thong', label: 'Cấu hình hệ thống', icon: 'settings_applications' },
      { to: '/admin/loai-nhiem-vu', label: 'Loại nhiệm vụ', icon: 'category' },
      { to: '/admin/thiet-lap', label: 'Thiết lập vận hành', icon: 'settings' },
    ],
  },
  {
    label: 'DSS',
    icon: 'psychology',
    children: [{ to: '/admin/model', label: 'Danh mục model', icon: 'model_training' }],
  },
  { to: '/admin/ho-so', label: 'Hồ sơ của tôi', icon: 'person' },
]
