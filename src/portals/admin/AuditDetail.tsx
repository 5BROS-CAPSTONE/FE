import { tdClass, thClass } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import {
  actionLabel,
  actorLabel,
  auditFieldLabels,
  auditValueLabels,
  entityLabel,
  logTime,
  reasonLabel,
  recordChanges,
  recordRoleLabel,
  type AuditRecord,
} from './auditApi'

const show = (value: unknown): string =>
  value === undefined || value === null || value === ''
    ? '—'
    : typeof value === 'boolean'
      ? value
        ? 'Có'
        : 'Không'
      : Array.isArray(value)
        ? value.map(show).join(' · ') || '—'
        : typeof value === 'object'
          ? Object.entries(value as Record<string, unknown>)
              .map(([key, item]) => `${auditFieldLabels[key] ?? key}: ${show(item)}`)
              .join(', ')
          : (auditValueLabels[String(value)] ?? String(value))

interface AuditDetailProps {
  record: AuditRecord
  onClose: () => void
}

/** Hộp chi tiết một dòng nhật ký, dùng ở trang chi tiết tài khoản. */
export default function AuditDetail({ record, onClose }: AuditDetailProps) {
  const changes = recordChanges(record)
  return (
    <Modal
      tone="info"
      title={`${actionLabel(record.actionCode)} · ${entityLabel(record.entityType)}`}
      description={`${actorLabel(record)} · ${logTime(record.occurredAt)}`}
      onClose={onClose}
      footer={
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
      }
    >
      <dl className="mb-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-on-surface-variant">Người thực hiện</dt>
          <dd>
            {actorLabel(record)}
            {record.actorEmail && record.actorName && (
              <span className="block text-xs text-on-surface-variant">{record.actorEmail}</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-on-surface-variant">Vai trò</dt>
          <dd>{recordRoleLabel(record) || '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-on-surface-variant">Mã đối tượng</dt>
          <dd className="break-all font-mono text-xs">{record.entityKey}</dd>
        </div>
        <div>
          <dt className="text-xs text-on-surface-variant">Lý do</dt>
          <dd>{reasonLabel(record.reason) ?? '—'}</dd>
        </div>
      </dl>
      {changes.length ? (
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th className={thClass}>Trường</th>
              <th className={thClass}>Trước</th>
              <th className={thClass}>Sau</th>
            </tr>
          </thead>
          <tbody>
            {changes.map((change) => (
              <tr key={change.key}>
                <td className={tdClass}>{auditFieldLabels[change.key] ?? change.key}</td>
                <td className={`${tdClass} text-error`}>{show(change.before)}</td>
                <td className={`${tdClass} text-primary`}>{show(change.after)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-on-surface-variant">Sự kiện này không kèm thay đổi dữ liệu.</p>
      )}
    </Modal>
  )
}
