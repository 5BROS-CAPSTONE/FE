import { apiRequest } from '@/auth/api'
import * as fields from './fieldTicketRules'
import * as missions from './missionTicketRules'
import type { TicketFile, TicketSummary } from './ticketApi'
import {
  fieldBody,
  missionBody,
  recordOf,
  syncFiles,
  ticketAction,
  ticketComment,
  write,
  type TicketClient,
  type TicketCommand,
} from './ticketClient'
import { RuleError } from './ticketRules'
import type { FieldTicketInput, MissionInput } from './types'

/* Thao tác của khách. Mỗi thao tác có luật chạy trên trình duyệt và cách gửi lên máy chủ. */

/** Phần chỉ cần khi gửi lên máy chủ. `requestId` giữ nguyên qua các lần bấm lại để không tạo hai phiếu. */
interface Sending {
  files: File[]
  requestId: string
}

/** Tạo phiếu nếu chưa có rồi lưu nội dung, trả về phiếu ở phiên bản mới nhất. */
async function saveDraft(
  client: TicketClient,
  code: string | null,
  kind: TicketSummary['kind'],
  title: string,
  content: object,
  requestId: string,
  owner?: string,
) {
  const known = code ? recordOf(client, code) : null
  const draft =
    known?.summary ??
    (await write<TicketSummary>(client, owner ? `/tickets/customers/${owner}/field-drafts` : '/tickets', {
      kind,
      title: title.trim(),
      requestId,
    }))
  const saved = await write<TicketSummary>(
    client,
    `/tickets/${draft.id}/draft`,
    { version: draft.version, title: title.trim(), ...content },
    'PUT',
  )
  // Lần lưu trước hỏng giữa chừng thì phiếu có thể đã có file, nên hỏi lại máy chủ.
  const files =
    known?.files ??
    (await apiRequest<TicketFile[]>(`/tickets/${draft.id}/attachments`, client.token)).filter((file) => !file.removed)
  return { saved, files }
}

const submit = (client: TicketClient, ticket: TicketSummary, requestId: string) =>
  write(client, `/tickets/${ticket.id}/actions`, { version: ticket.version, action: 'SUBMIT', requestId })

export const saveMission = (
  code: string | null,
  input: MissionInput,
  sending: boolean,
  { files, requestId }: Sending,
): TicketCommand<string> => ({
  demo: (draft, actor) =>
    (sending ? missions.submitMissionTicket : missions.saveMissionDraft)(draft, actor, code, input),
  send: async (client) => {
    const terms = missions.cleanTerms(input.terms)
    const area = client.data.fields.find((field) => field.id === terms.fieldId)?.areaHa ?? 0
    const mission = missionBody(terms, area)
    const { saved, files: sent } = await saveDraft(client, code, 'MISSION_REQUEST', input.title, { mission }, requestId)
    await syncFiles(client, saved, sent, input.attachments ?? [], files, true)
    if (sending) await submit(client, saved, requestId)
    return saved.code
  },
})

/** Khách sửa các ô rồi gửi bổ sung; máy chủ giữ lại nội dung của từng lần gửi. */
export const reviseMission = (
  code: string,
  input: MissionInput,
  text: string,
  { files, requestId }: Sending,
): TicketCommand<void> => ({
  demo: (draft, actor) => missions.reviseMissionTicket(draft, actor, code, input, text),
  send: async (client) => {
    const terms = missions.cleanTerms(input.terms)
    const area = client.data.fields.find((field) => field.id === terms.fieldId)?.areaHa ?? 0
    const mission = missionBody(terms, area)
    const { saved, files: sent } = await saveDraft(client, code, 'MISSION_REQUEST', input.title, { mission }, requestId)
    await syncFiles(client, saved, sent, input.attachments ?? [], files, false)
    await write(client, `/tickets/${saved.id}/actions`, {
      version: saved.version,
      action: 'PROVIDE_INFORMATION',
      content: text.trim(),
    })
  },
})

export const saveFieldTicket = (
  code: string | null,
  input: FieldTicketInput,
  sending: boolean,
  { files, requestId }: Sending,
  owner?: string,
  supplement?: string,
): TicketCommand<string> => ({
  demo: (draft, actor) => {
    if (owner || supplement) {
      if (sending) {
        const target = draft.fields.find(
          (item) => item.id === input.fieldId && item.customerId === (owner ?? actor.customerId),
        )
        const errors = fields.fieldTicketErrors(input, true, target)
        const message = Object.values(errors)[0]
        if (message) throw new RuleError(message)
      }
      return code ?? ''
    }
    return (sending ? fields.submitFieldTicket : fields.saveFieldDraft)(draft, actor, code, input)
  },
  send: async (client) => {
    if (sending && input.action === 'ADD_FIELD' && !input.proposal.address.trim())
      throw new RuleError('Vui lòng nhập Địa chỉ cánh đồng')
    const body = fieldBody(input, client.snapshot.fields.find((item) => item.field.id === input.fieldId)?.field)
    const { saved, files: sent } = await saveDraft(
      client,
      code,
      'FIELD_REQUEST',
      input.title,
      { field: body },
      requestId,
      owner,
    )
    // Phiếu ngưng cánh đồng không kèm giấy tờ.
    if (input.action !== 'DEACTIVATE_FIELD')
      await syncFiles(client, saved, sent, input.attachments ?? [], files, !supplement)
    if (!sending) return saved.code
    if (supplement) {
      await write(client, `/tickets/${saved.id}/actions`, {
        version: saved.version,
        action: 'PROVIDE_INFORMATION',
        content: supplement,
      })
      return saved.code
    }
    await submit(client, saved, requestId)
    const note = input.proposal.note.trim()
    if (note) {
      try {
        await write(client, `/tickets/${saved.id}/comments`, { content: note })
      } catch {
        throw new RuleError(
          `Phiếu ${saved.code} đã gửi nhưng ghi chú chưa được lưu. Mở phiếu để gửi lại ghi chú trong Trao đổi.`,
        )
      }
    }
    return saved.code
  },
})

const supplement =
  (rule: typeof missions.supplementMissionTicket) =>
  (code: string, text: string, names: string[], files: File[]): TicketCommand<void> => ({
    demo: (draft, actor) => rule(draft, actor, code, text, names),
    send: async (client) => {
      const { summary, files: sent = [] } = recordOf(client, code)
      await syncFiles(client, summary, sent, names, files, false)
      await ticketAction(client, code, 'PROVIDE_INFORMATION', { content: text.trim() })
    },
  })
export const supplementMission = supplement(missions.supplementMissionTicket)
export const supplementField = supplement(fields.supplementFieldTicket)

export const approveChange = (code: string, version: number): TicketCommand<void> => ({
  demo: (draft, actor) => missions.approveChange(draft, actor, code, version),
  send: (client) => ticketAction(client, code, 'ACCEPT_CHANGE', { revisionNo: version }),
})

export const requestRevision = (
  code: string,
  version: number,
  revision: missions.ChangeRevision,
): TicketCommand<void> => ({
  demo: (draft, actor) => missions.requestChangeRevision(draft, actor, code, version, revision),
  send: (client) =>
    ticketAction(client, code, 'REQUEST_CHANGES', {
      revisionNo: version,
      requestedDate: revision.date || null,
      requestedSlot: revision.shift,
      content: revision.content.trim() || null,
      reason: revision.reason.trim(),
    }),
})

export const cancelMission = (code: string, reason: string): TicketCommand<void> => ({
  demo: (draft, actor) => missions.cancelMissionTicket(draft, actor, code, reason),
  send: (client) => ticketAction(client, code, 'CANCEL', { reason: reason.trim() }),
})

export const requestCancel = (code: string, reason: string): TicketCommand<void> => ({
  demo: (draft, actor) => missions.requestMissionCancel(draft, actor, code, reason),
  send: async (client) => {
    const { summary } = recordOf(client, code)
    await write(client, `/tickets/${summary.id}/cancellation-requests`, {
      version: summary.version,
      reason: reason.trim(),
    })
  },
})

export const confirmField = (
  code: string,
  feedback?: string,
  files: File[] = [],
  names: string[] = [],
): TicketCommand<void> => ({
  demo: (draft, actor) => fields.confirmFieldChange(draft, actor, code),
  send: async (client) => {
    const waiting = recordOf(client, code).detail?.revisions.find((item) => item.status === 'WAITING_CUSTOMER')
    if (!waiting) throw new RuleError('Đề xuất này không còn hiệu lực. Hãy tải lại trang.')
    if (feedback)
      return ticketAction(client, code, 'REQUEST_CHANGES', {
        revisionNo: waiting.number,
        content: feedback,
        reason: feedback,
      })
    const { summary, files: sent = [] } = recordOf(client, code)
    await syncFiles(client, summary, sent, names, files, false)
    return ticketAction(client, code, 'ACCEPT_CHANGE', { revisionNo: waiting.number })
  },
})

const closing =
  (rule: typeof missions.closeMissionTicket) =>
  (code: string): TicketCommand<void> => ({
    demo: (draft, actor) => rule(draft, actor, code),
    send: (client) => ticketAction(client, code, 'CLOSE'),
  })
export const closeMission = closing(missions.closeMissionTicket)
export const closeField = closing(fields.closeFieldTicket)

const reopening =
  (rule: typeof missions.reopenMissionTicket) =>
  (code: string, reason: string): TicketCommand<void> => ({
    demo: (draft, actor) => rule(draft, actor, code, reason),
    send: (client) => ticketAction(client, code, 'REOPEN', { reason: reason.trim() }),
  })
export const reopenMission = reopening(missions.reopenMissionTicket)
export const reopenField = reopening(fields.reopenFieldTicket)

const commenting =
  (rule: typeof missions.commentMissionTicket) =>
  (code: string, text: string): TicketCommand<void> => ({
    demo: (draft, actor) => rule(draft, actor, code, text),
    send: (client) => ticketComment(client, code, text),
  })
export const commentMission = commenting(missions.commentMissionTicket)
export const commentField = commenting(fields.commentFieldTicket)
