import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import { roleLabels, type AuthUser } from '@/auth/model'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import Panel from '@/components/ui/Panel'
import { Donut, Gauge } from '@/components/ui/RingCharts'
import Segmented from '@/components/ui/Segmented'
import Skeleton from '@/components/ui/Skeleton'
import DayColumns from '@/features/manager/components/DayColumns'
import RankBars from '@/features/manager/components/RankBars'
import SplitBar from '@/features/manager/components/SplitBar'
import { Notice } from '@/features/operations/OperationUi'
import { vnDate } from '@/features/requests/dates'
import { useUrlChoice } from '@/hooks/useUrlFilter'
import { namesFrom, rowActor, sentence } from '@/portals/staff/activityLog'
import { backendRoles, listAllAccounts } from './accountsApi'
import {
  accountGrowth,
  activityLoader,
  busiestPeople,
  busyHours,
  dailyLogins,
  failedReasons,
  newAccounts,
  peopleToday,
  workByEntity,
  type Activity,
} from './adminActivity'
import { adminAttention } from './adminAttention'
import { BusyHeatmap, DotPlot, Sparkline } from './AdminCharts'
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
import { listMissionTypes } from './missionTypesApi'
import { getOperatingConfig } from './operatingConfigApi'

interface Overview {
  users: AuthUser[]
  accounts: AccountSummary
  totalOnServer: number
  truncated: boolean
  config: {
    missionTypes: number
    activeConfig?: number
    models: number
    activeDeployments: number
    waitingReview: number
  }
}

type Range = '7' | '14' | '30'
const ranges: { value: Range; label: string }[] = [
  { value: '7', label: '7 ngày' },
  { value: '14', label: '14 ngày' },
  { value: '30', label: '30 ngày' },
]
const reasonTones = ['amber', 'blue', 'green', 'gray'] as const
const recentShown = 30
const isExpired = (error: unknown) => error instanceof ApiError && error.status === 401
const accountsPath = '/admin/tai-khoan'
const logPath = '/admin/nhat-ky'

export default function AdminHomePage() {
  const { session, expire } = useAuth()
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'
  const [range, setRange] = useUrlChoice<Range>(
    'ngay',
    ranges.map((item) => item.value),
    '14',
  )
  const days = Number(range)

  const load = useCallback(async (): Promise<Overview> => {
    const [all, types, operating, catalog] = await Promise.all([
      listAllAccounts(mode, token),
      listMissionTypes(mode, token),
      getOperatingConfig(mode, token),
      listModels(),
    ])
    const statuses = catalog.deployments.map(deploymentStatus)
    return {
      users: all.items,
      accounts: summarizeAccounts(all.items, Date.now()),
      totalOnServer: all.totalElements,
      truncated: all.truncated,
      config: {
        missionTypes: types.filter((item) => item.active).length,
        activeConfig: operating.current?.versionNo,
        models: catalog.models.length,
        activeDeployments: statuses.filter((status) => status === 'ACTIVE').length,
        waitingReview: statuses.filter((status) => status === 'WAITING_REVIEW').length,
      },
    }
  }, [mode, token])
  // Nhật ký tải riêng: chậm hoặc lỗi cũng không làm hỏng phần còn lại.
  const loadActivity = useMemo(() => activityLoader(mode, token, days), [mode, token, days])

  const live = useLiveData(load, refreshIntervalMs)
  const log = useLiveData(loadActivity, refreshIntervalMs)
  const now = useNow()
  const unauthorized = isExpired(live.error) || isExpired(log.error)

  useEffect(() => {
    if (unauthorized) expire()
  }, [unauthorized, expire])

  const data = live.data
  const accounts = data?.accounts
  const config = data?.config
  const connected = !live.error
  const activity = log.data?.days === days ? log.data : null
  const today = vnDate(new Date(now))
  const fresh = data && newAccounts(data.users, new Date(now), days)
  const hasNew = fresh?.some(({ values }) => values.some(Boolean))
  const growth = data && accountGrowth(data.users, new Date(now), days)

  return (
    <div className="overview">
      <header className="overview-head">
        <div className="min-w-0">
          <h1>
            {greeting(new Date(now).getHours())}, {session?.user.fullName}
          </h1>
          <p>
            {new Date(now).toLocaleDateString('vi-VN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: 'Asia/Ho_Chi_Minh',
            })}
          </p>
        </div>
        <div className="overview-controls">
          <span className="overview-live" role="status" data-connected={connected && !live.paused}>
            <i aria-hidden="true" />
            {live.paused ? 'Đã tạm dừng' : connected ? 'Đang tự cập nhật' : 'Mất kết nối'}
            {live.updatedAt && ` · số liệu ${formatRelative(new Date(live.updatedAt).toISOString(), now)}`}
          </span>
          <Button
            variant="outline"
            icon="refresh"
            disabled={live.refreshing}
            onClick={() => {
              live.refresh()
              log.refresh()
            }}
          >
            {live.refreshing ? 'Đang làm mới…' : 'Làm mới'}
          </Button>
          <button
            type="button"
            className="overview-pause"
            aria-pressed={live.paused}
            aria-label={live.paused ? 'Tiếp tục tự cập nhật' : `Tự cập nhật mỗi ${refreshIntervalMs / 1000} giây`}
            title={live.paused ? 'Tiếp tục tự cập nhật' : 'Tạm dừng tự cập nhật'}
            onClick={() => {
              live.setPaused(!live.paused)
              log.setPaused(!live.paused)
            }}
          >
            <Icon name={live.paused ? 'play_arrow' : 'pause'} size={20} />
          </button>
        </div>
      </header>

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

      <Tiles accounts={accounts} activity={activity} today={today} />

      <div className="overview-row overview-row--thirds">
        <AttentionPanel data={data} />
        <ReadinessPanel config={config} />
        <Panel title="Kết nối máy chủ" aside={mode === 'demo' ? 'Dữ liệu demo' : connected ? 'Đang tốt' : 'Đang lỗi'}>
          <p className="overview-figure">
            <strong>{live.latency ?? '…'}</strong> ms, lần phản hồi gần nhất
          </p>
          <div className="overview-body">
            <Sparkline
              label={`Thời gian phản hồi ${live.latencies.length} lần gần đây: ${live.latencies.join(', ')} ms`}
              values={live.latencies}
            />
            <dl className="overview-facts">
              <dt>Cập nhật lúc</dt>
              <dd>{live.updatedAt ? new Date(live.updatedAt).toLocaleTimeString('vi-VN') : '…'}</dd>
              <dt>Phiên của bạn còn</dt>
              <dd>{session ? formatDuration(Math.max(0, new Date(session.expiresAt).getTime() - now)) : '…'}</dd>
            </dl>
          </div>
        </Panel>
      </div>

      <div className="overview-section">
        <h2>Người dùng</h2>
        <Segmented name="admin-overview-range" label="Khoảng ngày" options={ranges} value={range} onChange={setRange} />
      </div>
      <div className="overview-row">
        <Panel title="Số tài khoản qua từng ngày" aside={growth && growthText(growth, days)}>
          {growth ? (
            <DayColumns
              line
              label="Số tài khoản qua từng ngày"
              days={growth}
              series={[{ name: 'Tài khoản', tone: 'green' }]}
              today={today}
            />
          ) : (
            <Skeleton rows={3}>Đang tải tài khoản</Skeleton>
          )}
        </Panel>
        <Panel title="Trạng thái tài khoản">
          {accounts ? (
            <Donut
              label="Trạng thái tài khoản"
              unit="tài khoản"
              parts={[
                {
                  label: 'Đang dùng',
                  tone: 'green',
                  count: accounts.active - Math.min(accounts.pendingActivation, accounts.active),
                  to: `${accountsPath}?trangThai=ACTIVE`,
                },
                {
                  label: 'Chờ khách mở link',
                  tone: 'amber',
                  count: Math.min(accounts.pendingActivation, accounts.active),
                  to: `${accountsPath}?trangThai=PENDING`,
                },
                {
                  label: 'Đã khóa',
                  tone: 'gray',
                  count: accounts.disabled,
                  to: `${accountsPath}?trangThai=DISABLED`,
                },
              ]}
            />
          ) : (
            <Skeleton rows={3}>Đang tải tài khoản</Skeleton>
          )}
        </Panel>
      </div>
      <div className="overview-row overview-row--thirds">
        <Panel title="Tài khoản mới mỗi ngày">
          {data && !hasNew ? (
            <p className="overview-empty">Không có tài khoản mới trong {days} ngày qua.</p>
          ) : fresh ? (
            <DayColumns
              stacked
              narrow
              label="Tài khoản mới mỗi ngày"
              days={fresh}
              series={[
                { name: 'Nhân viên', tone: 'blue' },
                { name: 'Khách hàng', tone: 'green' },
              ]}
              today={today}
            />
          ) : (
            <Skeleton rows={3}>Đang tải tài khoản</Skeleton>
          )}
        </Panel>
        <Panel title="Số người theo vai trò" aside={<Link to="/admin/vai-tro">Xem quyền</Link>}>
          {accounts ? (
            <RankBars
              label="Số người theo vai trò"
              items={backendRoles.map((role) => ({ label: roleLabels[role], value: accounts.byRole[role] ?? 0 }))}
            />
          ) : (
            <Skeleton rows={3}>Đang tải tài khoản</Skeleton>
          )}
        </Panel>
        <Panel title="Tài khoản mới tạo" aside={<Link to={accountsPath}>Xem tất cả</Link>}>
          {accounts ? (
            <PeopleList users={accounts.recentCreated} now={now} />
          ) : (
            <Skeleton rows={3}>Đang tải tài khoản</Skeleton>
          )}
        </Panel>
      </div>

      <div className="overview-section">
        <h2>Đăng nhập và hoạt động</h2>
        <p>
          {activity?.truncated
            ? `Nhật ký quá nhiều, chỉ tính ${activity.dates.length} ngày gần nhất`
            : `${days} ngày gần nhất`}
        </p>
      </div>
      <ActivityCharts activity={activity} failed={!!log.error && !unauthorized} demo={mode === 'demo'} now={now} />
    </div>
  )
}

function growthText(growth: { values: number[] }[], days: number) {
  const added = growth[growth.length - 1].values[0] - growth[0].values[0]
  return added ? `Thêm ${added} trong ${days} ngày` : `Không đổi trong ${days} ngày`
}

function Tiles({ accounts, activity, today }: { accounts?: AccountSummary; activity: Activity | null; today: string }) {
  const [logins, failed] = activity ? dailyLogins(activity).at(-1)!.values : []
  return (
    <section className="overview-tiles" aria-label="Số liệu nhanh">
      <Tile
        tone="main"
        icon="group"
        label="Tổng tài khoản"
        value={accounts?.total}
        note={accounts && `+${accounts.newLast7} trong 7 ngày`}
        to={accountsPath}
      />
      <Tile
        icon="login"
        label="Người đăng nhập hôm nay"
        value={activity ? peopleToday(activity) : undefined}
        note={activity && `${logins} lượt đăng nhập`}
        to={`${logPath}?actionCode=LOGIN&from=${today}`}
      />
      <Tile
        icon="gpp_maybe"
        label="Đăng nhập sai hôm nay"
        value={failed}
        note={failed ? 'Bấm để xem là email nào' : 'Không có lượt nào bị từ chối'}
        to={`${logPath}?actionCode=LOGIN_FAILED&from=${today}`}
        tone={failed ? 'warning' : undefined}
      />
      <Tile
        icon="storefront"
        label="Khách hàng"
        value={accounts?.customers}
        note={accounts && `${percent(accounts.customers, accounts.total)}% tổng số`}
        to={`${accountsPath}?vaiTro=CUSTOMER`}
      />
      <Tile
        icon="mark_email_unread"
        label="Chờ kích hoạt"
        value={accounts?.pendingActivation}
        note="Khách chưa mở link đặt mật khẩu"
        to={`${accountsPath}?trangThai=PENDING`}
        tone={accounts?.pendingActivation ? 'warning' : undefined}
      />
      <Tile
        icon="lock"
        label="Đang bị khóa"
        value={accounts?.disabled}
        note={accounts && `${percent(accounts.disabled, accounts.total)}% tổng số`}
        to={`${accountsPath}?trangThai=DISABLED`}
      />
    </section>
  )
}

interface TileProps {
  icon: string
  label: string
  value?: number
  note?: ReactNode
  to: string
  tone?: 'main' | 'warning'
}

function Tile({ icon, label, value, note, to, tone }: TileProps) {
  return (
    <Link to={to} className="overview-tile" data-tone={tone}>
      <span className="overview-tile-icon">
        <Icon name={icon} size={22} />
      </span>
      <span>
        <span>{label}</span>
        {/* Đổi key để số mới hiện ra có chuyển động. */}
        <strong key={value}>{value ?? '…'}</strong>
      </span>
      <small>{note}</small>
    </Link>
  )
}

const attentionIcons = { danger: 'error', warning: 'warning', info: 'info' }

function AttentionPanel({ data }: { data: Overview | null }) {
  const items = adminAttention(data?.accounts, data?.config)
  return (
    <Panel title="Cần chú ý" aside={data && `${items.length} mục`}>
      {!data ? (
        <Skeleton rows={3}>Đang tải việc cần chú ý</Skeleton>
      ) : items.length ? (
        <ul className="attention-list">
          {items.map((item) => (
            <li key={item.text}>
              <Link to={item.to} data-level={item.tone}>
                <Icon name={attentionIcons[item.tone]} size={20} />
                <span>{item.text}</span>
                <Icon name="chevron_right" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="overview-empty">Không có việc nào cần xử lý.</p>
      )}
    </Panel>
  )
}

function ReadinessPanel({ config }: { config?: Overview['config'] }) {
  if (!config)
    return (
      <Panel title="Cấu hình đã sẵn sàng chưa">
        <Skeleton rows={3}>Đang tải cấu hình</Skeleton>
      </Panel>
    )
  const items = [
    { label: 'Có loại nhiệm vụ đang dùng', ok: config.missionTypes > 0, to: '/admin/loai-nhiem-vu' },
    { label: 'Expert đã nhập thiết lập vận hành', ok: !!config.activeConfig, to: '/admin/thiet-lap' },
    { label: 'Đã đăng ký model DSS', ok: config.models > 0, to: '/admin/model' },
    { label: 'Có cấu hình model đang kích hoạt', ok: config.activeDeployments > 0, to: '/admin/model' },
  ]
  return (
    <Panel title="Cấu hình đã sẵn sàng chưa">
      <div className="overview-body">
        <Gauge
          unit="mục đã xong"
          label="Mức sẵn sàng cấu hình"
          done={items.filter((item) => item.ok).length}
          total={items.length}
        />
        <ul className="readiness">
          {items.map((item) => (
            <li key={item.label} data-ok={item.ok || undefined}>
              <Icon name={item.ok ? 'check_circle' : 'radio_button_unchecked'} size={18} />
              <Link to={item.to}>{item.label}</Link>
              <span className="sr-only">{item.ok ? 'đã xong' : 'chưa xong'}</span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  )
}

function PeopleList({ users, now }: { users: AuthUser[]; now: number }) {
  if (!users.length) return <p className="overview-empty">Chưa có tài khoản nào.</p>
  return (
    <ul className="people-list">
      {users.map((user) => (
        <li key={user.id}>
          <Link to={`${accountsPath}/${user.id}`}>
            <span aria-hidden="true">{initials(user.fullName)}</span>
            <span>
              <strong>{user.fullName}</strong>
              <small>
                {user.roles.map((role) => roleLabels[role] ?? role).join(', ')}
                {user.status === 'DISABLED' && ' · Đã khóa'}
              </small>
            </span>
            <time dateTime={user.createdAt}>{formatRelative(user.createdAt, now)}</time>
          </Link>
        </li>
      ))}
    </ul>
  )
}

interface ActivityChartsProps {
  activity: Activity | null
  failed: boolean
  demo: boolean
  now: number
}

/** Các biểu đồ lấy từ nhật ký. */
function ActivityCharts({ activity, failed, demo, now }: ActivityChartsProps) {
  if (!activity)
    return failed ? (
      <Notice tone="error">Chưa đọc được nhật ký từ máy chủ, sẽ tự thử lại sau ít giây.</Notice>
    ) : (
      <Skeleton variant="cards" rows={3}>
        Đang tải nhật ký
      </Skeleton>
    )
  if (!activity.records.length)
    return (
      <Panel title="Hoạt động">
        <p className="overview-empty">
          {demo
            ? 'Chế độ demo không có máy chủ ghi nhật ký, nên chưa có gì để vẽ.'
            : 'Chưa có hoạt động nào trong khoảng này.'}
        </p>
      </Panel>
    )

  const logins = dailyLogins(activity)
  const reasons = failedReasons(activity)
  const people = busiestPeople(activity)
  const work = workByEntity(activity)
  const names = namesFrom(undefined, undefined, activity.records)
  const today = activity.dates.at(-1)!
  return (
    <>
      <div className="overview-row">
        <Panel title="Lượt đăng nhập mỗi ngày">
          <DayColumns
            label="Lượt đăng nhập mỗi ngày"
            days={logins}
            series={[
              { name: 'Thành công', tone: 'green' },
              { name: 'Bị từ chối', tone: 'amber' },
            ]}
            today={today}
          />
        </Panel>
        <Panel title="Vì sao bị từ chối" aside={<Link to={`${logPath}?actionCode=LOGIN_FAILED`}>Xem từng lượt</Link>}>
          {reasons.length ? (
            <div className="overview-body">
              <SplitBar
                label="Vì sao bị từ chối"
                parts={reasons
                  .slice(0, reasonTones.length)
                  .map((item, index) => ({ label: item.label, count: item.value, tone: reasonTones[index] }))}
              />
            </div>
          ) : (
            <p className="overview-empty">Không có lượt đăng nhập nào bị từ chối.</p>
          )}
        </Panel>
      </div>
      <div className="overview-row">
        <Panel title="Hoạt động nhiều vào lúc nào">
          <BusyHeatmap grid={busyHours(activity)} />
        </Panel>
        <Panel title="Làm nhiều việc nhất" aside="Trừ đăng nhập">
          {people.length ? (
            <ol className="podium">
              {people.map((person, index) => (
                <li key={person.id ?? person.label}>
                  <span aria-hidden="true">{index + 1}</span>
                  {person.id ? <Link to={`${accountsPath}/${person.id}`}>{person.label}</Link> : person.label}
                  <strong>{person.value} việc</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className="overview-empty">Chưa ai làm gì ngoài đăng nhập.</p>
          )}
        </Panel>
      </div>
      <div className="overview-row overview-row--halves">
        <Panel title="Mọi người làm việc với phần nào">
          {work.length ? (
            <DotPlot label="Mọi người làm việc với phần nào" items={work} />
          ) : (
            <p className="overview-empty">Chưa có việc nào ngoài đăng nhập.</p>
          )}
        </Panel>
        <Panel title="Hoạt động mới nhất" aside={<Link to={logPath}>Xem nhật ký</Link>}>
          <ol className="recent-activity" aria-label="Hoạt động mới nhất" tabIndex={0}>
            {activity.records.slice(0, recentShown).map((record) => {
              const { text, name } = sentence(record, names)
              return (
                <li key={record.id}>
                  <p>
                    <strong>{rowActor(record)}</strong> {text} {name && <strong>{name}</strong>}
                  </p>
                  <time dateTime={record.occurredAt}>{formatRelative(record.occurredAt, now)}</time>
                </li>
              )
            })}
          </ol>
        </Panel>
      </div>
    </>
  )
}
