export const fleetPaths = {
  drones: '/staff/drones',
  newDrone: '/staff/drones/new',
  drone: (id: string, tab?: 'pin' | 'bao-tri' | 'lich-su') => `/staff/drones/${id}${tab ? `?muc=${tab}` : ''}`,
  editDrone: (id: string) => `/staff/drones/${id}/edit`,
  maintenanceList: '/staff/bao-tri',
  /** Mở phiếu, xem phiếu và ghi kết quả đều nằm ngay trong tab Bảo trì; không có drone thì chọn ở trong phiếu. */
  newMaintenance: (droneId = 'chon') => `/staff/bao-tri?mo=${droneId}`,
  maintenance: (ticket: string) => `/staff/bao-tri?phieu=${ticket}`,
  maintenanceResult: (ticket: string) => `/staff/bao-tri?ghi=${ticket}`,
  /** Cho người chỉ được xem drone, không có tab Bảo trì. */
  maintenanceView: (id: string, ticket: string) => `/staff/drones/${id}/bao-tri/${ticket}`,
  profiles: '/staff/uav-profiles',
  newProfile: '/staff/uav-profiles/new',
  profile: (id: string) => `/staff/uav-profiles/${id}`,
  editProfile: (id: string) => `/staff/uav-profiles/${id}/edit`,
  batteries: '/staff/pin',
  newBattery: '/staff/pin/moi',
  soh: (code = '') => `/staff/pin/cap-nhat-soh${code ? `?pin=${encodeURIComponent(code)}` : ''}`,
  battery: (code: string) => `/staff/pin/${encodeURIComponent(code)}`,
  editBattery: (code: string) => `/staff/pin/${encodeURIComponent(code)}/sua`,
}
