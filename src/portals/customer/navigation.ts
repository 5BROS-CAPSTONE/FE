import type { NavLeaf } from '@/app/navigation'
export const customerNavigation: NavLeaf[] = [
  { to: '/customer', label: 'Tổng quan', icon: 'space_dashboard', exact: true },
  { to: '/customer/quan-ly-phieu', label: 'Phiếu nhiệm vụ', icon: 'assignment' },
  { to: '/customer/phieu-canh-dong', label: 'Phiếu cánh đồng', icon: 'edit_location_alt' },
  { to: '/customer/khu-vuc-canh-tac', label: 'Cánh đồng của tôi', icon: 'crop_free' },
  { to: '/customer/thoi-tiet', label: 'Thời tiết', icon: 'partly_cloudy_day' },
  { to: '/customer/ho-so', label: 'Hồ sơ của tôi', icon: 'account_circle' },
]
