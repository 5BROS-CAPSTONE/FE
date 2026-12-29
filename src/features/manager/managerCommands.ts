import {
  fieldBody,
  missionBody,
  boundaryOf,
  numberOf,
  recordOf,
  serverField,
  ticketAction,
  ticketComment,
  write,
} from '@/features/requests/ticketClient'
import type { TicketClient, TicketCommand } from '@/features/requests/ticketClient'
import type { Actor } from '@/features/requests/ticketRules'
import { RuleError } from '@/features/requests/ticketRules'
import type { FieldTicketInput, RequestsData } from '@/features/requests/types'
import { resultLevels, type ResultLevel } from './common'
import * as fields from './fieldRules'
import * as handing from './handOver'
import * as missions from './missionRules'

/* Thao tác của Manager trên phiếu và cánh đồng. */

const outcomes: Record<ResultLevel, string> = {
  'Hoàn tất': 'COMPLETED',
  'Hoàn tất một phần': 'PARTIALLY_COMPLETED',
  'Dừng xử lý': 'NOT_COMPLETED',
}

type Rule<Args extends unknown[]> = (draft: RequestsData, actor: Actor, code: string, ...args: Args) => unknown

/** Thao tác gửi thẳng lên `/actions` của phiếu. */
const action =
  <Args extends unknown[]>(rule: Rule<Args>, name: string, body: (...args: Args) => object = () => ({})) =>
  (code: string, ...args: Args): TicketCommand<void> => ({
    demo: (draft, actor) => void rule(draft, actor, code, ...args),
    send: (client) => ticketAction(client, code, name, body(...args)),
  })
const withReason = (reason: string) => ({ reason: reason.trim() })
const withContent = (content: string) => ({ content: content.trim() })

export const reviewMission = action(missions.reviewMission, 'START_REVIEW')
export const acceptMission = action(missions.acceptMission, 'ACCEPT')
export const rejectMission = action(missions.rejectMission, 'REJECT', withReason)
export const askMission = action(missions.askMission, 'REQUEST_INFORMATION', withContent)
export const restartMission = action(missions.restartMission, 'START_REWORK')
export const cancelMission = action(missions.cancelMission, 'CANCEL', withReason)
export const reviewField = action(fields.reviewFieldTicket, 'START_REVIEW')
export const acceptField = action(fields.acceptFieldTicket, 'ACCEPT')
export const rejectField = action(fields.rejectFieldTicket, 'REJECT', withReason)
export const askField = action(fields.askFieldInfo, 'REQUEST_INFORMATION', withContent)
export const restartField = action(fields.restartFieldTicket, 'START_REWORK')
export const cancelField = action(fields.cancelFieldTicket, 'CANCEL', withReason)

const resolution = (text: string, level: ResultLevel, reason: string) => ({
  content: text.trim(),
  outcome: outcomes[level],
  reason: level === resultLevels[0] ? null : reason.trim(),
})
export const resolveMission = action(missions.resolveMission, 'RESOLVE', resolution)
export const resolveField = action(
  (draft, actor, code, text: string, level: ResultLevel, reason: string) =>
    fields.resolveFieldTicket(draft, actor, code, level, text, reason),
  'RESOLVE',
  resolution,
)

const commenting =
  (rule: Rule<[string, boolean]>) =>
  (code: string, text: string, internal: boolean): TicketCommand<void> => ({
    demo: (draft, actor) => void rule(draft, actor, code, text, internal),
    send: (client) => ticketComment(client, code, text, internal),
  })
export const commentMission = commenting(missions.commentMission)
export const commentField = commenting(fields.commentAsManager)

export const handOver = (code: string, recipient: string, note: string): TicketCommand<void> => ({
  demo: (draft, actor) => handing.handOver(draft, actor, code, recipient, note),
  send: (client) =>
    ticketAction(client, code, 'ASSIGN', {
      recipientId: client.data.staff?.find((person) => person.name === recipient)?.id,
      content: note.trim() || null,
    }),
})

export const recall = (code: string, reason: string): TicketCommand<void> => ({
  demo: (draft, actor) => handing.recall(draft, actor, code, reason),
  send: (client) => ticketAction(client, code, 'RECALL', { ...withReason(reason), requestId: crypto.randomUUID() }),
})

export const proposeMission = (code: string, proposal: missions.MissionProposal): TicketCommand<void> => ({
  demo: (draft, actor) => missions.proposeMission(draft, actor, code, proposal),
  send: (client) => {
    // Lấy đúng nội dung luật vừa dựng, để bản gửi đi giống hệt bản Manager thấy.
    const draft = structuredClone(client.data)
    missions.proposeMission(draft, { customerId: '', name: client.me, now: new Date().toISOString() }, code, proposal)
    const change = draft.missionTickets.find((ticket) => ticket.code === code)?.changes.at(-1)
    if (!change) throw new RuleError('Không dựng được đề xuất. Hãy tải lại trang.')
    const area = draft.fields.find((field) => field.id === change.terms.fieldId)?.areaHa ?? 0
    const applied = recordOf(client, code).detail?.revisions.find((item) => item.status === 'APPLIED')?.requirements
    return ticketAction(client, code, 'PROPOSE_CHANGE', {
      reason: change.reason,
      mission: missionBody(change.terms, area, applied?.parameters ?? {}),
    })
  },
})

// Khi Manager đổi ranh giới hoặc diện tích, gửi luôn dữ liệu khách sẽ xem và xác nhận.
export const askFieldConfirm = (code: string, text: string, input?: FieldTicketInput): TicketCommand<void> => ({
  demo: (draft, actor) => fields.askFieldConfirm(draft, actor, code, text),
  send: (client) => {
    const field = recordOf(client, code).detail?.field
    if (!field?.action) throw new RuleError('Không đọc được nội dung phiếu. Hãy tải lại trang.')
    return ticketAction(client, code, 'PROPOSE_CHANGE', {
      reason: text.trim(),
      field: input
        ? fieldBody(input, client.snapshot.fields.find((item) => item.field.id === input.fieldId)?.field)
        : { action: field.action, targetFieldId: field.targetFieldId },
    })
  },
})

export const decideCancel = (code: string, approve: boolean, response: string): TicketCommand<void> => ({
  demo: (draft, actor) => missions.decideMissionCancel(draft, actor, code, approve, response),
  send: async (client) => {
    const { summary, cancellations } = recordOf(client, code)
    const pending = cancellations?.find((item) => item.status === 'PENDING')
    if (!pending) throw new RuleError('Yêu cầu hủy này không còn chờ quyết định. Hãy tải lại trang.')
    await write(client, `/tickets/${summary.id}/cancellation-requests/${pending.id}/decision`, {
      version: summary.version,
      approve,
      reason: response.trim() || null,
    })
  },
})

/** Thực hiện đúng đề xuất của khách trên cánh đồng. Chỉ có khi nối máy chủ; bản demo mở form cánh đồng. */
export const performField = (code: string): TicketCommand<void> => ({
  demo: (draft, actor) => {
    const ticket = draft.fieldTickets.find((item) => item.code === code)
    if (!ticket || !fields.managerFieldActions(ticket, actor.name).perform)
      throw new RuleError('Phiếu đã đổi trạng thái hoặc đang do người khác xử lý.')
  },
  send: async (client) => {
    const { summary, detail } = recordOf(client, code)
    await write(client, `/tickets/${summary.id}/field-execution`, {
      version: summary.version,
      fieldVersion: detail?.currentField?.version ?? null,
    })
  },
})

/** Máy chủ nhận căn cứ là một câu lý do, nên mã phiếu đi kèm trong câu đó. */
const basisText = ({ ticketCode, reason }: fields.ChangeBasis) =>
  [ticketCode && `Theo phiếu ${ticketCode}`, reason.trim()].filter(Boolean).join('. ')

async function updateField(client: TicketClient, id: string, input: fields.FieldInput, reason: string) {
  const { proposal } = input
  const { field } = serverField(client, id)
  const shown = client.data.fields.find((item) => item.id === id)
  const byArea = proposal.areaMode === 'AREA'
  const area = numberOf(proposal.areaHa)
  const areaChanged = byArea && (!!field.boundary || area !== shown?.areaHa)
  const changed = !byArea && JSON.stringify(proposal.polygon) !== JSON.stringify(shown?.polygon)
  await write(
    client,
    `/fields/${id}`,
    {
      version: field.version,
      name: proposal.name.trim(),
      address: proposal.address.trim(),
      description: input.description.trim() || null,
      // Có ranh giới thì form không sửa điểm tham chiếu, gửi lại số cũ để không bị xóa.
      referenceLatitude: byArea ? point(input.latitude) : field.referenceLatitude,
      referenceLongitude: byArea ? point(input.longitude) : field.referenceLongitude,
      reason,
      ...(changed && { boundary: boundaryOf(proposal.polygon) }),
      ...(areaChanged && { declaredArea: area, areaUnit: 'HA', useDeclaredArea: true }),
    },
    'PUT',
  )
}

const point = (value: string) => (value.trim() ? numberOf(value) : null)

export const saveField = (
  id: string | null,
  input: fields.FieldInput,
  basis: fields.ChangeBasis,
): TicketCommand<void> => ({
  demo: (draft, actor) => void fields.saveField(draft, actor, id, input, basis),
  send: async (client) => {
    if (!id && basis.ticketCode) {
      const { summary } = recordOf(client, basis.ticketCode)
      const field = fieldBody({ title: summary.title, action: 'ADD_FIELD', fieldId: null, proposal: input.proposal })
      await write(client, `/tickets/${summary.id}/field-proposal`, { version: summary.version, field })
      return
    }
    const reason = basisText(basis)
    if (id) return updateField(client, id, input, reason)
    const { proposal } = input
    const boundary = proposal.areaMode === 'AREA' ? null : boundaryOf(proposal.polygon)
    await write(client, '/fields', {
      customerId: input.customerId,
      reason,
      address: proposal.address.trim() || null,
      field: {
        name: proposal.name.trim(),
        description: input.description.trim() || null,
        ...(boundary
          ? { boundary, boundarySource: 'MANUAL_COORDINATES' }
          : {
              declaredArea: numberOf(proposal.areaHa),
              areaUnit: 'HA',
              referenceLatitude: point(input.latitude),
              referenceLongitude: point(input.longitude),
            }),
      },
    })
  },
})

export const deactivateField = (id: string, basis: fields.ChangeBasis): TicketCommand<void> => ({
  demo: (draft, actor) => fields.deactivateField(draft, actor, id, basis),
  send: async (client) => {
    await write(client, `/fields/${id}/deactivate`, {
      version: serverField(client, id).field.version,
      reason: basisText(basis),
    })
  },
})
