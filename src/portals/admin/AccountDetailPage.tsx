import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { ApiError, errorMessage } from '@/auth/api'
import { canUsePortal, portalInfo, roleLabels, type AppRole, type AuthUser, type Portal } from '@/auth/model'
import { Notice, Panel } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import { Badge } from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import {
  ActivationLinkDialog,
  EditAccountDialog,
  LockAccountDialog,
  PasswordDialog,
  RolesDialog,
} from './AccountDialogs'
import {
  assignRoles,
  getAccount,
  isCustomer,
  issueActivationLink,
  listRoles,
  resetAccountPassword,
  updateAccount,
  updateCustomerProfile,
  type AccountEdit,
  type ActivationLink,
  type RoleRecord,
} from './accountsApi'
import { formatDateTime, formatRelative, initials } from './adminHelpers'
import { groupPermissions, roleDescriptions } from './roleInfo'
import { useNow } from './adminOverview'
import { AuditDetail } from './AuditLogPage'
import {
  actionLabel,
  actorLabel,
  emptyAuditFilter,
  entityLabel,
  listAuditRecords,
  reasonLabel,
  type AuditPage,
  type AuditRecord,
} from './auditApi'

type Dialog = { kind: 'edit' | 'roles' | 'password' | 'lock' } | { kind: 'link'; link: ActivationLink }

const portals: Portal[] = ['admin', 'staff', 'customer']

/** S5.2.3 Xem thông tin tài khoản: toàn bộ thông tin một tài khoản và các thao tác trên nó. */
export default function AccountDetailPage() {
  const { id = '' } = useParams()
  const { session, expire } = useAuth()
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [reload, setReload] = useState(0)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [rolesState, setRolesState] = useState<{ roles: RoleRecord[]; loading: boolean; error: string }>({
    roles: [],
    loading: true,
    error: '',
  })
  const now = useNow(60_000)

  useEffect(() => {
    let active = true
    const load = async () => {
      setRolesState((current) => ({ ...current, loading: true, error: '' }))
      try {
        const roles = await listRoles(mode, token)
        if (active) setRolesState({ roles, loading: false, error: '' })
      } catch (failure) {
        if (!active) return
        if (failure instanceof ApiError && failure.status === 401) expire()
        else setRolesState({ roles: [], loading: false, error: errorMessage(failure) })
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [mode, token, reload, expire])

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      try {
        const next = await getAccount(mode, token, id)
        if (active) {
          setUser(next)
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
    const timer = window.setTimeout(load, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [id, mode, token, reload, expire])

  const run = async (action: () => Promise<Dialog | void>, message: string) => {
    setBusy(true)
    setError('')
    setDone('')
    try {
      setDialog((await action()) ?? null)
      setDone(message)
      setReload((value) => value + 1)
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) expire()
      else setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const back = (
    <Link to="/admin/tai-khoan" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
      <Icon name="arrow_back" size={18} />
      Danh sách tài khoản
    </Link>
  )

  if (!user) {
    return (
      <>
        {back}
        {loading ? (
          <p role="status" className="p-5 text-center text-sm">
            Đang tải tài khoản…
          </p>
        ) : (
          <Panel title="Không mở được tài khoản">
            <EmptyState icon="person_off" title="Không tìm thấy tài khoản">
              {error || 'Tài khoản không tồn tại hoặc đã bị đổi.'}
            </EmptyState>
          </Panel>
        )}
      </>
    )
  }

  const customer = isCustomer(user)
  const self = user.id === session?.user.id
  const active = user.status === 'ACTIVE'
  const role = user.roles[0] as AppRole | undefined
  const roleRecord = role ? rolesState.roles.find((item) => item.name === role) : undefined
  const permissions = roleRecord?.permissions ?? []

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(user.id)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setError('Trình duyệt không cho chép vào bộ nhớ tạm. Hãy bôi đen mã để chép.')
    }
  }

  return (
    <>
      {back}

      <section className="mb-5 overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-sm">
        <div className="h-20 bg-gradient-to-r from-primary to-primary-container" />
        <div className="flex flex-wrap items-end gap-4 px-6 pb-5">
          <span
            aria-hidden
            className="-mt-8 grid h-20 w-20 shrink-0 place-items-center self-start rounded-2xl border-4 border-surface-container-lowest bg-primary-fixed text-2xl font-bold text-on-primary-fixed"
          >
            {initials(user.fullName)}
          </span>
          <div className="min-w-0 flex-1 pt-3">
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">{user.fullName}</h1>
            <p className="text-sm text-on-surface-variant">{user.email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {role && <Badge tone="info">{roleLabels[role] ?? role}</Badge>}
              <Badge tone={active ? 'success' : 'danger'}>{active ? 'Đang hoạt động' : 'Đã khóa'}</Badge>
              {user.activationPending && <Badge tone="warning">Chờ kích hoạt</Badge>}
              {self && <Badge>Tài khoản của bạn</Badge>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon="edit" onClick={() => setDialog({ kind: 'edit' })}>
              Sửa
            </Button>
            <Button variant="outline" icon="verified_user" onClick={() => setDialog({ kind: 'roles' })}>
              Vai trò
            </Button>
            {customer ? (
              <Button
                variant="outline"
                icon="link"
                disabled={busy}
                onClick={() =>
                  run(
                    async () => ({ kind: 'link', link: await issueActivationLink(mode, token, user.id) }),
                    `Đã tạo link mới cho ${user.email}. Link cũ chưa dùng đã hết hiệu lực.`,
                  )
                }
              >
                {user.activationPending ? 'Link kích hoạt' : 'Link đặt lại mật khẩu'}
              </Button>
            ) : (
              <Button variant="danger-outline" icon="key" onClick={() => setDialog({ kind: 'password' })}>
                Mật khẩu
              </Button>
            )}
            <Button
              variant={active ? 'danger-outline' : 'outline'}
              icon={active ? 'lock' : 'lock_open'}
              disabled={busy || self}
              title={self ? 'Không tự khóa tài khoản đang đăng nhập' : undefined}
              onClick={() => setDialog({ kind: 'lock' })}
            >
              {active ? 'Khóa' : 'Mở khóa'}
            </Button>
          </div>
        </div>
      </section>

      {(error || done) && <Notice tone={error ? 'error' : 'info'}>{error || done}</Notice>}

      <div className="mb-5 grid gap-5 xl:grid-cols-[3fr_2fr]">
        <Panel title="Thông tin tài khoản">
          <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
            <Field label="Họ và tên" value={user.fullName} />
            <Field label="Email đăng nhập" value={user.email} />
            <Field label="Vai trò" value={role ? (roleLabels[role] ?? role) : 'Chưa có'} />
            <Field
              label="Trạng thái"
              value={active ? 'Đang hoạt động, đăng nhập được' : 'Đã khóa, không đăng nhập được'}
            />
            <Field label="Ngày tạo" value={stamp(user.createdAt, now)} />
            <Field label="Cập nhật lần cuối" value={stamp(user.updatedAt, now)} />
            <Field
              label="Mật khẩu"
              value={
                customer
                  ? user.activationPending
                    ? 'Chưa đặt. Khách chưa mở link kích hoạt.'
                    : 'Khách đã tự đặt qua link kích hoạt.'
                  : 'Do quản trị viên cấp khi tạo tài khoản.'
              }
            />
            <div>
              <dt className="text-xs text-on-surface-variant">Mã tài khoản</dt>
              <dd className="mt-1 flex items-center gap-2">
                <code className="truncate rounded bg-surface-container-low px-2 py-0.5 text-xs">{user.id}</code>
                <button
                  type="button"
                  onClick={copyId}
                  aria-label="Chép mã tài khoản"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-low"
                >
                  <Icon name={copied ? 'check' : 'content_copy'} size={16} />
                </button>
              </dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Cổng được vào">
          <ul className="divide-y divide-outline-variant/30">
            {portals.map((portal) => {
              const allowed = canUsePortal(user, portal)
              return (
                <li key={portal} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <span
                    className={`grid h-9 w-9 place-items-center rounded-lg ${
                      allowed ? 'bg-primary-fixed/30 text-primary' : 'bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    <Icon name={portalInfo[portal].icon} size={18} />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">{portalInfo[portal].label}</span>
                    <span className="text-xs text-on-surface-variant">{portalInfo[portal].description}</span>
                  </span>
                  <Badge tone={allowed ? 'success' : 'muted'}>{allowed ? 'Được vào' : 'Không'}</Badge>
                </li>
              )
            })}
          </ul>
          {!active && (
            <p className="border-t border-outline-variant/30 px-5 py-3 text-xs text-on-surface-variant">
              Tài khoản đang khóa nên không vào được cổng nào.
            </p>
          )}
        </Panel>
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-[3fr_2fr]">
        <Panel
          title="Quyền theo vai trò"
          aside={role && !rolesState.loading && !rolesState.error ? `${permissions.length} quyền` : undefined}
        >
          <div className="p-5">
            {role && <p className="mb-4 text-sm text-on-surface-variant">{roleDescriptions[role]}</p>}
            {rolesState.error ? (
              <Notice tone="error">{rolesState.error}</Notice>
            ) : rolesState.loading ? (
              <p role="status" className="text-sm text-on-surface-variant">
                Đang tải quyền theo vai trò…
              </p>
            ) : permissions.length ? (
              <dl className="space-y-3">
                {groupPermissions(permissions).map((group) => (
                  <div key={group.resource} className="grid gap-2 sm:grid-cols-[10rem_1fr] sm:items-center">
                    <dt className="text-sm font-semibold">{group.label}</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {group.actions.map((action) => (
                        <span
                          key={action}
                          className="rounded-md bg-primary-fixed/20 px-2 py-1 text-xs font-semibold text-primary"
                        >
                          {action}
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-on-surface-variant">
                {customer
                  ? 'Khách hàng không có quyền nội bộ. Hệ thống chỉ cho khách xem và sửa dữ liệu của chính mình.'
                  : 'Vai trò này chưa được cấp quyền nào trong các module đã làm.'}
              </p>
            )}
            <Link
              to="/admin/vai-tro"
              className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              Xem ma trận quyền
              <Icon name="arrow_forward" size={16} />
            </Link>
          </div>
        </Panel>

        {customer ? (
          <Panel title="Hồ sơ khách hàng">
            <dl className="grid gap-4 p-5">
              <Field label="Tên khách hàng" value={user.customerProfile?.displayName} />
              <Field label="Số điện thoại" value={user.customerProfile?.phone} />
              {user.customerId && (
                <Field label="Mã khách hàng" value={<code className="text-xs">{user.customerId}</code>} />
              )}
            </dl>
          </Panel>
        ) : (
          <Panel title="Đăng nhập gần đây">
            <RecentLogins userId={user.id} reload={reload} now={now} />
          </Panel>
        )}
      </div>

      <AccountHistory userId={user.id} reload={reload} now={now} />

      {dialog?.kind === 'edit' && (
        <EditAccountDialog
          user={user}
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(edit: AccountEdit) =>
            run(async () => {
              await updateAccount(mode, token, user.id, edit)
              if (edit.customerProfile) await updateCustomerProfile(mode, token, user.id, edit.customerProfile)
            }, 'Đã lưu thay đổi tài khoản.')
          }
        />
      )}
      {dialog?.kind === 'roles' && (
        <RolesDialog
          user={user}
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(roles) =>
            run(
              async () => void (await assignRoles(mode, token, user.id, roles)),
              `Đã cập nhật vai trò cho ${user.fullName}.`,
            )
          }
        />
      )}
      {dialog?.kind === 'password' && (
        <PasswordDialog
          user={user}
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(password) =>
            run(
              async () => void (await resetAccountPassword(mode, token, user.id, password)),
              `Đã đặt lại mật khẩu cho ${user.email}.`,
            )
          }
        />
      )}
      {dialog?.kind === 'lock' && (
        <LockAccountDialog
          user={user}
          busy={busy}
          onClose={() => setDialog(null)}
          onConfirm={(reason) =>
            run(
              async () =>
                void (await updateAccount(mode, token, user.id, {
                  email: user.email,
                  fullName: user.fullName,
                  status: active ? 'DISABLED' : 'ACTIVE',
                  reason,
                })),
              active ? `Đã khóa ${user.email}.` : `Đã mở khóa ${user.email}.`,
            )
          }
        />
      )}
      {dialog?.kind === 'link' && (
        <ActivationLinkDialog user={user} link={dialog.link} onClose={() => setDialog(null)} />
      )}
    </>
  )
}

/** Ngày giờ kèm "x ngày trước"; bỏ phần tương đối khi nó cũng chỉ là một ngày. */
function stamp(value: string, now: number) {
  const relative = formatRelative(value, now)
  return /trước|vừa/.test(relative) ? `${formatDateTime(value)} · ${relative}` : formatDateTime(value)
}

function Field({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-on-surface">{value || '—'}</dd>
    </div>
  )
}

/** Đọc nhật ký liên quan tới một tài khoản; lỗi không chặn phần còn lại của màn chi tiết. */
function useAccountAudit(userId: string, reload: number, actionCode: string, size: number) {
  const { session, expire } = useAuth()
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'
  const [state, setState] = useState<{ page: AuditPage | null; error: string; loading: boolean }>({
    page: null,
    error: '',
    loading: true,
  })
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const page = await listAuditRecords(
          mode,
          token,
          { ...emptyAuditFilter, actionCode, involving: userId },
          0,
          size,
        )
        if (active) setState({ page, error: '', loading: false })
      } catch (failure) {
        if (!active) return
        if (failure instanceof ApiError && failure.status === 401) expire()
        else setState((value) => ({ ...value, error: errorMessage(failure), loading: false }))
      }
    }
    const timer = window.setTimeout(load, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [userId, reload, actionCode, size, mode, token, expire])
  return { ...state, mode }
}

function RecentLogins({ userId, reload, now }: { userId: string; reload: number; now: number }) {
  const logins = useAccountAudit(userId, reload, 'LOGIN', 5)
  const failures = useAccountAudit(userId, reload, 'LOGIN_FAILED', 1)
  if (logins.mode === 'demo')
    return <p className="px-5 py-4 text-sm text-on-surface-variant">Chế độ demo không ghi lịch sử đăng nhập.</p>
  if (logins.error) return <p className="px-5 py-4 text-sm text-error">{logins.error}</p>
  if (logins.loading) return <p className="px-5 py-4 text-sm text-on-surface-variant">Đang tải…</p>
  const items = logins.page?.items ?? []
  const failed = failures.page?.totalElements ?? 0
  return (
    <div>
      {items.length ? (
        <ul className="divide-y divide-outline-variant/30">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
              <span>{formatDateTime(item.occurredAt)}</span>
              <span className="text-xs text-on-surface-variant">{formatRelative(item.occurredAt, now)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 py-4 text-sm text-on-surface-variant">Chưa đăng nhập lần nào.</p>
      )}
      <p className="border-t border-outline-variant/30 px-5 py-3 text-xs text-on-surface-variant">
        {failed ? `${failed} lần đăng nhập thất bại đã ghi nhận.` : 'Chưa có lần đăng nhập thất bại nào.'}
      </p>
    </div>
  )
}

function AccountHistory({ userId, reload, now }: { userId: string; reload: number; now: number }) {
  const history = useAccountAudit(userId, reload, '', 15)
  const [selected, setSelected] = useState<AuditRecord | null>(null)
  const items = history.page?.items ?? []
  return (
    <Panel
      title="Lịch sử thao tác"
      aside={
        history.page ? (
          <Link to="/admin/nhat-ky" className="font-semibold text-primary hover:underline">
            {history.page.totalElements} sự kiện · Mở nhật ký
          </Link>
        ) : undefined
      }
    >
      {history.mode === 'demo' ? (
        <EmptyState icon="history" title="Chế độ demo không ghi nhật ký">
          Chạy với BE thật để xem việc tài khoản này làm và việc người khác làm trên tài khoản này.
        </EmptyState>
      ) : history.error ? (
        <p className="px-5 py-4 text-sm text-error">{history.error}</p>
      ) : history.loading ? (
        <p className="px-5 py-4 text-sm text-on-surface-variant">Đang tải lịch sử…</p>
      ) : items.length ? (
        <ol className="px-5 py-4 text-sm">
          {items.map((item) => {
            const onSelf = item.entityKey === userId
            const byOther = onSelf && item.actorId !== userId
            return (
              <li key={item.id} className="relative border-l border-outline-variant/50 pb-4 pl-4 last:pb-0">
                <span
                  className={`absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ${
                    item.actionCode === 'LOGIN_FAILED' || item.actionCode === 'LOCK' ? 'bg-error' : 'bg-primary'
                  }`}
                />
                <button type="button" onClick={() => setSelected(item)} className="w-full text-left hover:text-primary">
                  <span className="font-semibold">{actionLabel(item.actionCode)}</span>
                  <span className="text-on-surface-variant">
                    {onSelf ? '' : ` · ${entityLabel(item.entityType)}`}
                    {byOther ? ` · bởi ${actorLabel(item)}` : ''}
                    {item.reason ? ` · ${reasonLabel(item.reason)}` : ''}
                  </span>
                  <span className="block text-xs text-on-surface-variant">
                    {formatDateTime(item.occurredAt)} · {formatRelative(item.occurredAt, now)}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      ) : (
        <EmptyState icon="history" title="Chưa có sự kiện nào" />
      )}
      {selected && <AuditDetail record={selected} onClose={() => setSelected(null)} />}
    </Panel>
  )
}
