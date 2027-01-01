const root = '/staff'

export const staffPaths = {
  home: root,
  fieldTickets: `${root}/phieu-canh-dong`,
  newFieldTicket: `${root}/phieu-canh-dong/moi`,
  fieldTicket: (code: string) => `${root}/phieu-canh-dong/${code}`,
  editFieldTicket: (code: string) => `${root}/phieu-canh-dong/${code}/sua`,
  missionTickets: `${root}/quan-ly-phieu`,
  missionTicket: (code: string) => `${root}/quan-ly-phieu/${code}`,
  planning: `${root}/lap-ke-hoach`,
  plan: (code: string, editing?: number) =>
    `${root}/lap-ke-hoach/${code}${editing === undefined ? '' : `?chuyen=${editing}`}`,
  logs: `${root}/log-bay`,
  log: (code: string, number: number) => `${root}/log-bay/${code}/${number}`,
  fields: `${root}/khu-vuc-canh-tac`,
  /** Danh sách cánh đồng, mở sẵn một cánh đồng. */
  field: (id: string) => `${root}/khu-vuc-canh-tac?canhDong=${encodeURIComponent(id)}`,
  newField: (ticketCode?: string) => `${root}/khu-vuc-canh-tac/moi${ticketCode ? `?phieu=${ticketCode}` : ''}`,
  editField: (id: string, ticketCode?: string) =>
    `${root}/khu-vuc-canh-tac/${id}/sua${ticketCode ? `?phieu=${ticketCode}` : ''}`,
  reports: `${root}/bao-cao`,
  dssReport: `${root}/quyet-dinh-dss`,
  overrides: `${root}/ra-soat-override`,
  override: (code: string) => `${root}/ra-soat-override/${code}`,
}
