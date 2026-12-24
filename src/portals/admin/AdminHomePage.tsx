import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { ApiError, errorMessage } from '@/auth/api'
import { roleLabels, type AuthUser } from '@/auth/model'
import { isGroup } from '@/app/navigation'
import { Notice, Panel } from '@/features/operations/OperationUi'
import Icon from '@/components/ui/Icon'
import { backendRoles, listAllAccounts } from './accountsApi'
import { adminNavigation } from './navigation'
import { Badge } from '@/components/ui/Badge'
import { formatDuration, formatRelative, initials } from './adminHelpers'
import {
  greeting,
  percent,
  refreshIntervalMs,
  summarizeAccounts,
  useLiveData,
  useNow,
  type AccountSummary,
} from './adminOverview'
import { deploymentStatus, listModels } from './adminPreview'
import { getOperatingConfig } from './operatingConfigApi'
import { listMissionTypes } from './missionTypesApi'
import {
  actionLabel,
  actorLabel,
  emptyAuditFilter,
  entityLabel,
  listAuditRecords,
  recordRoleLabel,
  type AuditRecord,
} from './auditApi'

interface Overview {
  accounts: AccountSummary
  totalOnServer: number
  truncated: boolean
  config: {
    missionTypes: number
    missionTypesTotal: number
    activeConfig?: number
    models: number
    activeDeployments: number
    waitingReview: number
    recent: AuditRecord[]
    recentTotal: number
    auditUnavailable: boolean
  }
}

interface Attention {
  to: string
  text: string
  tone: 'danger' | 'warning' | 'info'
}

export default function AdminHomePage() {
  const { session, expire } = useAuth()
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'

  const load = useCallback(async (): Promise<Overview> => {
    const [all, types, operating, catalog, audit] = await Promise.all([
      listAllAccounts(mode, token),
      listMissionTypes(mode, token),
      getOperatingConfig(mode, token),
      listModels(),
      // Nhật ký lỗi (ví dụ BE chưa có API) không được làm hỏng cả màn Tổng quan.
      listAuditRecords(mode, token, emptyAuditFilter, 0, 6).catch((failure: unknown) => {
        if (failure instanceof ApiError && failure.status === 401) throw failure
        return null
      }),
    ])
    const statuses = catalog.deployments.map(deploymentStatus)
    return {
      accounts: summarizeAccounts(all.items, Date.now()),
      totalOnServer: all.totalElements,
      truncated: all.truncated,
      config: {
        missionTypes: types.filter((item) => item.active).length,
        missionTypesTotal: types.length,
        activeConfig: operating.current?.versionNo,
        models: catalog.models.length,
        activeDeployments: statuses.filter((status) => status === 'ACTIVE').length,
        waitingReview: statuses.filter((status) => status === 'WAITING_REVIEW').length,
        recent: audit?.items ?? [],
        recentTotal: audit?.totalElements ?? 0,
        auditUnavailable: audit === null,
      },
    }
  }, [mode, token])

  const live = useLiveData(load, refreshIntervalMs)
  const now = useNow()
  const unauthorized = live.error instanceof ApiError && live.error.status === 401

  useEffect(() => {
    if (unauthorized) expire()
  }, [unauthorized, expire])

  const data = live.data
  const accounts = data?.accounts
  const config = data?.config
  const connected = !live.error

  const attention: Attention[] = [
    accounts &&
      accounts.activeAdmins <= 1 && {
        to: '/admin/tai-khoan',
        tone: 'danger' as const,
        text:
          accounts.activeAdmins === 1
            ? 'Chỉ còn 1 quản trị viên đang hoạt động. Nên cấp thêm một người dự phòng.'
            : 'Không có quản trị viên nào đang hoạt động.',
      },
    accounts &&
      accounts.pendingActivation > 0 && {
        to: '/admin/tai-khoan',
        tone: 'warning' as const,
        text: `${accounts.pendingActivation} khách hàng chưa kích hoạt tài khoản.`,
      },
    accounts &&
      accounts.disabled > 0 && {
        to: '/admin/tai-khoan',
        tone: 'info' as const,
        text: `${accounts.disabled} tài khoản đang bị khóa.`,
      },
    config &&
      !config.activeConfig && {
        to: '/admin/thiet-lap',
        tone: 'warning' as const,
        text: 'Expert chưa nhập thiết lập vận hành.',
      },
    config &&
      !config.missionTypes && {
        to: '/admin/loai-nhiem-vu',
        tone: 'warning' as const,
        text: 'Chưa có loại nhiệm vụ đang dùng cho khách đặt.',
      },
    config &&
      config.waitingReview > 0 && {
        to: '/admin/model',
        tone: 'info' as const,
        text: `${config.waitingReview} cấu hình model đang chờ Expert rà soát.`,
      },
  ].filter((item): item is Attention => !!item)

  const readiness = config
    ? [
        { label: 'Có loại nhiệm vụ đang dùng', ok: config.missionTypes > 0, to: '/admin/loai-nhiem-vu' },
        { label: 'Expert đã nhập thiết lập vận hành', ok: !!config.activeConfig, to: '/admin/thiet-lap' },
        { label: 'Đã đăng ký model DSS', ok: config.models > 0, to: '/admin/model' },
        { label: 'Có cấu hình model đang kích hoạt', ok: config.activeDeployments > 0, to: '/admin/model' },
      ]
    : []
  const ready = readiness.filter((item) => item.ok).length

  const sessionLeft = session ? new Date(session.expiresAt).getTime() - now : 0
  const trend = accounts ? accounts.newLast7 - accounts.newPrevious7 : 0

  return (
    <>
      <section className="workspace-welcome">
        <p className="site-eyebrow">
          <span className="status-dot" />
          SYSTEM CONTROL CENTER
        </p>
        <h1>
          {greeting(new Date(now).getHours())},
          <br />
          {session?.user.fullName}.
        </h1>
        <p>
          {new Date(now).toLocaleDateString('vi-VN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
          {' · '}
          <span className="tabular-nums">{new Date(now).toLocaleTimeString('vi-VN')}</span>
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-2 rounded-full bg-on-primary/10 px-3 py-1.5" role="status">
            <span
              className={`h-2 w-2 rounded-full ${
                live.paused ? 'bg-outline' : connected ? 'animate-pulse bg-primary-fixed' : 'bg-error'
              }`}
            />
            {live.paused ? 'Đã tạm dừng' : connected ? 'Trực tiếp' : 'Mất kết nối'}
            {live.updatedAt && ` · cập nhật ${formatRelative(new Date(live.updatedAt).toISOString(), now)}`}
          </span>
          <button
            type="button"
            onClick={live.refresh}
            disabled={live.refreshing}
            className="inline-flex items-center gap-1 rounded-full bg-on-primary/10 px-3 py-1.5 font-semibold hover:bg-on-primary/20 disabled:opacity-60"
          >
            <Icon name="refresh" size={16} className={live.refreshing ? 'animate-spin' : ''} />
            {live.refreshing ? 'Đang làm mới…' : 'Làm mới'}
          </button>
          <button
            type="button"
            onClick={() => live.setPaused(!live.paused)}
            aria-pressed={live.paused}
            className="inline-flex items-center gap-1 rounded-full bg-on-primary/10 px-3 py-1.5 font-semibold hover:bg-on-primary/20"
          >
            <Icon name={live.paused ? 'play_arrow' : 'pause'} size={16} />
            {live.paused ? 'Tiếp tục tự cập nhật' : `Tự cập nhật mỗi ${refreshIntervalMs / 1000} giây`}
          </button>
        </div>
        <div className="workspace-welcome-icon">
          <Icon name="verified_user" size={45} />
        </div>
      </section>

      {live.error !== null && !unauthorized && (
        <Notice tone="error">
          Không lấy được số liệu mới: {errorMessage(live.error)}
          {data && ' Đang hiện số liệu của lần cập nhật trước.'}
        </Notice>
      )}
      {data?.truncated && (
        <Notice tone="warning">
          Hệ thống có {data.totalOnServer} tài khoản, số liệu bên dưới chỉ tính trên {accounts?.total} tài khoản đầu
          tiên.
        </Notice>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-3 2xl:grid-cols-6">
        <Kpi
          icon="group"
          label="Tổng tài khoản"
          value={accounts?.total}
          note={accounts && `+${accounts.newLast7} trong 7 ngày`}
          to="/admin/tai-khoan"
        />
        <Kpi
          icon="how_to_reg"
          label="Đang hoạt động"
          value={accounts?.active}
          note={accounts && `${percent(accounts.active, accounts.total)}% tổng số`}
          to="/admin/tai-khoan"
        />
        <Kpi
          icon="badge"
          label="Nhân viên nội bộ"
          value={accounts?.staff}
          note={accounts && `${accounts.activeAdmins} quản trị viên hoạt động`}
          to="/admin/tai-khoan"
        />
        <Kpi
          icon="storefront"
          label="Khách hàng"
          value={accounts?.customers}
          note={accounts && `${percent(accounts.customers, accounts.total)}% tổng số`}
          to="/admin/tai-khoan"
        />
        <Kpi
          icon="mark_email_unread"
          label="Chờ kích hoạt"
          value={accounts?.pendingActivation}
          note="Khách chưa mở link"
          to="/admin/tai-khoan"
          tone={accounts?.pendingActivation ? 'warning' : undefined}
        />
        <Kpi
          icon="lock"
          label="Đang bị khóa"
          value={accounts?.disabled}
          note={accounts && `${percent(accounts.disabled, accounts.total)}% tổng số`}
          to="/admin/tai-khoan"
          tone={accounts?.disabled ? 'danger' : undefined}
        />
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-[3fr_2fr]">
        <Panel
          title="Tài khoản mới 14 ngày qua"
          aside={
            accounts && (
              <span className="inline-flex items-center gap-1">
                <Icon
                  name={trend > 0 ? 'trending_up' : trend < 0 ? 'trending_down' : 'trending_flat'}
                  size={16}
                  className={trend > 0 ? 'text-primary' : trend < 0 ? 'text-error' : ''}
                />
                {trend === 0 ? 'Bằng tuần trước' : `${trend > 0 ? '+' : ''}${trend} so với tuần trước`}
              </span>
            )
          }
        >
          <div className="p-5">
            <div className="mb-4 flex flex-wrap gap-6 text-sm">
              <Figure label="7 ngày qua" value={accounts?.newLast7} />
              <Figure label="7 ngày trước đó" value={accounts?.newPrevious7} />
              <Figure label="30 ngày qua" value={accounts?.newLast30} />
              <Figure label="Cập nhật trong 24 giờ" value={accounts?.updatedLast24h} />
            </div>
            {accounts ? <DailyChart days={accounts.daily} /> : <Skeleton className="h-40" />}
          </div>
        </Panel>

        <Panel title="Cơ cấu vai trò" aside={accounts && `${accounts.total} tài khoản`}>
          <div className="p-5">
            {accounts ? (
              <>
                <StatusBar accounts={accounts} />
                <ul className="mt-5 space-y-3">
                  {backendRoles.map((role) => {
                    const value = accounts.byRole[role] ?? 0
                    return (
                      <li key={role} className="grid grid-cols-[9.5rem_1fr_4.5rem] items-center gap-3 text-sm">
                        <Link to="/admin/tai-khoan" className="truncate hover:text-primary">
                          {roleLabels[role]}
                        </Link>
                        <span
                          className="h-2 overflow-hidden rounded-full bg-surface-container-low"
                          title={`${roleLabels[role]}: ${value} tài khoản`}
                        >
                          <span
                            className="block h-full rounded-full bg-primary transition-[width] duration-500"
                            style={{ width: `${percent(value, accounts.total)}%` }}
                          />
                        </span>
                        <span className="text-right tabular-nums">
                          <span className="font-semibold">{value}</span>
                          <span className="ml-1 text-xs text-on-surface-variant">
                            {percent(value, accounts.total)}%
                          </span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </>
            ) : (
              <Skeleton className="h-56" />
            )}
          </div>
        </Panel>
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-3">
        <Panel title="Cần chú ý" aside={data && `${attention.length} mục`}>
          <ul className="divide-y divide-outline-variant/30">
            {!data ? (
              <li className="p-5">
                <Skeleton className="h-24" />
              </li>
            ) : attention.length ? (
              attention.map((item) => (
                <li key={item.text}>
                  <Link
                    to={item.to}
                    className="flex items-start gap-3 px-5 py-3 text-sm hover:bg-surface-container-low"
                  >
                    <Icon
                      name={item.tone === 'danger' ? 'error' : item.tone === 'warning' ? 'warning' : 'info'}
                      size={18}
                      className={`mt-0.5 ${
                        item.tone === 'danger'
                          ? 'text-error'
                          : item.tone === 'warning'
                            ? 'text-on-warning-container'
                            : 'text-tertiary'
                      }`}
                    />
                    <span className="flex-1">{item.text}</span>
                    <Icon name="chevron_right" size={18} className="text-on-surface-variant" />
                  </Link>
                </li>
              ))
            ) : (
              <li className="flex items-center gap-3 px-5 py-4 text-sm text-on-surface-variant">
                <Icon name="task_alt" size={18} className="text-primary" />
                Không có việc cần xử lý.
              </li>
            )}
          </ul>
        </Panel>

        <Panel title="Tài khoản mới tạo" aside={<ViewAll to="/admin/tai-khoan" />}>
          <PeopleList users={accounts?.recentCreated} time="createdAt" now={now} empty="Chưa có tài khoản nào." />
        </Panel>

        <Panel title="Vừa được cập nhật" aside={<ViewAll to="/admin/tai-khoan" />}>
          <PeopleList
            users={accounts?.recentUpdated}
            time="updatedAt"
            now={now}
            empty="Chưa có tài khoản nào được sửa sau khi tạo."
          />
        </Panel>
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-3">
        <Panel title="Tình trạng kết nối">
          <dl className="divide-y divide-outline-variant/30 text-sm">
            <Row
              label="Máy chủ"
              value={
                <Badge tone={live.updatedAt === null && !live.error ? 'muted' : connected ? 'success' : 'danger'}>
                  {live.updatedAt === null && !live.error ? 'Đang kiểm tra' : connected ? 'Kết nối tốt' : 'Lỗi'}
                </Badge>
              }
            />
            <Row label="Thời gian phản hồi" value={live.latency === null ? '…' : `${live.latency} ms`} />
            <Row label="Nguồn dữ liệu" value={mode === 'demo' ? 'Demo trong trình duyệt' : 'API backend'} />
            <Row label="Phiên đăng nhập còn" value={sessionLeft > 0 ? formatDuration(sessionLeft) : 'Đã hết hạn'} />
            <Row
              label="Lần cập nhật cuối"
              value={live.updatedAt ? new Date(live.updatedAt).toLocaleTimeString('vi-VN') : '…'}
            />
          </dl>
        </Panel>

        <Panel title="Mức sẵn sàng cấu hình" aside={<Badge tone="warning">Dữ liệu tạm</Badge>}>
          <div className="p-5">
            {config ? (
              <>
                <div className="mb-1 flex items-baseline justify-between">
                  <span className="text-3xl font-bold tabular-nums">
                    {ready}/{readiness.length}
                  </span>
                  <span className="text-sm text-on-surface-variant">mục đã sẵn sàng</span>
                </div>
                <div
                  className="mb-4 h-2 overflow-hidden rounded-full bg-surface-container-low"
                  role="progressbar"
                  aria-label="Mức sẵn sàng cấu hình"
                  aria-valuemin={0}
                  aria-valuemax={readiness.length}
                  aria-valuenow={ready}
                >
                  <span
                    className="block h-full rounded-full bg-primary transition-[width] duration-500"
                    style={{ width: `${percent(ready, readiness.length)}%` }}
                  />
                </div>
                <ul className="space-y-2 text-sm">
                  {readiness.map((item) => (
                    <li key={item.label}>
                      <Link to={item.to} className="flex items-center gap-2 hover:text-primary">
                        <Icon
                          name={item.ok ? 'check_circle' : 'radio_button_unchecked'}
                          size={18}
                          className={item.ok ? 'text-primary' : 'text-on-surface-variant'}
                        />
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs text-on-surface-variant">
                  {config.missionTypes}/{config.missionTypesTotal} loại nhiệm vụ đang dùng ·{' '}
                  {config.activeConfig ? `thiết lập v${config.activeConfig}` : 'chưa có thiết lập'} · {config.models}{' '}
                  model
                </p>
              </>
            ) : (
              <Skeleton className="h-40" />
            )}
          </div>
        </Panel>

        <Panel
          title="Thao tác gần đây"
          aside={<ViewAll to="/admin/nhat-ky" label={config ? `Xem cả ${config.recentTotal}` : 'Xem nhật ký'} />}
        >
          {config?.recent.length ? (
            <ol className="relative px-5 py-4 text-sm">
              {config.recent.map((event) => (
                <li key={event.id} className="relative border-l border-outline-variant/50 pb-4 pl-4 last:pb-0">
                  <span
                    className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ${
                      event.actionCode === 'LOGIN_FAILED' || event.actionCode === 'LOCK' ? 'bg-error' : 'bg-primary'
                    }`}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={event.actionCode === 'LOGIN_FAILED' ? 'danger' : 'info'}>
                      {actionLabel(event.actionCode)}
                    </Badge>
                    <span className="text-on-surface-variant">{entityLabel(event.entityType)}</span>
                  </div>
                  <p className="mt-1 text-xs">
                    <span className="font-semibold">{actorLabel(event)}</span>
                    {recordRoleLabel(event) && (
                      <span className="text-on-surface-variant"> · {recordRoleLabel(event)}</span>
                    )}
                  </p>
                  <p className="text-xs text-on-surface-variant">{formatRelative(event.occurredAt, now)}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-5 py-4 text-sm text-on-surface-variant">
              {mode === 'demo'
                ? 'Chế độ demo không có máy chủ ghi nhật ký.'
                : config?.auditUnavailable
                  ? 'Không đọc được nhật ký từ máy chủ.'
                  : 'Chưa có thao tác nào được ghi.'}
            </p>
          )}
        </Panel>
      </div>

      <h2 className="mb-4 mt-7 text-lg font-semibold">Không gian quản trị</h2>
      <div className="grid gap-5 md:grid-cols-3">
        {adminNavigation.filter(isGroup).map((group) => (
          <Panel key={group.label} title={group.label}>
            <ul className="p-2">
              {group.children.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-primary-fixed/10"
                  >
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary-fixed/20 text-primary">
                      <Icon name={item.icon ?? 'folder_open'} size={18} />
                    </span>
                    <span className="flex-1">{item.label}</span>
                    <Icon name="arrow_forward" size={16} className="text-on-surface-variant" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </>
  )
}

const kpiTones = {
  default: 'bg-primary-fixed/20 text-primary',
  warning: 'bg-warning-container text-on-warning-container',
  danger: 'bg-error-container text-error',
}

function Kpi({
  icon,
  label,
  value,
  note,
  to,
  tone,
}: {
  icon: string
  label: string
  value?: number
  note?: ReactNode
  to: string
  tone?: 'warning' | 'danger'
}) {
  return (
    <Link
      to={to}
      className="group flex flex-col gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-5 py-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-on-surface-variant">{label}</span>
        <span className={`grid h-9 w-9 place-items-center rounded-lg ${kpiTones[tone ?? 'default']}`}>
          <Icon name={icon} size={18} />
        </span>
      </span>
      <span className="text-3xl font-bold tabular-nums text-on-surface">{value ?? '…'}</span>
      <span className="min-h-4 text-xs text-on-surface-variant">{note}</span>
    </Link>
  )
}

function Figure({ label, value }: { label: string; value?: number }) {
  return (
    <div>
      <p className="text-xs text-on-surface-variant">{label}</p>
      <p className="text-xl font-bold tabular-nums">{value ?? '…'}</p>
    </div>
  )
}

/** Cột theo ngày, một màu. Di chuột vào cột để xem số của ngày đó. */
function DailyChart({ days }: { days: { date: string; count: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...days.map((item) => item.count))
  const label = (date: string) => {
    const [, month, dayOfMonth] = date.split('-')
    return `${dayOfMonth}/${month}`
  }
  const shown = hover !== null ? days[hover] : null
  return (
    <figure>
      <div className="mb-2 h-5 text-xs text-on-surface-variant" aria-live="polite">
        {shown ? (
          <>
            <span className="font-semibold text-on-surface">{label(shown.date)}</span>: {shown.count} tài khoản mới
          </>
        ) : (
          'Di chuột vào cột để xem chi tiết'
        )}
      </div>
      <div
        className="relative flex h-36 items-end gap-1 border-b border-outline-variant/60"
        role="img"
        aria-label={`Tài khoản mới theo ngày: ${days.map((item) => `${label(item.date)} ${item.count}`).join(', ')}`}
      >
        <span className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-outline-variant/40" />
        <span className="pointer-events-none absolute right-0 top-0 -translate-y-full pb-0.5 text-[10px] text-on-surface-variant">
          {max}
        </span>
        {days.map((item, index) => (
          <button
            key={item.date}
            type="button"
            tabIndex={-1}
            aria-hidden
            onMouseEnter={() => setHover(index)}
            onMouseLeave={() => setHover(null)}
            className="flex h-full flex-1 items-end justify-center"
          >
            <span
              className={`block w-full max-w-6 rounded-t transition-[height] duration-500 ${
                hover === index ? 'bg-primary' : item.count ? 'bg-primary/70' : 'bg-surface-container'
              }`}
              style={{ height: item.count ? `${(item.count / max) * 100}%` : '2px' }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-[10px] text-on-surface-variant">
        {days.map((item, index) => (
          <span key={item.date} className="flex-1 text-center">
            {index % 2 === 0 || index === days.length - 1 ? label(item.date) : ''}
          </span>
        ))}
      </div>
    </figure>
  )
}

/** Thanh trạng thái: hoạt động / chờ kích hoạt / khóa, có chú thích chữ để không phụ thuộc màu. */
function StatusBar({ accounts }: { accounts: AccountSummary }) {
  const pendingActive = Math.min(accounts.pendingActivation, accounts.active)
  const parts = [
    { label: 'Đang hoạt động', value: accounts.active - pendingActive, className: 'bg-primary', icon: 'check_circle' },
    { label: 'Chờ kích hoạt', value: pendingActive, className: 'bg-warning-outline', icon: 'schedule' },
    { label: 'Đã khóa', value: accounts.disabled, className: 'bg-error', icon: 'lock' },
  ]
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface-container-low">
        {parts
          .filter((part) => part.value > 0)
          .map((part) => (
            <span
              key={part.label}
              title={`${part.label}: ${part.value}`}
              className={`${part.className} transition-[width] duration-500`}
              style={{ width: `${percent(part.value, accounts.total)}%` }}
            />
          ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant">
        {parts.map((part) => (
          <li key={part.label} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${part.className}`} />
            {part.label}: <span className="font-semibold text-on-surface">{part.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PeopleList({
  users,
  time,
  now,
  empty,
}: {
  users?: AuthUser[]
  time: 'createdAt' | 'updatedAt'
  now: number
  empty: string
}) {
  if (!users)
    return (
      <div className="p-5">
        <Skeleton className="h-40" />
      </div>
    )
  if (!users.length) return <p className="px-5 py-4 text-sm text-on-surface-variant">{empty}</p>
  return (
    <ul className="divide-y divide-outline-variant/30">
      {users.map((user) => (
        <li key={user.id}>
          <Link
            to={`/admin/tai-khoan/${user.id}`}
            className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-surface-container-low"
          >
            <span
              aria-hidden
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-fixed/40 text-xs font-bold text-primary"
            >
              {initials(user.fullName)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{user.fullName}</span>
              <span className="block truncate text-xs text-on-surface-variant">
                {user.roles.map((role) => roleLabels[role] ?? role).join(', ')}
                {user.status === 'DISABLED' && ' · Đã khóa'}
              </span>
            </span>
            <span className="shrink-0 text-xs text-on-surface-variant">{formatRelative(user[time], now)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function ViewAll({ to, label = 'Xem tất cả' }: { to: string; label?: string }) {
  return (
    <Link to={to} className="font-semibold text-primary hover:underline">
      {label}
    </Link>
  )
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3">
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  )
}

function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-surface-container-low ${className}`} />
}
