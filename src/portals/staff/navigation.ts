import type { NavItem } from '@/app/navigation'
export const staffNavigation: NavItem[] = [
  { to: '/staff', label: 'Tổng quan', icon: 'space_dashboard', exact: true },
  {
    label: 'Phiếu',
    icon: 'description',
    children: [
      { to: '/staff/quan-ly-phieu', label: 'Phiếu nhiệm vụ', roles: ['MANAGER'] },
      { to: '/staff/phieu-canh-dong', label: 'Phiếu cánh đồng', roles: ['MANAGER'] },
    ],
  },
  { to: '/staff/chuyen-bay', label: 'Chuyến bay của tôi', icon: 'flight_takeoff', roles: ['OPERATOR'] },
  { to: '/staff/nhiem-vu', label: 'Phiếu được giao', icon: 'assignment', roles: ['EXPERT'] },
  {
    label: 'Chính sách an toàn',
    icon: 'shield',
    children: [
      { to: '/staff/luat-an-toan', label: 'Luật an toàn', roles: ['EXPERT'] },
      { to: '/staff/bo-nguong', label: 'Bộ ngưỡng quyết định', roles: ['EXPERT'] },
      { to: '/staff/bay-co-dieu-kien', label: 'Hành động có điều kiện', roles: ['EXPERT'] },
    ],
  },
  {
    label: 'Kế hoạch bay',
    icon: 'calendar_month',
    children: [
      { to: '/staff/lap-ke-hoach', label: 'Lập kế hoạch', roles: ['MANAGER'] },
      { to: '/staff/log-bay', label: 'Log bay', roles: ['MANAGER'] },
    ],
  },
  {
    to: '/staff/danh-gia-kha-thi',
    label: 'Đánh giá khả thi',
    icon: 'psychology',
    tag: 'DSS',
    roles: ['MANAGER', 'EXPERT'],
  },
  { to: '/staff/loai-nhiem-vu', label: 'Loại nhiệm vụ', icon: 'category', permission: 'mission-type:read' },
  { to: '/staff/thiet-lap', label: 'Thiết lập vận hành', icon: 'settings', permission: 'operating-config:read' },
  { to: '/staff/khu-vuc-canh-tac', label: 'Cánh đồng', icon: 'crop_free', permission: 'area:read' },
  {
    label: 'Đội drone',
    icon: 'flight',
    children: [
      { to: '/staff/uav-profiles', label: 'UAV Profile', permission: 'uav-profile:read' },
      { to: '/staff/drones', label: 'Danh sách drone', permission: 'drone:read' },
      { to: '/staff/bao-tri', label: 'Bảo trì', permission: 'drone:update' },
      { to: '/staff/tram-drone', label: 'Trạm drone', roles: ['MANAGER'] },
    ],
  },
  { to: '/staff/pin', label: 'Pin', icon: 'battery_charging_full', roles: ['TECHNICIAN'] },
  { to: '/staff/du-lieu-moi-truong', label: 'Dữ liệu môi trường', icon: 'thermostat', roles: ['EXPERT'] },
  {
    label: 'Báo cáo',
    icon: 'bar_chart',
    children: [
      { to: '/staff/bao-cao', label: 'Báo cáo vận hành', roles: ['MANAGER'] },
      { to: '/staff/quyet-dinh-dss', label: 'Quyết định DSS', roles: ['MANAGER'] },
      { to: '/staff/ra-soat-override', label: 'Rà soát override', roles: ['MANAGER', 'EXPERT'] },
    ],
  },
  { to: '/staff/nhat-ky', label: 'Nhật ký nghiệp vụ', icon: 'history', permission: 'audit:read-operations' },
  { to: '/staff/ho-so', label: 'Hồ sơ của tôi', icon: 'person' },
]
