import { useContext, useEffect, useId, useMemo, useState } from 'react'
import Loading from '@/components/ui/Loading'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { ApiError, errorMessage } from '@/auth/api'
import { roleLabels } from '@/auth/model'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import Segmented from '@/components/ui/Segmented'
import { inputClass } from '@/features/operations/OperationUi'
import { RequestsContext } from '@/features/requests/requestsContext'
import { FleetContext } from '@/store/fleetContext'
import {
  accountActionCodes,
  actorLabel,
  auditActionLabels,
  emptyAuditFilter,
  entityLabel,
  listAuditRecords,
  logTime,
  operationEntityTypes,
  recordRoleLabel,
  type AuditFilter,
  type AuditPage,
  type AuditRecord,
} from '@/portals/admin/auditApi'
import {
  changesOf,
  groupByDay,
  namesFrom,
  periodOf,
  periodStart,
  reasonText,
  resolveSearch,
  sentence,
  summaryOf,
  timeOnly,
  type Names,
  type Period,
} from './activityLog'

const pageSize = 20

/** Nhóm hay xem, đặt sẵn thành nút. Loại còn lại nằm trong "Thêm bộ lọc". */
const quickTypes = [
  { value: '', label: 'Tất cả' },
  { value: 'TICKET', label: 'Phiếu' },
  { value: 'FIELD', label: 'Cánh đồng' },
  { value: 'DRONE', label: 'Drone' },
  { value: 'BATTERY', label: 'Pin' },
  { value: 'FLIGHT_RECORD', label: 'Lượt bay' },
]
const periods: { value: Period; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'week', label: '7 ngày' },
  { value: 'month', label: '30 ngày' },
  { value: 'all', label: 'Tất cả' },
]
const icons: Record<string, string> = {
  TICKET: 'description',
  FIELD: 'crop_free',
  DRONE: 'flight',
  BATTERY: 'battery_charging_full',
  BATTERY_IMPORT: 'battery_charging_full',
  FLIGHT_RECORD: 'flight_takeoff',
  UAV_PROFILE: 'flight',
  MISSION_TYPE: 'category',
  OPERATING_CONFIG: 'settings',
}
const stopActions = ['REJECT', 'CANCEL', 'APPROVE_CANCELLATION', 'DEACTIVATE', 'DEACTIVATE_FIELD', 'RETIRE']

const emptyPage: AuditPage = { items: [], totalElements: 0, totalPages: 0 }

/** Nhật ký cho Manager: máy chủ chỉ trả phần nghiệp vụ, không có đăng nhập và tài khoản. */
export default function ActivityLogPage() {
  const { session, expire } = useAuth()
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'
  const requests = useContext(RequestsContext)?.data
  const fleet = useContext(FleetContext)?.data
  const [filter, setFilter] = useState<AuditFilter>(emptyAuditFilter)
  const [person, setPerson] = useState('')
  const [page, setPage] = useState(0)
  const [result, setResult] = useState<AuditPage>(emptyPage)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [advanced, setAdvanced] = useState(false)
  const [opened, setOpened] = useState<string | null>(null)
  const suggestions = useId()

  const names = useMemo(() => namesFrom(requests, fleet, result.items), [requests, fleet, result.items])
  // Chuỗi ổn định, để tên vừa tải về không làm trang hỏi lại máy chủ khi bộ lọc không đổi.
  const query = JSON.stringify(resolveSearch(filter, names))

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      try {
        const next =
          mode === 'demo'
            ? emptyPage
            : await listAuditRecords(mode, token, JSON.parse(query) as AuditFilter, page, pageSize)
        if (!active) return
        setResult(next)
        setError('')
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
  }, [query, page, mode, token, reload, expire])

  const update = (patch: Partial<AuditFilter>) => {
    setFilter((value) => ({ ...value, ...patch }))
    setPage(0)
    setOpened(null)
  }
  const clear = () => update({ ...emptyAuditFilter, ticketId: undefined, actorId: undefined })
  const turn = (step: number) => {
    setPage((value) => value + step)
    setOpened(null)
    window.scrollTo({ top: 0 })
  }

  const now = new Date()
  const ticketName = filter.ticketId && (names.get(filter.ticketId)?.name ?? '')
  const actions = Object.entries(auditActionLabels)
    .filter(([value]) => !accountActionCodes.includes(value) && value !== 'MARK_READ')
    .sort(([, a], [, b]) => a.localeCompare(b, 'vi'))
  const hiddenCount = [
    filter.actorRole,
    filter.actionCode,
    filter.entityType && !quickTypes.some((type) => type.value === filter.entityType),
    filter.from && periodOf(filter, now) === null,
    filter.to,
  ].filter(Boolean).length
  const filtered = JSON.stringify({ ...emptyAuditFilter, ...filter }) !== JSON.stringify(emptyAuditFilter)
  const first = page * pageSize + 1

  return (
    <>
      <PageHeading
        title="Nhật ký hoạt động"
        subtitle="Ai đã làm gì, lúc nào trên phiếu, cánh đồng, drone và pin."
        actions={
          <Button variant="outline" icon="refresh" onClick={() => setReload((value) => value + 1)}>
            Tải lại
          </Button>
        }
      />
      {mode === 'demo' && (
        <Notice tone="warning">Chế độ demo không có máy chủ ghi nhật ký. Đăng nhập tài khoản thật để xem.</Notice>
      )}
      {error && (
        <Notice tone="error" alert>
          {error}
        </Notice>
      )}
      <section className="activity-log" aria-label="Các hoạt động">
        <div className="activity-tools">
          <div className="activity-tools-main">
            <label className="activity-search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="Tìm trong nhật ký"
                className={inputClass}
                placeholder="Tên người làm, mã phiếu, cánh đồng, serial…"
                maxLength={120}
                list={suggestions}
                value={filter.search}
                onChange={(event) => update({ search: event.target.value })}
              />
              <datalist id={suggestions}>
                {[...names].map(([id, item]) => item.find && <option key={id} value={item.name} />)}
              </datalist>
            </label>
            <Segmented
              name="activity-period"
              label="Khoảng thời gian"
              options={periods}
              value={periodOf(filter, now)}
              onChange={(period) => update({ from: periodStart(period, now), to: '' })}
            />
            <Button
              variant="outline"
              icon="tune"
              aria-expanded={advanced}
              onClick={() => setAdvanced((value) => !value)}
            >
              Thêm bộ lọc{hiddenCount ? ` (${hiddenCount})` : ''}
            </Button>
          </div>
          <div className="ui-chips" role="group" aria-label="Loại hoạt động">
            {quickTypes.map((type) => (
              <button
                key={type.value}
                type="button"
                aria-pressed={filter.entityType === type.value}
                onClick={() => update({ entityType: type.value })}
              >
                {type.label}
              </button>
            ))}
          </div>
          {advanced && (
            <div className="activity-advanced">
              <label>
                <span>Vai trò người làm</span>
                <select
                  className={inputClass}
                  value={filter.actorRole}
                  onChange={(event) => update({ actorRole: event.target.value as AuditFilter['actorRole'] })}
                >
                  <option value="">Mọi vai trò</option>
                  {Object.entries(roleLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Loại đối tượng</span>
                <select
                  className={inputClass}
                  value={filter.entityType}
                  onChange={(event) => update({ entityType: event.target.value })}
                >
                  <option value="">Mọi loại</option>
                  {operationEntityTypes.map((value) => (
                    <option key={value} value={value}>
                      {entityLabel(value)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Hành động</span>
                <select
                  className={inputClass}
                  value={filter.actionCode}
                  onChange={(event) => update({ actionCode: event.target.value })}
                >
                  <option value="">Mọi hành động</option>
                  {actions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Từ ngày</span>
                <input
                  type="date"
                  className={inputClass}
                  value={filter.from}
                  max={filter.to || undefined}
                  onChange={(event) => update({ from: event.target.value })}
                />
              </label>
              <label>
                <span>Đến ngày</span>
                <input
                  type="date"
                  className={inputClass}
                  value={filter.to}
                  min={filter.from || undefined}
                  onChange={(event) => update({ to: event.target.value })}
                />
              </label>
            </div>
          )}
        </div>
        <div className="activity-status">
          <p role="status">
            {loading
              ? 'Đang tải…'
              : result.totalElements
                ? `${first}–${first + result.items.length - 1} trong ${result.totalElements} hoạt động`
                : 'Không có hoạt động'}
          </p>
          {filter.ticketId && (
            <button type="button" className="activity-pick" onClick={() => update({ ticketId: undefined })}>
              Chỉ phiếu {ticketName || 'đã chọn'}
              <Icon name="close" size={16} />
              <span className="sr-only">Bỏ lọc phiếu</span>
            </button>
          )}
          {filter.actorId && (
            <button type="button" className="activity-pick" onClick={() => update({ actorId: undefined })}>
              Chỉ {person}
              <Icon name="close" size={16} />
              <span className="sr-only">Bỏ lọc người làm</span>
            </button>
          )}
          {filtered && (
            <button type="button" className="activity-clear" onClick={clear}>
              Xoá hết bộ lọc
            </button>
          )}
        </div>
        {result.items.length ? (
          <div aria-busy={loading}>
            {groupByDay(result.items, now).map((group) => (
              <section key={group.day} aria-label={group.label}>
                <h2 className="activity-day">{group.label}</h2>
                <ul>
                  {group.records.map((record) => (
                    <ActivityRow
                      key={record.id}
                      record={record}
                      names={names}
                      open={opened === record.id}
                      onToggle={() => setOpened((value) => (value === record.id ? null : record.id))}
                      onTicket={
                        record.ticketId && !filter.ticketId
                          ? () => update({ ...emptyAuditFilter, actorId: undefined, ticketId: record.ticketId! })
                          : undefined
                      }
                      onPerson={
                        record.actorId && !filter.actorId
                          ? () => {
                              setPerson(actorLabel(record))
                              update({ ...emptyAuditFilter, ticketId: undefined, actorId: record.actorId! })
                            }
                          : undefined
                      }
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : loading ? (
          <Loading>Đang tải nhật ký</Loading>
        ) : (
          !error && (
            <EmptyState icon="history" title={filtered ? 'Không có hoạt động nào khớp' : 'Chưa có hoạt động nào'}>
              {filtered
                ? 'Thử chọn khoảng thời gian dài hơn hoặc xoá bớt bộ lọc.'
                : 'Khi có người thao tác trên phiếu, cánh đồng, drone hoặc pin thì sẽ hiện ở đây.'}
            </EmptyState>
          )
        )}
        {result.totalPages > 1 && (
          <div className="activity-pages">
            <Button variant="outline" disabled={loading || page === 0} onClick={() => turn(-1)}>
              Trang trước
            </Button>
            <span>
              Trang {page + 1} / {result.totalPages}
            </span>
            <Button variant="outline" disabled={loading || page + 1 >= result.totalPages} onClick={() => turn(1)}>
              Trang sau
            </Button>
          </div>
        )}
      </section>
    </>
  )
}

interface ActivityRowProps {
  record: AuditRecord
  names: Names
  open: boolean
  onToggle: () => void
  onTicket?: () => void
  onPerson?: () => void
}

function ActivityRow({ record, names, open, onToggle, onTicket, onPerson }: ActivityRowProps) {
  const details = useId()
  const { text, name } = sentence(record, names)
  const changes = changesOf(record, names)
  const summary = summaryOf(record, changes)
  const reason = reasonText(record)
  const path = record.ticketId ? names.get(record.ticketId)?.path : undefined
  return (
    <li className="activity-row">
      <button type="button" aria-expanded={open} aria-controls={open ? details : undefined} onClick={onToggle}>
        <span className="activity-icon" data-stop={stopActions.includes(record.actionCode) || undefined}>
          <Icon name={icons[record.entityType] ?? 'history'} />
        </span>
        <span className="activity-text">
          <span>
            <strong>{actorLabel(record)}</strong> {text} {name && <strong>{name}</strong>}
          </span>
          {summary && <small>{summary}</small>}
        </span>
        <span className="activity-role">{recordRoleLabel(record)}</span>
        <time dateTime={record.occurredAt}>{timeOnly(record.occurredAt)}</time>
        <Icon name="expand_more" className="activity-arrow" />
      </button>
      {open && (
        <div id={details} className="activity-details">
          <dl>
            <div>
              <dt>Người làm</dt>
              <dd>
                {actorLabel(record)}
                {record.actorName && record.actorEmail && <small>{record.actorEmail}</small>}
              </dd>
            </div>
            <div>
              <dt>Vai trò</dt>
              <dd>{recordRoleLabel(record) || '—'}</dd>
            </div>
            <div>
              <dt>Thời điểm</dt>
              <dd>{logTime(record.occurredAt)}</dd>
            </div>
            {reason && (
              <div>
                <dt>Lý do</dt>
                <dd>{reason}</dd>
              </div>
            )}
          </dl>
          {changes.length > 0 && (
            <div className="activity-changes">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Thông tin</th>
                    {record.before && <th scope="col">Trước</th>}
                    <th scope="col">{record.before ? 'Sau' : 'Nội dung'}</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((change) => (
                    <tr key={change.key}>
                      <th scope="row">{change.label}</th>
                      {record.before && <td className="activity-before">{change.before}</td>}
                      <td>{change.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(path || onTicket || onPerson) && (
            <div className="activity-actions">
              {path && (
                <Link to={path}>
                  <Icon name="open_in_new" size={18} />
                  Mở phiếu
                </Link>
              )}
              {onTicket && (
                <button type="button" onClick={onTicket}>
                  <Icon name="filter_alt" size={18} />
                  Xem cả phiếu này
                </button>
              )}
              {onPerson && (
                <button type="button" onClick={onPerson}>
                  <Icon name="person" size={18} />
                  Xem việc của người này
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  )
}
