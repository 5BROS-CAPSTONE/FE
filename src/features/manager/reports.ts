import { vnDate } from '@/features/requests/dates'
import type { Actor } from '@/features/requests/ticketRules'
import { requireText, RuleError } from '@/features/requests/ticketRules'
import type {
  DssDecision,
  MissionTicket,
  MissionType,
  OverrideCase,
  RequestsData,
  ReviewConclusion,
  TicketStatus,
} from '@/features/requests/types'
import type { DssGroup, DssPhase } from '@/mocks/dss'
import { experts } from '@/mocks/staff'
import { staffMissionTickets } from './common'
import { missionArea } from './planning'

export interface MissionFilter {
  type: MissionType | ''
  customerId: string
  fieldId: string
  operator: string
  droneId: string
  /** Khoảng ngày gửi phiếu, YYYY-MM-DD; rỗng là không giới hạn. */
  from: string
  to: string
}

const sentDay = (ticket: MissionTicket) => (ticket.submittedAt ? vnDate(new Date(ticket.submittedAt)) : '')

export function reportMissions(data: RequestsData, filter: MissionFilter) {
  return staffMissionTickets(data).filter(
    (ticket) =>
      (!filter.type || ticket.terms.type === filter.type) &&
      (!filter.customerId || ticket.customerId === filter.customerId) &&
      (!filter.fieldId || ticket.terms.fieldId === filter.fieldId) &&
      (!filter.operator || ticket.logs.some((log) => log.operator === filter.operator)) &&
      (!filter.droneId || ticket.logs.some((log) => log.droneId === filter.droneId)) &&
      (!filter.from || sentDay(ticket) >= filter.from) &&
      (!filter.to || sentDay(ticket) <= filter.to),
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

/** Mỗi con số trên báo cáo là một tập phiếu, để bấm vào xem được đúng danh sách. */
const reportSets = {
  total: () => true,
  completed: (ticket: MissionTicket) => ticket.logs.some((log) => log.status === 'COMPLETED'),
  aborted: (ticket: MissionTicket) => ticket.logs.some((log) => log.status === 'ABORTED'),
  cancelled: (ticket: MissionTicket) => ticket.status === 'CANCELLED' && !flownLogs(ticket).length,
  blocked: (ticket: MissionTicket) => ticket.logs.some((log) => log.checks?.some((check) => check.blocks.length)),
  area: (ticket: MissionTicket) => flownLogs(ticket).length > 0,
  incidents: hasIncident,
}
export type ReportSet = keyof typeof reportSets

export const inReportSet = (set: ReportSet, ticket: MissionTicket) => reportSets[set](ticket)

export function missionSummary(data: RequestsData, tickets: MissionTicket[]) {
  const count = (set: ReportSet) => tickets.filter(reportSets[set]).length
  const waits = tickets.filter(reportSets.completed).flatMap((ticket) => {
    if (!ticket.submittedAt) return []
    const [first] = flownLogs(ticket)
    return [(Date.parse(`${first.date}T${first.start}:00+07:00`) - Date.parse(ticket.submittedAt)) / dayMs]
  })
  return {
    total: tickets.length,
    completed: count('completed'),
    aborted: count('aborted'),
    cancelled: count('cancelled'),
    blocked: count('blocked'),
    incidents: count('incidents'),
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

const isOverride = (group: DssGroup) =>
  group.recommended === 'NO_FLY' ? group.flown : !group.flown || !!group.ignoredConditions

export interface DssFilter {
  type: MissionType | ''
  model: string
  phase: DssPhase | ''
  /** YYYY-MM-DD; rỗng là không giới hạn. */
  from: string
  to: string
}

export const phaseLabels: Record<DssPhase, string> = { PLAN: 'Lập kế hoạch', PREFLIGHT: 'Trước bay' }

export const dssInRange = (all: DssGroup[], filter: DssFilter, now: Date) =>
  all.filter((group) => {
    const day = vnDate(now, -group.daysAgo)
    return (
      (!filter.type || group.type === filter.type) &&
      (!filter.model || group.model === filter.model) &&
      (!filter.phase || group.phase === filter.phase) &&
      (!filter.from || day >= filter.from) &&
      (!filter.to || day <= filter.to)
    )
  })

/** Các hướng làm khác khuyến nghị; luật cứng thì không làm khác được. */
const overrideDirections: { recommended: DssDecision; decided: string; test: (group: DssGroup) => boolean }[] = [
  { recommended: 'FLY', decided: 'Không cho bay', test: (group) => !group.flown },
  { recommended: 'DEGRADED', decided: 'Bay thường, bỏ điều kiện', test: (group) => !!group.ignoredConditions },
  { recommended: 'DEGRADED', decided: 'Không cho bay', test: (group) => !group.flown },
  { recommended: 'NO_FLY', decided: 'Vẫn cho bay', test: (group) => group.flown },
]

export function dssReport(groups: DssGroup[]) {
  const sum = (test: (group: DssGroup) => boolean) =>
    groups.filter(test).reduce((total, group) => total + group.count, 0)
  const outcome = (stop: boolean, value: DssGroup['outcome']) =>
    sum((group) => (group.recommended === 'NO_FLY') === stop && group.outcome === value)
  return {
    total: sum(() => true),
    overrides: sum(isOverride),
    noFly: sum((group) => group.recommended === 'NO_FLY'),
    hardRule: sum((group) => !!group.hardRule),
    unlabelled: sum((group) => !group.outcome),
    decisions: dssDecisions.map((decision) => {
      const same = groups.filter((group) => group.recommended === decision)
      const count = same.reduce((total, group) => total + group.count, 0)
      return {
        decision,
        count,
        overridden: sum((group) => group.recommended === decision && isOverride(group)),
        confidence: count ? same.reduce((total, group) => total + group.confidence * group.count, 0) / count : null,
      }
    }),
    directions: overrideDirections.map(({ recommended, decided, test }) => ({
      recommended,
      decided,
      count: sum((group) => group.recommended === recommended && test(group)),
    })),
    /** Khuyến nghị so với thực tế; chỉ tính lượt đã có nhãn. */
    matrix: {
      fly: { good: outcome(false, 'GOOD'), bad: outcome(false, 'BAD') },
      stop: { good: outcome(true, 'GOOD'), bad: outcome(true, 'BAD') },
    },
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
  /** Bộ ngưỡng liên quan thêm khi nghi luật; nghi ngưỡng thì luôn là bộ đã dùng. */
  threshold?: string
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
    rule: suggest && item.rules.some((rule) => rule.code === input.rule) ? input.rule : '',
    threshold:
      conclusion === 'THRESHOLD_ISSUE' || (suggest && input.threshold === item.threshold.code)
        ? item.threshold.code
        : '',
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

/** Chính sách cần sửa trước: theo đúng kết luận nghi luật hay nghi ngưỡng. */
export const proposalTarget = (review: NonNullable<OverrideCase['review']>) =>
  review.conclusion === 'RULE_ISSUE' ? review.rule : review.threshold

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
