import { staffPaths } from '@/features/manager/paths'
import { openProposals, proposalTarget } from '@/features/manager/reports'
import type { TicketItem } from '@/features/requests/ticketItems'
import { fieldIcons, missionIcons } from '@/features/requests/ticketItems'
import type { RequestsData } from '@/features/requests/types'
import { awaitsOpinion, expertStep, expertTickets } from './expertTickets'

export type ExpertItem = Pick<TicketItem, 'code' | 'title' | 'icon' | 'step'>

/** Việc đang chờ Expert: phiếu cần ý kiến, rồi đề xuất sửa chính sách, rồi trường hợp chưa rà soát. */
export function expertItems(data: RequestsData, me: string): ExpertItem[] {
  const tickets = expertTickets(data, me)
    .filter((ticket) => awaitsOpinion(ticket, me))
    .map((ticket) => ({
      code: ticket.code,
      title: ticket.title,
      icon:
        'terms' in ticket
          ? ticket.terms.type
            ? missionIcons[ticket.terms.type]
            : 'assignment'
          : ticket.action
            ? fieldIcons[ticket.action]
            : 'crop_free',
      step: expertStep(ticket, me),
    }))
  const proposals = openProposals(data).map((item) => ({
    code: item.code,
    title: `Đề xuất sửa ${proposalTarget(item.review!)}`,
    icon: 'rule',
    step: {
      needsYou: true,
      title: item.review!.proposal,
      detail: '',
      cta: 'Xem đề xuất',
      to: staffPaths.override(item.code),
    },
  }))
  const cases = data.overrides.filter((item) => !item.review).length
  return [
    ...tickets,
    ...proposals,
    ...(cases
      ? [
          {
            code: 'Rà soát override',
            title: `${cases} trường hợp chưa có kết luận`,
            icon: 'fact_check',
            step: {
              needsYou: true,
              title: 'Cần kết luận của bạn',
              detail: '',
              cta: 'Rà soát',
              to: staffPaths.overrides,
            },
          },
        ]
      : []),
  ]
}
