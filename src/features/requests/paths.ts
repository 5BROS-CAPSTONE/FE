import type { FieldAction } from './types'

const root = '/customer'

export const requestPaths = {
  home: root,
  fields: `${root}/khu-vuc-canh-tac`,
  fieldTickets: `${root}/phieu-canh-dong`,
  newFieldTicket: (action?: FieldAction, fieldId?: string) => {
    const query = new URLSearchParams({
      ...(action ? { hanhDong: action } : {}),
      ...(fieldId ? { canhDong: fieldId } : {}),
    }).toString()
    return `${root}/phieu-canh-dong/moi${query ? `?${query}` : ''}`
  },
  fieldTicket: (code: string) => `${root}/phieu-canh-dong/${code}`,
  editFieldTicket: (code: string) => `${root}/phieu-canh-dong/${code}/sua`,
  missionTickets: `${root}/quan-ly-phieu`,
  newMissionTicket: (fieldId?: string) => `${root}/quan-ly-phieu/moi${fieldId ? `?canhDong=${fieldId}` : ''}`,
  missionTicket: (code: string) => `${root}/quan-ly-phieu/${code}`,
  editMissionTicket: (code: string) => `${root}/quan-ly-phieu/${code}/sua`,
  missionChange: (code: string) => `${root}/quan-ly-phieu/${code}/thay-doi`,
}
