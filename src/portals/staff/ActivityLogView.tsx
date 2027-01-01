import { useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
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
import Skeleton from '@/components/ui/Skeleton'
import { pageIndex, useUrlFilter } from '@/hooks/useUrlFilter'
import { inputClass } from '@/features/operations/OperationUi'
import { RequestsContext } from '@/features/requests/requestsContext'
import { FleetContext } from '@/store/fleetContext'
import {
  actorLabel,
  auditActionLabels,
  emptyAuditFilter,
  entityLabel,
  listAuditRecords,
  logTime,
  recordRoleLabel,
  type AuditFilter,
  type AuditPage,
  type AuditRecord,
} from '@/portals/admin/auditApi'
import {
  changesOf,
  groupByDay,
  isMachineId,
  namesFrom,
  periodOf,
  periodStart,
  reasonText,
  resolveSearch,
  rowActor,
  sentence,
  summaryOf,
  timeOnly,
  type Names,
  type Period,
} from './activityLog'

const pageSize = 20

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
  USER_ACCOUNT: 'person',
  CUSTOMER_PROFILE: 'badge',
  ROLE: 'verified_user',
  SYSTEM_SETTING: 'settings_applications',
  NOTIFICATION: 'notifications',
  DSS_MODEL_VERSION: 'model_training',
  DSS_MODEL_DEPLOYMENT: 'model_training',
}
/** Việc có biểu tượng riêng, không theo loại đối tượng. */
const actionIcons: Record<string, string> = {
  LOGIN: 'login',
  LOGOUT: 'logout',
  LOGIN_FAILED: 'gpp_bad',
  ACCESS_DENIED: 'block',
  LOCK: 'lock',
  UNLOCK: 'lock_open',
  CHANGE_PASSWORD: 'key',
  RESET_PASSWORD: 'key',
  ISSUE_ACTIVATION_LINK: 'link',
}
const stopActions = [
  'REJECT',
  'CANCEL',
  'APPROVE_CANCELLATION',
  'DEACTIVATE',
  'DEACTIVATE_FIELD',
  'RETIRE',
  'LOCK',
  'LOGIN_FAILED',
  'ACCESS_DENIED',
]

const emptyPage: AuditPage = { items: [], totalElements: 0, totalPages: 0 }
const noFilter = {
  search: '',
  entityType: '',
  actionCode: '',
  actorRole: '',
  from: '',
  to: '',
  ticketId: '',
  actorId: '',
  trang: '1',
}

export interface QuickFilter {
  label: string
  entityType?: string
  actionCode?: string
}

interface ActivityLogProps {
  subtitle: string
  /** Nhóm hay xem, đặt sẵn thành nút. Loại còn lại nằm trong "Thêm bộ lọc". */
  quick: QuickFilter[]
  entityTypes: string[]
  /** Hành động không đưa vào bộ lọc, vì người xem không bao giờ thấy. */
  hiddenActions?: string[]
  searchHint: string
  demoNotice: string
  /** Bản demo có sẵn vài dòng để đọc. */
  demoRecords?: boolean
  emptyText: string
  /** Tài khoản đã biết tên, để thay cho mã máy. */
  people?: { id: string; name: string }[]
  /** Trang không có sẵn dữ liệu phiếu, drone… thì tự hỏi máy chủ tên của đối tượng. */
  lookup?: boolean
  /** Trang chi tiết của một tài khoản, chỉ có với người được xem tài khoản. */
  accountPath?: (id: string) => string
}

/** Khung nhật ký dùng chung cho Manager và Admin; mỗi trang chỉ khác phần được xem. */
export default function ActivityLog({
  subtitle,
  quick,
  entityTypes,
  hiddenActions = [],
  searchHint,
  demoNotice,
  demoRecords,
  emptyText,
  people,
  lookup,
  accountPath,
}: ActivityLogProps) {
  const { session, expire } = useAuth()
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'
  const requests = useContext(RequestsContext)?.data
  const fleet = useContext(FleetContext)?.data
  const [{ trang, ...filter }, setFilter] = useUrlFilter(noFilter)
  const page = pageIndex(trang)
  const [loaded, setLoaded] = useState({ key: '', ...emptyPage })
  const [fetching, setLoading] = useState(true)
  const [failedKey, setFailedKey] = useState('')
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [advanced, setAdvanced] = useState(false)
  const [opened, setOpened] = useState<string | null>(null)
  const suggestions = useId()

  const found = useMissingNames(!!lookup && mode === 'api', token, loaded.items)
  const names = useMemo(() => {
    const known = namesFrom(requests, fleet, loaded.items)
    for (const [id, item] of found) if (!known.has(id)) known.set(id, item)
    for (const person of people ?? []) known.set(person.id, { name: person.name })
    return known
  }, [requests, fleet, loaded.items, found, people])
  // Chuỗi ổn định, để tên vừa tải về không làm trang hỏi lại máy chủ khi bộ lọc không đổi.
  const query = JSON.stringify(resolveSearch(filter as AuditFilter, names))
  const key = `${page} ${query}`
  // Kết quả của bộ lọc khác thì không hiện, để không nhìn nhầm nhóm này ra nhóm kia.
  const result = loaded.key === key ? loaded : emptyPage
  const loading = fetching || (loaded.key !== key && failedKey !== key)

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      try {
        const next =
          mode === 'demo' && !demoRecords
            ? emptyPage
            : await listAuditRecords(mode, token, JSON.parse(query) as AuditFilter, page, pageSize)
        if (!active) return
        setLoaded({ ...next, key })
        setError('')
      } catch (failure) {
        if (!active) return
        if (failure instanceof ApiError && failure.status === 401) expire()
        else {
          setError(errorMessage(failure))
          setFailedKey(key)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    const timer = window.setTimeout(load, 250)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, page, key, mode, token, reload, expire, demoRecords])

  const update = (patch: Partial<typeof filter>) => {
    setFilter({ ...patch, trang: '1' })
    setOpened(null)
  }
  const clear = () => setFilter(noFilter)
  const turn = (step: number) => {
    setFilter({ trang: String(page + 1 + step) })
    setOpened(null)
    window.scrollTo({ top: 0 })
  }

  const now = new Date()
  const ticketName = filter.ticketId && (names.get(filter.ticketId)?.name ?? '')
  const actions = Object.entries(auditActionLabels)
    .filter(([value]) => !hiddenActions.includes(value))
    .sort(([, a], [, b]) => a.localeCompare(b, 'vi'))
  const hiddenCount = [
    filter.actorRole,
    filter.actionCode && !quick.some((item) => item.actionCode === filter.actionCode),
    filter.entityType && !quick.some((item) => item.entityType === filter.entityType),
    filter.from && periodOf(filter, now) === null,
    filter.to,
  ].filter(Boolean).length
  const filtered = Object.values(filter).some(Boolean)
  const doneBy = loaded.items.find((record) => record.actorId === filter.actorId)
  const person = doneBy ? actorLabel(doneBy) : (names.get(filter.actorId)?.name ?? 'người đã chọn')
  const first = page * pageSize + 1
  const actionChips = quick.some((item) => item.actionCode)

  return (
    <>
      <PageHeading
        title="Nhật ký hoạt động"
        subtitle={subtitle}
        actions={
          <Button variant="outline" icon="refresh" onClick={() => setReload((value) => value + 1)}>
            Tải lại
          </Button>
        }
      />
      {mode === 'demo' && <Notice tone="warning">{demoNotice}</Notice>}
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
                placeholder={searchHint}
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
            {quick.map((item) => (
              <button
                key={item.label}
                type="button"
                aria-pressed={
                  filter.entityType === (item.entityType ?? '') &&
                  (!actionChips || filter.actionCode === (item.actionCode ?? ''))
                }
                onClick={() =>
                  update({
                    entityType: item.entityType ?? '',
                    ...(actionChips && { actionCode: item.actionCode ?? '' }),
                  })
                }
              >
                {item.label}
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
                  {entityTypes.map((value) => (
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
            <button type="button" className="activity-pick" onClick={() => update({ ticketId: '' })}>
              Chỉ phiếu {ticketName || 'đã chọn'}
              <Icon name="close" size={16} />
              <span className="sr-only">Bỏ lọc phiếu</span>
            </button>
          )}
          {filter.actorId && (
            <button type="button" className="activity-pick" onClick={() => update({ actorId: '' })}>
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
                      account={accountPath && accountOf(record)}
                      accountPath={accountPath}
                      onToggle={() => setOpened((value) => (value === record.id ? null : record.id))}
                      onTicket={
                        record.ticketId && !filter.ticketId
                          ? () => update({ ...noFilter, ticketId: record.ticketId! })
                          : undefined
                      }
                      onPerson={
                        record.actorId && !filter.actorId
                          ? () => update({ ...noFilter, actorId: record.actorId! })
                          : undefined
                      }
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : loading && !loaded.key ? (
          <Loading>Đang tải nhật ký</Loading>
        ) : loading ? (
          <Skeleton>Đang tải nhật ký</Skeleton>
        ) : (
          !error && (
            <EmptyState icon="history" title={filtered ? 'Không có hoạt động nào khớp' : 'Chưa có hoạt động nào'}>
              {filtered ? 'Thử chọn khoảng thời gian dài hơn hoặc xoá bớt bộ lọc.' : emptyText}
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
  /** Tài khoản nên mở từ dòng này: tài khoản bị tác động, không có thì người làm. */
  account?: string
  accountPath?: (id: string) => string
  onTicket?: () => void
  onPerson?: () => void
}

const accountTypes = ['USER_ACCOUNT', 'CUSTOMER_PROFILE']
const accountOf = (record: AuditRecord) =>
  (accountTypes.includes(record.entityType) && isMachineId(record.entityKey) ? record.entityKey : record.actorId) ??
  undefined

/** Hỏi máy chủ tên của phiếu, drone… chưa biết: lấy từ các dòng nhật ký khác của chính đối tượng đó. */
function useMissingNames(enabled: boolean, token: string | undefined, records: AuditRecord[]) {
  const [found, setFound] = useState<Names>(new Map())
  const asked = useRef(new Set<string>())
  useEffect(() => {
    if (!enabled) return
    let active = true
    const known = namesFrom(undefined, undefined, records)
    const missing = new Map<string, boolean>()
    for (const { ticketId, entityKey, entityType } of records) {
      if (ticketId) missing.set(ticketId, true)
      if (isMachineId(entityKey) && ![...accountTypes, 'NOTIFICATION'].includes(entityType) && !missing.has(entityKey))
        missing.set(entityKey, entityType === 'TICKET')
    }
    for (const [id, isTicket] of missing) {
      if (known.has(id) || asked.current.has(id)) continue
      asked.current.add(id)
      listAuditRecords('api', token, { ...emptyAuditFilter, entityKey: id }, 0, 50)
        .then(({ items }) => {
          const name = namesFrom(undefined, undefined, items).get(id)?.name
          if (name && active)
            setFound((value) => new Map(value).set(id, { name, find: isTicket ? 'ticket' : 'entity' }))
          // Trang đổi trước khi có câu trả lời thì lần sau gặp lại sẽ hỏi lại.
          else if (!active) asked.current.delete(id)
        })
        // Không tra được tên thì dòng vẫn đọc được, chỉ thiếu tên.
        .catch(() => asked.current.delete(id))
    }
    return () => {
      active = false
    }
  }, [enabled, token, records])
  return found
}

function ActivityRow({ record, names, open, onToggle, account, accountPath, onTicket, onPerson }: ActivityRowProps) {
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
          <Icon name={actionIcons[record.actionCode] ?? icons[record.entityType] ?? 'history'} />
        </span>
        <span className="activity-text">
          <span>
            <strong>{rowActor(record)}</strong> {text} {name && <strong>{name}</strong>}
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
            {record.entityType === 'API' && (
              <div>
                <dt>Chức năng bị chặn</dt>
                <dd>{record.entityKey}</dd>
              </div>
            )}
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
          {(path || account || onTicket || onPerson) && (
            <div className="activity-actions">
              {path && (
                <Link to={path}>
                  <Icon name="open_in_new" size={18} />
                  Mở phiếu
                </Link>
              )}
              {account && accountPath && (
                <Link to={accountPath(account)}>
                  <Icon name="manage_accounts" size={18} />
                  Mở tài khoản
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
