import type { Point } from '@/features/operations/geometry'
import { formatDay } from './dates'
import { emptyProposal } from './fieldTicketRules'
import { messageLabels, shiftLabels } from './labels'
import { emptyTerms } from './missionTicketRules'
import { missionTypeOption } from './missionTypes'
import type {
  Boundary,
  CustomerField,
  MissionBody,
  ServerFieldAction,
  TicketEvent,
  TicketNotice,
  TicketRecord,
  TicketSnapshot,
  TicketSummary,
  Viewer,
} from './ticketApi'
import { closedStatuses } from './ticketRules'
import type {
  AppNotification,
  ExtraKey,
  FieldAction,
  FieldProposal,
  FieldRecord,
  FieldTicket,
  HistoryEntry,
  Message,
  MissionChange,
  MissionResult,
  MissionTerms,
  MissionTicket,
  MissionTypeOption,
  RequestsData,
  Shift,
} from './types'

/* Đổi dữ liệu máy chủ sang dạng các màn đang dùng, để màn hình và luật giữ nguyên một bản. */

export interface Me {
  id: string
  name: string
  viewer: Viewer
}

type TicketData = Pick<
  RequestsData,
  'customers' | 'fields' | 'fieldTickets' | 'missionTickets' | 'notifications' | 'staff' | 'missionTypes'
>

const fieldActions: Record<ServerFieldAction, FieldAction> = {
  ADD: 'ADD_FIELD',
  UPDATE: 'EDIT_FIELD',
  DEACTIVATE: 'DEACTIVATE_FIELD',
}
export const outcomeLabels: Record<string, string> = {
  COMPLETED: 'Hoàn tất',
  PARTIALLY_COMPLETED: 'Hoàn tất một phần',
  NOT_COMPLETED: 'Dừng xử lý',
}
const unnamed = 'Chưa rõ tên'

/** GeoJSON lặp lại đỉnh đầu ở cuối; màn hình thì không. */
const polygonOf = (boundary: Boundary | null | undefined): Point[] => {
  const ring = boundary?.coordinates[0] ?? []
  const [first, last] = [ring[0], ring.at(-1)]
  const closed = ring.length > 1 && !!first && !!last && first[0] === last[0] && first[1] === last[1]
  return (closed ? ring.slice(0, -1) : ring).map(([longitude, latitude]) => [longitude, latitude])
}

const hectares = (m2: number | null | undefined) => (m2 ? m2 / 10_000 : 0)

/** Màn hình nhận ra người dùng bằng tên, nên người khác trùng tên với mình phải khác chữ. */
const nameFor = (me: Me) => (id: string | null, name: string | null) =>
  id === me.id ? me.name : name === me.name ? `${name} (trùng tên)` : (name ?? unnamed)

const vnParts = (iso: string) => {
  const local = new Date(Date.parse(iso) + 7 * 3_600_000).toISOString()
  return { date: local.slice(0, 10), hour: Number(local.slice(11, 13)) }
}

const shiftAt = (start: string | null, end: string | null): Shift | null =>
  start && end ? (vnParts(start).hour < 12 ? 'MORNING' : 'AFTERNOON') : null

const shiftNamed = (label: string): Shift | null =>
  (Object.keys(shiftLabels) as Shift[]).find((shift) => shiftLabels[shift] === label) ?? null

function termsOf(body: MissionBody, summary: TicketSummary, types: MissionTypeOption[]): MissionTerms {
  const parameters = body.parameters ?? {}
  const text = (key: string) => (parameters[key] == null ? '' : String(parameters[key]))
  const known = types.find((item) => item.id === body.missionTypeId)
  // Loại đã ngưng không còn trong danh sách chọn, nhưng phiếu cũ vẫn phải hiện đúng tên.
  const type =
    known ??
    (body.missionTypeId
      ? missionTypeOption({
          id: body.missionTypeId,
          code: summary.missionTypeId === body.missionTypeId ? (summary.missionTypeCode ?? '') : '',
          name: summary.missionTypeId === body.missionTypeId ? (summary.missionTypeName ?? unnamed) : unnamed,
          description: null,
          requiredFields: Object.keys(parameters).filter((key) => parameters[key] != null),
        })
      : null)
  const extras = Object.fromEntries((type?.extraKeys ?? []).map((key): [ExtraKey, string] => [key, text(key)]))
  return {
    ...emptyTerms(),
    type: type?.kind ?? null,
    typeId: type?.id,
    typeName: type?.name,
    extraKeys: type?.extraKeys,
    extras,
    fieldId: body.fieldId,
    date: body.requestedStartAt ? vnParts(body.requestedStartAt).date : '',
    shift: shiftAt(body.requestedStartAt, body.requestedEndAt) ?? shiftNamed(text('timeWindow')),
    crop: text('cropType'),
    purpose: text('purpose'),
    sprayVolumeL: text('sprayVolumeL'),
    waterVolumeL: text('waterVolumeL'),
    output: text('expectedOutput'),
    summary: body.objective ?? '',
    areaHa: text('areaHa'),
  }
}

const summaryTerms = (summary: TicketSummary, types: MissionTypeOption[]) =>
  termsOf(
    {
      fieldId: summary.fieldId,
      missionTypeId: summary.missionTypeId,
      objective: null,
      requestedStartAt: summary.requestedStartAt,
      requestedEndAt: summary.requestedEndAt,
      parameters: null,
    },
    summary,
    types,
  )

const internalEvents = ['ASSIGN', 'RECALL', 'RETURN_TO_MANAGER', 'FIELD_EXECUTED']
const doneVerbs: Record<ServerFieldAction, string> = {
  ADD: 'Đã thêm',
  UPDATE: 'Đã cập nhật',
  DEACTIVATE: 'Đã ngưng',
}
const doneText = (event: TicketEvent, summary: TicketSummary) =>
  `${doneVerbs[event.details?.action ?? 'UPDATE']} cánh đồng ${summary.fieldName ?? ''}`.trim()

function labelOf(event: TicketEvent, { summary }: TicketRecord, name: ReturnType<typeof nameFor>, results: number) {
  const mission = summary.kind === 'MISSION_REQUEST'
  const revision = event.details?.revisionNo
  const byCustomer = event.actorId === summary.customerId
  const labels: Record<string, string> = {
    DRAFT_CREATED: 'Tạo bản nháp',
    SUBMIT: 'Khách gửi phiếu',
    START_REVIEW: 'Manager mở phiếu',
    REQUEST_INFORMATION: mission ? 'Manager yêu cầu bổ sung thông tin' : 'Manager yêu cầu bổ sung',
    PROVIDE_INFORMATION: mission ? 'Khách gửi bổ sung thông tin' : 'Khách gửi bổ sung',
    ACCEPT: 'Manager tiếp nhận',
    REJECT: 'Manager từ chối',
    ASSIGN: `Giao phiếu cho ${name(event.recipientId, event.recipientName)}`,
    RECALL: `Thu hồi giao xử lý. Lý do: ${event.reason ?? ''}`,
    RETURN_TO_MANAGER: 'Expert trả phiếu về Manager',
    PROPOSE_CHANGE: mission
      ? `Manager đề xuất thay đổi (phiên bản ${revision})`
      : 'Manager gửi khách xác nhận thay đổi',
    ACCEPT_CHANGE: mission ? `Khách đồng ý thay đổi (phiên bản ${revision})` : 'Khách xác nhận thay đổi',
    REQUEST_CHANGES: `Khách yêu cầu chỉnh lại đề xuất phiên bản ${revision}`,
    RESOLVE: mission
      ? `Xác nhận kết quả và giao khách (${(outcomeLabels[event.details?.outcome ?? ''] ?? '').toLowerCase()})`
      : `Manager xác nhận kết quả (phiên bản ${results})`,
    CLOSE: 'Khách đồng ý và đóng phiếu',
    REOPEN: 'Khách yêu cầu xử lý lại',
    START_REWORK: 'Manager bắt đầu xử lý lại',
    CANCEL: byCustomer ? 'Khách hủy phiếu' : 'Manager hủy phiếu',
    REQUEST_CANCELLATION: 'Khách gửi yêu cầu hủy',
    APPROVE_CANCELLATION: 'Manager duyệt yêu cầu hủy',
    REJECT_CANCELLATION: 'Manager không duyệt yêu cầu hủy',
    FIELD_EXECUTED: doneText(event, summary),
    DOCUMENT_UPLOADED: 'Khách gửi file',
    FIELD_DOCUMENT_UPLOADED: 'Khách gửi file',
    DOCUMENT_REMOVED: 'Khách bỏ file',
    FIELD_DOCUMENT_REMOVED: 'Khách bỏ file',
  }
  return labels[event.type] ?? 'Cập nhật phiếu'
}

function historyOf(record: TicketRecord, name: ReturnType<typeof nameFor>): HistoryEntry[] {
  let status: HistoryEntry['status'] = 'DRAFT'
  let results = 0
  return (record.events ?? []).map((event) => {
    status = event.details?.toStatus ?? status
    if (event.type === 'RESOLVE') results += 1
    return {
      at: event.occurredAt,
      actor: name(event.actorId, event.actorName),
      label: labelOf(event, record, name, results),
      status,
      ...(internalEvents.includes(event.type) && { internal: true }),
    }
  })
}

const replyOf = (event: TicketEvent) =>
  `${[
    event.details?.requestedDate && `Ngày: ${formatDay(event.details.requestedDate)}`,
    event.details?.requestedSlot && `Khung giờ: ${event.details.requestedSlot === 'MORNING' ? 'ca sáng' : 'ca chiều'}`,
    event.details?.content && `Nội dung: ${event.details.content}`,
  ]
    .filter(Boolean)
    .join('. ')}. Lý do: ${event.reason ?? ''}`

/** Trao đổi của phiếu gồm bình luận và các câu gửi kèm thao tác, xếp theo thời gian. */
function messagesOf(record: TicketRecord, name: ReturnType<typeof nameFor>): Message[] {
  const mission = record.summary.kind === 'MISSION_REQUEST'
  const spoken = (event: TicketEvent) =>
    ({
      REQUEST_INFORMATION: event.details?.content?.trim() || event.reason,
      PROVIDE_INFORMATION: event.details?.content,
      REOPEN: event.reason,
      REQUEST_CHANGES: replyOf(event),
      ASSIGN: event.details?.content,
    })[event.type]
  return [
    ...(record.comments ?? []).map((comment) => ({
      at: comment.createdAt,
      actor: name(comment.authorId, comment.authorName),
      text: comment.content,
      ...(comment.internal && { internal: true }),
    })),
    ...(record.events ?? []).flatMap((event) => {
      const text = spoken(event)
      return text
        ? [
            {
              at: event.occurredAt,
              actor: name(event.actorId, event.actorName),
              text,
              ...((mission || event.type === 'REQUEST_INFORMATION') && { label: messageLabels[event.type] }),
              ...(event.type === 'ASSIGN' && { internal: true }),
            },
          ]
        : []
    }),
  ].toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at))
}

function baseOf(record: TicketRecord, me: Me) {
  const { summary } = record
  const name = nameFor(me)
  const ended = closedStatuses.includes(summary.status)
  const withCustomer = summary.currentAssigneeId === summary.customerId || summary.status === 'DRAFT'
  const staff = ended || withCustomer ? null : summary.currentAssigneeId
  return {
    remote: true as const,
    id: summary.id,
    code: summary.code,
    title: summary.title,
    customerId: summary.customerId,
    status: summary.status,
    manager: summary.assignedManagerId && name(summary.assignedManagerId, summary.assignedManagerName),
    accepted: !!summary.acceptedAt,
    assignee: ended ? null : withCustomer ? ('customer' as const) : ('manager' as const),
    handler: staff && name(staff, summary.currentAssigneeName),
    handlerRole: summary.currentAssigneeRole === 'EXPERT' ? ('EXPERT' as const) : ('MANAGER' as const),
    history: historyOf(record, name),
    messages: messagesOf(record, name),
    submittedAt: summary.submittedAt,
    resolvedAt: summary.resolvedAt,
    updatedAt: summary.updatedAt,
    ...(record.files && {
      attachments: record.files.map((file) => file.fileName),
      documents: record.files.map((file) => ({ ticketId: summary.id, id: file.id, name: file.fileName })),
    }),
  }
}

/** Các lần Manager đề xuất, dựng lại theo thứ tự để biết lúc khách trả lời thì bản nào đang có hiệu lực. */
function changesOf(record: TicketRecord, types: MissionTypeOption[], name: ReturnType<typeof nameFor>) {
  const revisions = record.detail?.revisions ?? []
  const terms = (number: number | undefined) => {
    const found = revisions.find((item) => item.number === number)
    return found?.requirements ? termsOf(found.requirements, record.summary, types) : null
  }
  const changes: MissionChange[] = []
  let applied = revisions.find((item) => !item.changeReason)?.number ?? 1
  for (const event of record.events ?? []) {
    const version = event.details?.revisionNo
    const proposed = terms(version)
    if (!version || !proposed) continue
    if (event.type === 'PROPOSE_CHANGE')
      changes.push({
        version,
        terms: proposed,
        reason: event.reason ?? '',
        status: 'PENDING',
        proposedAt: event.occurredAt,
        proposedBy: name(event.actorId, event.actorName),
        respondedAt: null,
        reply: '',
        previous: null,
      })
    const change = changes.find((item) => item.version === version)
    if (!change || (event.type !== 'ACCEPT_CHANGE' && event.type !== 'REQUEST_CHANGES')) continue
    const before = terms(applied)
    change.respondedAt = event.occurredAt
    change.previous = before && { version: applied, terms: before }
    if (event.type === 'ACCEPT_CHANGE') {
      change.status = 'APPROVED'
      applied = version
    } else {
      change.status = 'REVISION_REQUESTED'
      change.reply = replyOf(event)
    }
  }
  const waiting = revisions.find((item) => item.status === 'WAITING_CUSTOMER')?.number
  for (const change of changes)
    if (change.status === 'PENDING' && change.version !== waiting) change.status = 'SUPERSEDED'
  return { changes, version: applied, terms: terms(applied) }
}

const sentEvents = (events: TicketEvent[] = []) =>
  events.flatMap(({ occurredAt, details }) => (details?.submitted ? [{ at: occurredAt, ...details.submitted }] : []))

function missionOf(record: TicketRecord, me: Me, types: MissionTypeOption[]): MissionTicket {
  const { summary, events = [] } = record
  const name = nameFor(me)
  const listed = summaryTerms(summary, types)
  const detailed = changesOf(record, types, name)
  // Danh sách không có chi tiết đề xuất, chỉ cần lý do để nói khách phải làm gì.
  const waiting: MissionChange[] =
    !record.detail && summary.customerTask === 'CHANGE'
      ? [
          {
            version: 0,
            terms: listed,
            reason: summary.customerTaskReason ?? '',
            status: 'PENDING',
            proposedAt: summary.updatedAt,
            proposedBy: '',
            respondedAt: null,
            reply: '',
            previous: null,
          },
        ]
      : []
  const cancellation = record.cancellations?.toSorted((a, b) => b.requestedAt.localeCompare(a.requestedAt))[0]
  return {
    ...baseOf(record, me),
    terms: detailed.terms ?? listed,
    sent: sentEvents(events).flatMap(({ at, title, mission }) =>
      mission ? [{ at, title, terms: termsOf(mission, summary, types) }] : [],
    ),
    version: detailed.version,
    pending: summary.status === 'NEEDS_INFO' ? (summary.customerTask === 'CHANGE' ? 'change' : 'supplement') : null,
    requested:
      events.findLast((event) => event.type === 'REQUEST_INFORMATION')?.details?.content ??
      (summary.customerTask === 'INFORMATION' ? (summary.customerTaskReason ?? '') : ''),
    changes: record.detail ? detailed.changes : waiting,
    cancelRequest: cancellation
      ? {
          reason: cancellation.reason,
          at: cancellation.requestedAt,
          status: cancellation.status,
          response: cancellation.decisionReason ?? '',
        }
      : summary.cancellationReason
        ? {
            reason: summary.cancellationReason,
            at: events.findLast((event) => event.type === 'REQUEST_CANCELLATION')?.occurredAt ?? summary.updatedAt,
            status: 'PENDING',
            response: '',
          }
        : null,
    cancelReason:
      summary.status === 'CANCELLED' || summary.status === 'REJECTED' ? (summary.resolutionReason ?? '') : '',
    results: events
      .filter((event) => event.type === 'RESOLVE')
      .map((event): MissionResult => ({
        at: event.occurredAt,
        actor: name(event.actorId, event.actorName),
        text: event.details?.content ?? '',
        level: outcomeLabels[event.details?.outcome ?? ''],
        ...(event.reason && { reason: event.reason }),
      })),
    logs: [],
    planDraft: null,
  }
}

function proposalOf({ summary, detail }: TicketRecord): FieldProposal {
  const field = detail?.field
  // Khách chỉ đổi một phần thì phần còn lại là thông tin đang có của cánh đồng.
  const kept = field?.action === 'UPDATE' ? detail?.currentField : null
  const areaM2 = field?.areaM2 ?? (field?.boundary ? null : kept?.areaM2)
  const polygon = polygonOf(field?.boundary ?? (field?.areaM2 ? null : kept?.boundary))
  return {
    ...emptyProposal(),
    name: field?.name ?? kept?.name ?? summary.fieldName ?? '',
    address: field?.address ?? kept?.address ?? '',
    polygon,
    areaMode: !polygon.length && areaM2 ? 'AREA' : 'DRAW',
    areaHa: !polygon.length && areaM2 ? String(hectares(areaM2)) : '',
    reason: field?.deactivationReason ?? '',
  }
}

function pendingFieldProposal(record: TicketRecord) {
  const revision = record.detail?.revisions.find((item) => item.status === 'WAITING_CUSTOMER')
  const field = revision?.field
  if (!field || !record.detail) return undefined
  return proposalOf({
    ...record,
    detail: { ...record.detail, field: { ...field, createdFieldId: null, areaM2: field.declaredAreaM2 } },
  })
}

function fieldTicketOf(record: TicketRecord, me: Me): FieldTicket {
  const { summary, detail, events = [] } = record
  const { status } = summary
  const results = events.filter((event) => event.type === 'RESOLVE')
  const last = results.at(-1)
  const reworkAt = events.findLastIndex((event) => event.type === 'START_REWORK')
  const executed = events.slice(reworkAt + 1).findLast((event) => event.type === 'FIELD_EXECUTED')
  const action = detail?.field?.action ?? summary.fieldAction
  const post = summary.customerTask === 'CHANGE'
  return {
    ...baseOf(record, me),
    action: action && fieldActions[action],
    fieldId: detail?.field?.targetFieldId ?? detail?.field?.createdFieldId ?? summary.fieldId,
    proposal: proposalOf(record),
    sent: sentEvents(events).flatMap(({ at, title, field }) =>
      field
        ? [
            {
              at,
              title,
              name: field.name ?? '',
              address: field.address ?? '',
              areaHa: hectares(field.areaM2),
              polygon: polygonOf(field.boundary),
              reason: field.deactivationReason ?? '',
            },
          ]
        : [],
    ),
    ...(status === 'DRAFT' && me.viewer === 'MANAGER' && { createdBy: me.name }),
    ...(post && { pendingProposal: pendingFieldProposal(record) }),
    needPhase: status === 'NEEDS_INFO' ? (post ? 'post' : 'pre') : null,
    needs: summary.customerTaskReason ?? '',
    decisionReason: status === 'REJECTED' || status === 'CANCELLED' ? (summary.resolutionReason ?? '') : '',
    reopenReason: events.findLast((event) => event.type === 'REOPEN')?.reason ?? '',
    result: last
      ? [
          `${outcomeLabels[last.details?.outcome ?? ''] ?? ''}. ${last.details?.content ?? ''}`,
          last.reason && `Lý do: ${last.reason}`,
        ]
          .filter(Boolean)
          .join('\n')
      : '',
    resultVersion: results.length,
    createOnClose: last?.details?.outcome === 'COMPLETED',
    done: executed ? doneText(executed, summary) : '',
  }
}

export const fieldRecordOf = ({ customerId, address, deactivatedAt, field }: CustomerField): FieldRecord => {
  const polygon = polygonOf(field.boundary)
  return {
    id: field.id,
    customerId,
    name: field.name,
    areaHa: field.areaHa,
    address: address ?? '',
    polygon,
    pin:
      field.referenceLongitude === null || field.referenceLatitude === null
        ? null
        : [field.referenceLongitude, field.referenceLatitude],
    active: !deactivatedAt,
    source: polygon.length ? (field.boundarySource === 'KML' ? 'KML' : 'DRAW') : undefined,
    description: field.description ?? '',
  }
}

/** Cánh đồng của phiếu, cho vai trò không đọc được danh sách cánh đồng như Expert. */
function ticketFields(records: TicketRecord[], known: FieldRecord[]): FieldRecord[] {
  const found = new Map(known.map((field) => [field.id, field]))
  for (const { summary, detail } of records.toSorted((a, b) => Number(!!b.detail) - Number(!!a.detail))) {
    const current = detail?.currentField
    const id = current?.id ?? summary.fieldId
    if (!id || found.has(id)) continue
    found.set(id, {
      id,
      customerId: summary.customerId,
      name: current?.name ?? summary.fieldName ?? '',
      areaHa: hectares(current?.areaM2 ?? summary.fieldAreaM2),
      address: current?.address ?? '',
      polygon: polygonOf(current?.boundary),
      pin: null,
      active: current?.active ?? true,
    })
  }
  return [...found.values()]
}

const noticeTexts: Record<string, string> = {
  SUBMIT: 'Đội vận hành đã nhận được phiếu của bạn.',
  ACCEPT: 'Phiếu đã được tiếp nhận.',
  REJECT: 'Phiếu không được tiếp nhận.',
  REQUEST_INFORMATION: 'Manager cần bạn bổ sung thông tin.',
  PROPOSE_CHANGE: 'Manager đề xuất thay đổi, chờ bạn xác nhận.',
  RESOLVE: 'Phiếu đã có kết quả, chờ bạn xác nhận.',
  CANCEL: 'Manager đã hủy phiếu.',
  APPROVE_CANCELLATION: 'Yêu cầu hủy phiếu đã được duyệt.',
  REJECT_CANCELLATION: 'Yêu cầu hủy phiếu không được duyệt.',
}
const staffNoticeTexts: Record<string, string> = {
  ASSIGN: 'Bạn được giao xử lý phiếu.',
  RECALL: 'Bạn đã thu hồi phiếu về xử lý.',
  ASSIGNMENT_RECALLED: 'Phân công xử lý phiếu của bạn đã được thu hồi.',
  RETURN_TO_MANAGER: 'Expert đã trả phiếu để bạn xử lý.',
  PROVIDE_INFORMATION: 'Khách đã bổ sung thông tin.',
  ACCEPT_CHANGE: 'Khách đồng ý thay đổi.',
  REQUEST_CHANGES: 'Khách chưa đồng ý đề xuất và muốn chỉnh lại.',
  REOPEN: 'Khách yêu cầu xử lý lại.',
  CUSTOMER_CANCELLED: 'Khách đã hủy phiếu.',
  CANCELLATION_REQUESTED: 'Khách xin hủy phiếu, chờ bạn duyệt.',
}

function noticeOf(notice: TicketNotice, records: TicketRecord[], me: Me): AppNotification {
  const summary = records.find((item) => item.summary.id === notice.ticketId)?.summary
  const customer = me.viewer === 'CUSTOMER'
  const code = notice.ticketCode ?? summary?.code ?? ''
  return {
    id: notice.id,
    customerId: customer ? me.id : '',
    ...(!customer && { staff: me.name }),
    // Thông báo không gắn với phiếu nào xem được thì chỉ về trang chủ.
    ...(!code && { to: '/staff' }),
    kind: (notice.ticketKind ?? summary?.kind) === 'FIELD_REQUEST' ? 'field' : 'mission',
    code: code || 'Hệ thống',
    text: (customer ? noticeTexts : staffNoticeTexts)[notice.eventCode] ?? (notice.message || 'Phiếu vừa có cập nhật.'),
    at: notice.createdAt,
    read: !!notice.readAt,
  }
}

export function ticketData(snapshot: TicketSnapshot, me: Me): TicketData {
  const { records } = snapshot
  const missionTypes = snapshot.missionTypes.map(missionTypeOption)
  const savedFields = snapshot.fields.map(fieldRecordOf)
  // Khách chỉ thấy cánh đồng từ /me/fields. Thông tin trên phiếu có thể là đề xuất đang chờ duyệt.
  const fields = me.viewer === 'CUSTOMER' ? savedFields : ticketFields(records, savedFields)
  const customers = new Map(fields.map((field) => [field.customerId, unnamed]))
  for (const { summary } of records) customers.set(summary.customerId, summary.customerName ?? unnamed)
  const contacts = new Map(snapshot.owners?.map((person) => [person.id, person]))
  for (const person of contacts.values()) customers.set(person.id, person.name)
  const seen = new Set<string>()
  return {
    customers: [...customers].map(([id, name]) => {
      const suffix = contacts.get(id)?.phoneSuffix
      return {
        id,
        name,
        ...(suffix && { phone: '•••• ' + suffix }),
        selectable: me.viewer !== 'MANAGER' || contacts.has(id),
      }
    }),
    fields,
    missionTypes,
    fieldTickets: records
      .filter((item) => item.summary.kind === 'FIELD_REQUEST')
      .map((record) => fieldTicketOf(record, me)),
    missionTickets: records
      .filter((item) => item.summary.kind === 'MISSION_REQUEST')
      .map((record) => missionOf(record, me, missionTypes)),
    notifications: snapshot.notices.map((notice) => noticeOf(notice, records, me)),
    // Hộp thoại giao phiếu chọn theo tên, nên hai người trùng tên phải khác chữ.
    staff: snapshot.staff.map((person) => {
      let name = nameFor(me)(person.id, person.name)
      while (seen.has(name)) name += ' (trùng tên)'
      seen.add(name)
      return { ...person, name }
    }),
  }
}
