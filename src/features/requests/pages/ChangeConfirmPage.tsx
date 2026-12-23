import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { Field, FormActionBar } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'
import Modal from '@/components/ui/Modal'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import Segmented from '@/components/ui/Segmented'
import { ConfirmDialog, Conversation } from '../components/TicketParts'
import { earliestMissionDate, formatDay, formatMoment } from '../dates'
import { changeStatusLabels, shiftLabels } from '../labels'
import {
  approveChange,
  commentMissionTicket,
  missionActions,
  requestChangeRevision,
  type ChangeRevision,
} from '../missionTicketRules'
import { requestPaths } from '../paths'
import { useRequests } from '../requestsContext'
import { termRows } from '../termRows'
import { ownFields, ownMissionTickets, problemOf } from '../ticketRules'
import type { MissionChange, MissionTicket, Shift } from '../types'
import TicketNotFound from './TicketNotFound'

export default function ChangeConfirmPage() {
  const { code } = useParams()
  const [params] = useSearchParams()
  const { data, customerId } = useRequests()
  const ticket = ownMissionTickets(data, customerId).find((item) => item.code === code)
  // Link trong thông báo có thể trỏ tới một đề xuất cũ; mặc định mở đề xuất mới nhất.
  const version = Number(params.get('phienBan'))
  const change = version
    ? ticket?.changes.findLast((item) => item.version === version)
    : ticket?.changes[ticket.changes.length - 1]
  if (!ticket || !change) return <TicketNotFound backTo={requestPaths.missionTickets} />
  return <ChangeConfirm key={`${ticket.code}-${ticket.changes.indexOf(change)}`} ticket={ticket} change={change} />
}

function ChangeConfirm({ ticket, change }: { ticket: MissionTicket; change: MissionChange }) {
  const { data, customerId, run } = useRequests()
  const fields = ownFields(data, customerId)
  const [dialog, setDialog] = useState<'approve' | 'revise' | null>(null)
  // Đã phản hồi thì so với nội dung lúc phản hồi, vì phiếu có thể đã sang bản khác.
  const current = change.previous ?? { terms: ticket.terms, version: ticket.version }
  const actions = missionActions(ticket)
  const canRespond = change.status === 'PENDING' && actions.respondChange
  const proposed = termRows(change.terms, fields)
  const changes = termRows(current.terms, fields).flatMap(([name, before], index) => {
    const after = proposed[index]?.[1] ?? ''
    return after === before ? [] : [{ name, before, after }]
  })
  const label = changeStatusLabels[change.status]
  return (
    <div className={canRespond ? 'ui-form-layout' : ''}>
      <PageHeading
        crumbs={[
          { label: 'Phiếu nhiệm vụ', to: '/quan-ly-phieu' },
          { label: ticket.code, to: `/quan-ly-phieu/${ticket.code}` },
          { label: 'Xác nhận thay đổi' },
        ]}
        title="Xác nhận thay đổi yêu cầu"
        badge={<Badge tone={label.tone}>{label.label}</Badge>}
        subtitle={`${ticket.title}. Thay đổi chỉ áp dụng khi bạn đồng ý.`}
      />
      <div className="space-y-5">
        {change.status === 'APPROVED' && (
          <Notice tone="success" className="" title="Đã đồng ý">
            Phiên bản {change.version} đang có hiệu lực. Phiếu đã giao lại cho Manager.
          </Notice>
        )}
        {change.status === 'REVISION_REQUESTED' && (
          <Notice tone="warning" className="" title="Đã yêu cầu điều chỉnh">
            Phiên bản {ticket.version} vẫn giữ nguyên hiệu lực. {change.reply}
          </Notice>
        )}
        {change.status === 'SUPERSEDED' && (
          <Notice tone="error" className="" title="Đề xuất này đã bị thay thế">
            Manager đã gửi bản mới hơn nên không đồng ý bản này được nữa.{' '}
            <Link to={requestPaths.missionChange(ticket.code)} className="font-semibold underline">
              Mở bản mới nhất
            </Link>
          </Notice>
        )}
        {change.status === 'PENDING' && !canRespond && (
          <Notice tone="warning" className="" title="Tạm khóa">
            Phiếu đang chờ Manager duyệt yêu cầu hủy.
          </Notice>
        )}
        <section className="next-step" data-action={canRespond} aria-label="Điểm thay đổi">
          <h2>{canRespond ? 'Manager muốn đổi' : 'Nội dung đề xuất đổi'}</h2>
          <ul className="mt-3 space-y-3">
            {changes.map(({ name, before, after }) => (
              <li key={name}>
                <p className="text-body-sm text-on-surface-variant">{name}</p>
                <p className="flex flex-wrap items-center gap-2 text-body-md">
                  <span className="text-on-surface-variant line-through">{before || 'Chưa có'}</span>
                  <Icon name="arrow_forward" size={18} />
                  <strong>{after || 'Bỏ trống'}</strong>
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-body-md">
            <span className="text-on-surface-variant">Lý do: </span>
            {change.reason}
          </p>
          <p className="mt-1 text-body-sm text-on-surface-variant">
            {change.proposedBy} · {formatMoment(change.proposedAt)}
          </p>
        </section>
        <Panel title="So sánh toàn bộ nội dung">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng so sánh thay đổi">
            <table className="w-full min-w-[640px] text-left">
              <thead>
                <tr>
                  <th>Thông tin</th>
                  <th>
                    {change.previous ? 'Trước khi phản hồi' : 'Đang có hiệu lực'} (phiên bản {current.version})
                  </th>
                  <th>Đề xuất (phiên bản {change.version})</th>
                  <th>So sánh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {termRows(current.terms, fields).map(([name, value], index) => {
                  const next = proposed[index]?.[1] ?? ''
                  const changed = next !== value
                  return (
                    <tr key={name} className={changed ? 'bg-warning-container/40' : ''}>
                      <td className="font-medium">{name}</td>
                      <td className="text-on-surface-variant">{value || '—'}</td>
                      <td className={changed ? 'font-semibold' : ''}>{next || '—'}</td>
                      <td>
                        {changed ? (
                          <Badge tone="warning">Đề xuất đổi</Badge>
                        ) : (
                          <span className="text-on-surface-variant">Giữ nguyên</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="Trao đổi trên phiếu" aside="Gửi trao đổi không tính là đồng ý thay đổi">
          <div className="p-4">
            <Conversation
              messages={ticket.messages}
              readOnlyNote="Phiếu đang ở phía Manager nên bạn chỉ xem lại trao đổi."
              onSend={
                actions.comment
                  ? (text) =>
                      problemOf(
                        run((data, actor) => commentMissionTicket(data, actor, ticket.code, text), 'Đã gửi trao đổi.'),
                      )
                  : undefined
              }
            />
          </div>
        </Panel>
      </div>
      {canRespond && (
        <FormActionBar status={`Đang chờ bạn phản hồi phiên bản ${change.version}`}>
          <Button variant="outline" icon="edit_note" onClick={() => setDialog('revise')}>
            Yêu cầu điều chỉnh
          </Button>
          <Button icon="check_circle" onClick={() => setDialog('approve')}>
            Đồng ý thay đổi
          </Button>
        </FormActionBar>
      )}
      {dialog === 'approve' && (
        <ConfirmDialog
          title={`Đồng ý phiên bản ${change.version}?`}
          description="Nội dung mới có hiệu lực ngay và phiếu được giao lại cho Manager."
          confirm="Đồng ý thay đổi"
          onClose={() => setDialog(null)}
          onConfirm={() =>
            problemOf(
              run((data, actor) => approveChange(data, actor, ticket.code, change.version), 'Đã đồng ý thay đổi.'),
            )
          }
        />
      )}
      {dialog === 'revise' && (
        <RevisionDialog
          onClose={() => setDialog(null)}
          onConfirm={(revision) =>
            problemOf(
              run(
                (data, actor) => requestChangeRevision(data, actor, ticket.code, change.version, revision),
                'Đã gửi yêu cầu điều chỉnh.',
              ),
            )
          }
        />
      )}
    </div>
  )
}

function RevisionDialog({
  onClose,
  onConfirm,
}: {
  onClose: () => void
  onConfirm: (revision: ChangeRevision) => string | null
}) {
  const [revision, setRevision] = useState<ChangeRevision>({ date: '', shift: null, content: '', reason: '' })
  const [error, setError] = useState('')
  const earliest = earliestMissionDate()
  const set = (patch: Partial<ChangeRevision>) => {
    setRevision((current) => ({ ...current, ...patch }))
    setError('')
  }
  return (
    <Modal
      title="Yêu cầu điều chỉnh đề xuất"
      description="Cho biết ít nhất một điều bạn muốn đổi. Phiên bản đang có hiệu lực được giữ nguyên."
      tone="info"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Quay lại
          </Button>
          <Button
            onClick={() => {
              const problem = onConfirm(revision)
              if (problem) setError(problem)
              else onClose()
            }}
          >
            Gửi yêu cầu
          </Button>
        </>
      }
    >
      {error && (
        <Notice tone="error" alert className="">
          {error}
        </Notice>
      )}
      <Field
        label="Ngày mong muốn"
        htmlFor="revision-date"
        hint={`Ngày sớm nhất là ${formatDay(earliest)}. Đặt trước ít nhất 2 ngày.`}
      >
        <input
          id="revision-date"
          type="date"
          min={earliest}
          className={inputClass()}
          value={revision.date}
          onChange={(event) => set({ date: event.target.value })}
        />
      </Field>
      <Field label="Khung giờ" htmlFor="revision-shift">
        <Segmented
          name="revision-shift"
          label="Khung giờ"
          options={(Object.keys(shiftLabels) as Shift[]).map((value) => ({ value, label: shiftLabels[value] }))}
          value={revision.shift}
          onChange={(shift) => set({ shift })}
        />
      </Field>
      <Field label="Nội dung muốn đổi" htmlFor="revision-content">
        <textarea
          id="revision-content"
          className={inputClass()}
          maxLength={1000}
          value={revision.content}
          onChange={(event) => set({ content: event.target.value })}
        />
      </Field>
      <Field label="Lý do" htmlFor="revision-reason" required>
        <textarea
          id="revision-reason"
          className={inputClass()}
          maxLength={1000}
          value={revision.reason}
          onChange={(event) => set({ reason: event.target.value })}
        />
      </Field>
    </Modal>
  )
}
