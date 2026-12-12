import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { ApiError, errorMessage } from '@/auth/api'
import { inputClass, Notice, PageIntro, Panel, tableClass, tdClass, thClass } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import { Badge, EmptyState, type BadgeTone } from './AdminUi'
import { formatDateTime } from './adminHelpers'
import {
  actionLabel,
  actorLabel,
  actorRoleLabel,
  auditActionLabels,
  auditEntityLabels,
  auditFieldLabels,
  emptyAuditFilter,
  entityLabel,
  listAuditRecords,
  reasonLabel,
  recordChanges,
  type AuditFilter,
  type AuditPage,
  type AuditRecord,
} from './auditApi'

const actionTone: Record<string, BadgeTone> = {
  CREATE: 'success',
  ACTIVATE: 'success',
  ACTIVATE_ACCOUNT: 'success',
  REACTIVATE: 'success',
  UNLOCK: 'success',
  LOGIN: 'muted',
  LOGOUT: 'muted',
  UPDATE: 'info',
  ASSIGN_ROLES: 'info',
  REPLACE_BOUNDARY: 'info',
  ISSUE_ACTIVATION_LINK: 'info',
  CHANGE_PASSWORD: 'warning',
  RESET_PASSWORD: 'warning',
  RETIRE: 'warning',
  LOGIN_FAILED: 'danger',
  LOCK: 'danger',
  DEACTIVATE: 'danger',
}

const pageSize = 20

const show = (value: unknown): string =>
  value === undefined || value === null || value === ''
    ? '—'
    : Array.isArray(value)
      ? value.map(show).join(' · ') || '—'
      : typeof value === 'object'
        ? Object.entries(value as Record<string, unknown>)
            .map(([key, item]) => `${auditFieldLabels[key] ?? key}: ${show(item)}`)
            .join(', ')
        : String(value)

export default function AuditLogPage() {
  const { session, expire } = useAuth()
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'
  const [filter, setFilter] = useState<AuditFilter>(emptyAuditFilter)
  const [page, setPage] = useState(0)
  const [result, setResult] = useState<AuditPage>({ items: [], totalElements: 0, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [selected, setSelected] = useState<AuditRecord | null>(null)

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      try {
        const next = await listAuditRecords(mode, token, filter, page, pageSize)
        if (active) {
          setResult(next)
          setError('')
        }
      } catch (failure) {
        if (!active) return
        if (failure instanceof ApiError && failure.status === 401) expire()
        else setError(errorMessage(failure))
      } finally {
        if (active) setLoading(false)
      }
    }
    const timer = window.setTimeout(load, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [filter, page, mode, token, reload, expire])

  const update = (patch: Partial<AuditFilter>) => {
    setFilter((value) => ({ ...value, ...patch }))
    setPage(0)
  }
  const pages = Math.max(1, result.totalPages)

  return (
    <>
      <PageIntro
        eyebrow="Người dùng và truy cập"
        title="Nhật ký thao tác"
        description="Ai đã làm gì, lúc nào, trên đối tượng nào, ở mọi vai trò. Nhật ký chỉ đọc, không sửa hay xoá được."
        actions={
          <Button variant="outline" icon="refresh" onClick={() => setReload((value) => value + 1)}>
            Tải lại
          </Button>
        }
      />
      {mode === 'demo' && (
        <Notice tone="warning">
          Chế độ demo không có máy chủ ghi nhật ký, nên ở đây chỉ có các thao tác cấu hình bạn làm trong phiên này. Chạy
          với BE thật để xem đăng nhập, tài khoản, khu vực canh tác và đội bay của mọi vai trò.
        </Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <Panel title="Sự kiện" aside={`${result.totalElements} sự kiện`}>
        <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto_auto_auto]">
          <input
            aria-label="Tìm trong nhật ký"
            className={inputClass}
            placeholder="Tìm theo người thực hiện, mã đối tượng, lý do…"
            maxLength={120}
            value={filter.search}
            onChange={(event) => update({ search: event.target.value })}
          />
          <select
            aria-label="Lọc loại đối tượng"
            className={inputClass}
            value={filter.entityType}
            onChange={(event) => update({ entityType: event.target.value })}
          >
            <option value="">Mọi đối tượng</option>
            {Object.entries(auditEntityLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc hành động"
            className={inputClass}
            value={filter.actionCode}
            onChange={(event) => update({ actionCode: event.target.value })}
          >
            <option value="">Mọi hành động</option>
            {Object.entries(auditActionLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <input
            aria-label="Từ ngày"
            type="date"
            className={inputClass}
            value={filter.from}
            max={filter.to || undefined}
            onChange={(event) => update({ from: event.target.value })}
          />
          <input
            aria-label="Đến ngày"
            type="date"
            className={inputClass}
            value={filter.to}
            min={filter.from || undefined}
            onChange={(event) => update({ to: event.target.value })}
          />
          <Button variant="outline" onClick={() => update(emptyAuditFilter)}>
            Xoá lọc
          </Button>
        </div>
        {loading && !result.items.length ? (
          <p role="status" className="p-5 text-center text-sm">
            Đang tải nhật ký…
          </p>
        ) : result.items.length ? (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead>
                <tr>
                  {['Thời điểm', 'Người thực hiện', 'Hành động', 'Đối tượng', 'Lý do', ''].map((label) => (
                    <th key={label} className={thClass}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.items.map((record) => (
                  <tr key={record.id}>
                    <td className={`${tdClass} whitespace-nowrap`}>{formatDateTime(record.occurredAt)}</td>
                    <td className={tdClass}>
                      {record.actorId ? (
                        <Link
                          to={`/admin/tai-khoan/${record.actorId}`}
                          className="font-semibold text-primary hover:underline"
                        >
                          {actorLabel(record)}
                        </Link>
                      ) : (
                        <span className="text-on-surface-variant">{actorLabel(record)}</span>
                      )}
                      {record.actorRoles.length > 0 && (
                        <small className="block text-on-surface-variant">{actorRoleLabel(record.actorRoles)}</small>
                      )}
                    </td>
                    <td className={tdClass}>
                      <Badge tone={actionTone[record.actionCode]}>{actionLabel(record.actionCode)}</Badge>
                    </td>
                    <td className={tdClass}>
                      <span className="block text-xs text-on-surface-variant">{entityLabel(record.entityType)}</span>
                      <span className="break-all font-mono text-xs">{record.entityKey}</span>
                    </td>
                    <td className={`${tdClass} max-w-xs text-on-surface-variant`}>
                      {reasonLabel(record.reason) ?? '—'}
                    </td>
                    <td className={`${tdClass} whitespace-nowrap text-right`}>
                      <Button variant="secondary" onClick={() => setSelected(record)}>
                        Chi tiết
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="history" title="Chưa có sự kiện phù hợp">
            Đăng nhập, thay đổi tài khoản, khu vực canh tác và đội bay của mọi vai trò đều được ghi ở đây.
          </EmptyState>
        )}
        <div className="flex items-center justify-end gap-3 border-t border-outline-variant/30 p-4">
          <Button variant="outline" disabled={loading || page === 0} onClick={() => setPage((value) => value - 1)}>
            Trước
          </Button>
          <span className="text-sm">
            Trang {page + 1} / {pages}
          </span>
          <Button
            variant="outline"
            disabled={loading || page + 1 >= pages}
            onClick={() => setPage((value) => value + 1)}
          >
            Sau
          </Button>
        </div>
      </Panel>
      {selected && <AuditDetail record={selected} onClose={() => setSelected(null)} />}
    </>
  )
}

export function AuditDetail({ record, onClose }: { record: AuditRecord; onClose: () => void }) {
  const changes = recordChanges(record)
  return (
    <Modal
      tone="info"
      title={`${actionLabel(record.actionCode)} · ${entityLabel(record.entityType)}`}
      description={`${actorLabel(record)} · ${formatDateTime(record.occurredAt)}`}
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
          <dd>{actorRoleLabel(record.actorRoles) || '—'}</dd>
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
