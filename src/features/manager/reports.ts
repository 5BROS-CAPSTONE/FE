import { vnDate } from '@/features/requests/dates'
import type { Actor } from '@/features/requests/ticketRules'
import { requireText, RuleError } from '@/features/requests/ticketRules'
import type {
  DssDecision,
  FlightStatus,
  MissionTicket,
  MissionType,
  RequestsData,
  ReviewConclusion,
  TicketStatus,
} from '@/features/requests/types'
import type { DssGroup } from '@/mocks/dss'
import { experts } from '@/mocks/staff'
import { staffMissionTickets } from './common'
import { missionArea } from './planning'

export interface MissionFilter {
  type: MissionType | ''
  customerId: string
  fieldId: string
  operator: string
  droneId: string
  /** Số ngày gần nhất theo ngày gửi phiếu; 0 là tất cả. */
  days: number
}

export function reportMissions(data: RequestsData, filter: MissionFilter, now: Date) {
  const from = filter.days ? vnDate(now, -filter.days) : ''
  return staffMissionTickets(data).filter(
    (ticket) =>
      (!filter.type || ticket.terms.type === filter.type) &&
      (!filter.customerId || ticket.customerId === filter.customerId) &&
      (!filter.fieldId || ticket.terms.fieldId === filter.fieldId) &&
      (!filter.operator || ticket.logs.some((log) => log.operator === filter.operator)) &&
      (!filter.droneId || ticket.logs.some((log) => log.droneId === filter.droneId)) &&
      (!from || (!!ticket.submittedAt && vnDate(new Date(ticket.submittedAt)) >= from)),
  )
}

const dayMs = 86_400_000

export const flownLogs = (ticket: MissionTicket) =>
  ticket.logs.filter((log) => log.status === 'COMPLETED' || log.status === 'ABORTED')

export const hasIncident = (ticket: MissionTicket) => ticket.logs.some((log) => !!log.incidents?.length)

/** Diện tích Operator ghi nhận; chuyến chưa có số liệu thì tính theo diện tích của phiếu. */
function flownArea(data: RequestsData, ticket: MissionTicket) {
  const logs = flownLogs(ticket)
  if (logs.some((log) => log.execution)) return logs.reduce((sum, log) => sum + (log.execution?.areaHa ?? 0), 0)
  return logs.some((log) => log.status === 'COMPLETED') ? missionArea(data, ticket) : 0
}

export function missionSummary(data: RequestsData, tickets: MissionTicket[]) {
  const logs = tickets.flatMap((ticket) => ticket.logs)
  const count = (status: FlightStatus) => logs.filter((log) => log.status === status).length
  const completed = tickets.filter((ticket) => ticket.logs.some((log) => log.status === 'COMPLETED'))
  const waits = completed
    .filter((ticket) => ticket.submittedAt)
    .map((ticket) => {
      const first = ticket.logs.filter((log) => log.status === 'COMPLETED' || log.status === 'ABORTED')[0]
      return (Date.parse(`${first.date}T${first.start}:00+07:00`) - Date.parse(ticket.submittedAt!)) / dayMs
    })
  return {
    total: tickets.length,
    completedFlights: count('COMPLETED'),
    abortedFlights: count('ABORTED'),
    flights: count('COMPLETED') + count('ABORTED'),
    incidents: tickets.filter(hasIncident).length,
    cancelled: tickets.filter((ticket) => ticket.status === 'CANCELLED').length,
    area: tickets.reduce((sum, ticket) => sum + flownArea(data, ticket), 0),
    waitDays: waits.length ? waits.reduce((sum, days) => sum + days, 0) / waits.length : null,
  }
}

export const countByStatus = (tickets: MissionTicket[], statuses: TicketStatus[]) =>
  statuses.map((status) => ({ status, count: tickets.filter((ticket) => ticket.status === status).length }))

/** Số phiếu gửi trong từng tuần, tuần cuối kết thúc hôm nay. */
export function weeklyMissions(tickets: MissionTicket[], now: Date, weeks = 6) {
  return Array.from({ length: weeks }, (_, index) => {
    const back = (weeks - 1 - index) * 7
    const from = vnDate(now, -back - 6)
    const to = vnDate(now, -back)
    const count = tickets.filter((ticket) => {
      const day = ticket.submittedAt ? vnDate(new Date(ticket.submittedAt)) : ''
      return day >= from && day <= to
    }).length
    return { from, to, count }
  })
}

export const percent = (part: number, total: number) =>
  total ? `${((part / total) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '—'

/* ---- Quyết định DSS ---- */

export const dssLabels: Record<DssDecision, string> = {
  FLY: 'Có thể bay',
  DEGRADED: 'Bay có điều kiện',
  NO_FLY: 'Không bay',
}
export const dssDecisions = Object.keys(dssLabels) as DssDecision[]

/** Manager làm khác khuyến nghị theo hướng nào. */
export const overrideWays: Record<DssDecision, string> = {
  FLY: 'Không cho bay',
  DEGRADED: 'Bay thường hoặc không bay',
  NO_FLY: 'Vẫn cho bay',
}

const isOverride = (group: DssGroup) =>
  group.recommended === 'NO_FLY' ? group.flown : !group.flown || !!group.ignoredConditions

export function dssReport(all: DssGroup[], type: MissionType | '') {
  const groups = all.filter((group) => !type || group.type === type)
  const sum = (test: (group: DssGroup) => boolean) =>
    groups.filter(test).reduce((total, group) => total + group.count, 0)
  const noFly = sum((group) => group.recommended === 'NO_FLY')
  return {
    total: sum(() => true),
    overrides: sum(isOverride),
    noFly,
    hardRule: sum((group) => !!group.hardRule),
    missedRisk: sum((group) => group.recommended !== 'NO_FLY' && group.outcome === 'BAD'),
    unlabelled: sum((group) => group.flown && !group.outcome),
    decisions: dssDecisions.map((decision) => ({
      decision,
      count: sum((group) => group.recommended === decision),
      overridden: sum((group) => group.recommended === decision && isOverride(group)),
      good: sum((group) => group.recommended === decision && group.outcome === 'GOOD'),
      bad: sum((group) => group.recommended === decision && group.outcome === 'BAD'),
    })),
  }
}

/* ---- Rà soát override ---- */

export const conclusionLabels: Record<ReviewConclusion, string> = {
  REASONABLE: 'Hợp lý',
  RULE_ISSUE: 'Nghi luật chưa đúng',
  THRESHOLD_ISSUE: 'Nghi ngưỡng chưa đúng',
  OPERATOR_ISSUE: 'Lỗi người vận hành',
}
export const needsProposal = (conclusion: ReviewConclusion | null) =>
  conclusion === 'RULE_ISSUE' || conclusion === 'THRESHOLD_ISSUE'

export interface ReviewInput {
  conclusion: ReviewConclusion | null
  note: string
  rule: string
  proposal: string
}

export function reviewOverride(data: RequestsData, actor: Actor, code: string, input: ReviewInput) {
  const item = data.overrides.find((entry) => entry.code === code)
  if (!item) throw new RuleError('Không tìm thấy trường hợp này.')
  if (item.review) throw new RuleError('Trường hợp này đã được rà soát.')
  if (!input.conclusion) throw new RuleError('Vui lòng chọn kết luận')
  const suggest = needsProposal(input.conclusion)
  const { conclusion } = input
  if (conclusion === 'RULE_ISSUE' && !item.rules.some((rule) => rule.code === input.rule))
    throw new RuleError('Vui lòng chọn luật liên quan')
  item.review = {
    conclusion,
    note: requireText(input.note, 'Vui lòng nhập ghi chú rà soát'),
    rule: conclusion === 'RULE_ISSUE' ? input.rule : '',
    threshold: conclusion === 'THRESHOLD_ISSUE' ? item.threshold.code : '',
    proposal: suggest ? requireText(input.proposal, 'Vui lòng nhập nội dung đề xuất') : '',
    actor: actor.name,
    at: actor.now,
  }
  if (suggest)
    for (const staff of experts) notifyReview(data, actor, code, staff, `${actor.name} đề xuất sửa chính sách.`)
}

function notifyReview(data: RequestsData, actor: Actor, code: string, staff: string, text: string) {
  if (staff === actor.name) return
  data.notifications.unshift({
    id: `TB-${code}-${actor.now}-${data.notifications.length}`,
    customerId: '',
    staff,
    kind: 'override',
    code,
    text,
    at: actor.now,
    read: false,
  })
}

/** Đề xuất sửa luật hoặc ngưỡng mà Expert chưa trả lời. */
export const openProposals = (data: RequestsData) =>
  data.overrides.filter((item) => item.review?.proposal && !item.review.handled)

/** Expert trả lời đề xuất: đã sửa chính sách, hoặc giữ nguyên kèm lý do. */
export function answerProposal(data: RequestsData, actor: Actor, code: string, changed: boolean, note: string) {
  const review = openProposals(data).find((item) => item.code === code)?.review
  if (!review) throw new RuleError('Đề xuất này đã được trả lời.')
  review.handled = {
    changed,
    note: requireText(note, 'Vui lòng nhập lý do giữ nguyên'),
    actor: actor.name,
    at: actor.now,
  }
  const answer = changed ? 'đã sửa chính sách theo đề xuất của bạn' : 'giữ nguyên chính sách'
  notifyReview(data, actor, code, review.actor, `${actor.name} ${answer}.`)
}
