import { useEffect, useState } from 'react'
import Loading from '@/components/ui/Loading'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { ApiError, errorMessage } from '@/auth/api'
import { roleLabels, type AppRole, type AuthUser } from '@/auth/model'
import { inputClass, Notice } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import Icon from '@/components/ui/Icon'
import PageHeading from '@/components/ui/PageHeading'
import Segmented from '@/components/ui/Segmented'
import Skeleton from '@/components/ui/Skeleton'
import { pageIndex, useUrlFilter } from '@/hooks/useUrlFilter'
import {
  ActivationLinkDialog,
  CreateAccountDialog,
  EditAccountDialog,
  LockAccountDialog,
  PasswordDialog,
  RolesDialog,
} from './AccountDialogs'
import {
  assignRoles,
  backendRoles,
  createAccount,
  isCustomer,
  issueActivationLink,
  listAccounts,
  listAllAccounts,
  listPendingAccounts,
  resetAccountPassword,
  updateAccount,
  updateCustomerProfile,
  type AccountEdit,
  type AccountPage,
  type ActivationLink,
  type NewAccount,
} from './accountsApi'
import { initials } from './adminHelpers'
import { roleIcons } from './roleInfo'

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit' | 'roles' | 'password' | 'lock'; user: AuthUser }
  | { kind: 'link'; user: AuthUser; link: ActivationLink }

const emptyPage: AccountPage = { items: [], totalElements: 0, totalPages: 0 }

type Status = '' | 'ACTIVE' | 'PENDING' | 'DISABLED'
const statuses: { value: Status; label: string }[] = [
  { value: '', label: 'Tất cả' },
  { value: 'ACTIVE', label: 'Hoạt động' },
  { value: 'PENDING', label: 'Chờ kích hoạt' },
  { value: 'DISABLED', label: 'Đã khóa' },
]

export default function AccountsPage() {
  const { session, expire } = useAuth()
  const [filter, setFilter] = useUrlFilter({ tim: '', trangThai: '', vaiTro: '', trang: '1' })
  const search = filter.tim
  const status = statuses.find((item) => item.value === filter.trangThai)?.value ?? ''
  const role = backendRoles.find((item) => item === filter.vaiTro) ?? ''
  const page = pageIndex(filter.trang)
  const key = JSON.stringify([search, status, role, page])
  const [everyone, setEveryone] = useState<AuthUser[] | null>(null)
  const [fetching, setLoading] = useState(true)
  const [failedKey, setFailedKey] = useState('')
  const [loaded, setLoaded] = useState({ key: '', ...emptyPage })
  // Kết quả của bộ lọc khác thì không hiện, để không nhìn nhầm nhóm này ra nhóm kia.
  const result = loaded.key === key ? loaded : emptyPage
  const loading = fetching || (loaded.key !== key && failedKey !== key)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [reload, setReload] = useState(0)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [busy, setBusy] = useState(false)
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const query = { search, role, page, size: 20 }
        const next =
          status === 'PENDING'
            ? await listPendingAccounts(mode, token, query)
            : await listAccounts(mode, token, { ...query, status })
        if (active) setLoaded({ ...next, key })
      } catch (failure) {
        if (active) {
          if (failure instanceof ApiError && failure.status === 401) expire()
          else {
            setError(errorMessage(failure))
            setFailedKey(key)
          }
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    const timer = window.setTimeout(load, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [search, status, role, page, key, token, mode, reload, expire])

  // Số người ở mỗi vai trò. Chưa đếm đủ hết thì để trống, không hiện số thiếu.
  useEffect(() => {
    let active = true
    listAllAccounts(mode, token).then(
      (all) => {
        if (active) setEveryone(all.truncated ? null : all.items)
      },
      () => undefined,
    )
    return () => {
      active = false
    }
  }, [mode, token, reload])

  // Mọi thao tác ghi đi qua đây để chỉ có một chỗ xử lý lỗi, phiên hết hạn và tải lại danh sách.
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

  const submitCreate = (account: NewAccount) =>
    run(async () => {
      const created = await createAccount(mode, token, account)
      if (!isCustomer(created)) return
      return { kind: 'link', user: created, link: await issueActivationLink(mode, token, created.id) }
    }, `Đã cấp tài khoản cho ${account.email.trim()}.`)

  const submitLink = (user: AuthUser) =>
    run(
      async () => ({ kind: 'link', user, link: await issueActivationLink(mode, token, user.id) }),
      `Đã tạo link mới cho ${user.email}. Link cũ chưa dùng đã hết hiệu lực.`,
    )

  const submitEdit = (user: AuthUser, edit: AccountEdit) =>
    run(async () => {
      await updateAccount(mode, token, user.id, edit)
      if (edit.customerProfile) await updateCustomerProfile(mode, token, user.id, edit.customerProfile)
    }, 'Đã lưu thay đổi tài khoản.')

  const submitRoles = (user: AuthUser, roles: AppRole[]) =>
    run(async () => void (await assignRoles(mode, token, user.id, roles)), `Đã cập nhật vai trò cho ${user.fullName}.`)

  const submitLock = (user: AuthUser, reason: string) =>
    run(
      async () =>
        void (await updateAccount(mode, token, user.id, {
          email: user.email,
          fullName: user.fullName,
          status: user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE',
          reason,
        })),
      user.status === 'ACTIVE' ? `Đã khóa ${user.email}.` : `Đã mở khóa ${user.email}.`,
    )

  const submitPassword = (user: AuthUser, password: string) =>
    run(
      async () => void (await resetAccountPassword(mode, token, user.id, password)),
      `Đã đặt lại mật khẩu cho ${user.email}.`,
    )

  const pick = (patch: Partial<typeof filter>) => setFilter({ ...patch, trang: '1' })
  const turn = (step: number) => {
    setFilter({ trang: String(page + 1 + step) })
    window.scrollTo({ top: 0 })
  }
  const open = (next: Dialog) => {
    setError('')
    setDialog(next)
  }
  const filtered = !!(search || status || role)

  return (
    <>
      <PageHeading
        title="Tài khoản"
        subtitle="Cấp tài khoản cho nhân viên và khách hàng, đổi vai trò, đặt lại mật khẩu hoặc khóa tài khoản."
        actions={
          <Button icon="person_add" onClick={() => open({ kind: 'create' })}>
            Cấp tài khoản
          </Button>
        }
      />
      <div role="group" aria-label="Lọc theo vai trò" className="account-roles">
        {(['', ...backendRoles] as const).map((item) => (
          <button key={item} type="button" aria-pressed={role === item} onClick={() => pick({ vaiTro: item })}>
            <Icon name={item ? roleIcons[item] : 'group'} />
            <strong>{everyone ? everyone.filter((user) => !item || user.roles.includes(item)).length : '–'}</strong>
            <span>{item ? roleLabels[item] : 'Tất cả vai trò'}</span>
          </button>
        ))}
      </div>
      {((error && !dialog) || done) && (
        <div className="mb-4">
          <Notice tone={error ? 'error' : 'info'}>{error || done}</Notice>
        </div>
      )}
      <section className="activity-log" aria-label="Danh sách tài khoản">
        <div className="activity-tools">
          <div className="activity-tools-main account-tools">
            <div className="activity-search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="Tìm tài khoản"
                className={inputClass}
                maxLength={120}
                placeholder="Tên, email hoặc tên khách hàng…"
                value={search}
                onChange={(event) => pick({ tim: event.target.value })}
              />
            </div>
            <Segmented
              name="trang-thai-tai-khoan"
              label="Lọc trạng thái tài khoản"
              options={statuses}
              value={status}
              onChange={(value) => pick({ trangThai: value })}
            />
            <Button variant="outline" icon="refresh" onClick={() => setReload((value) => value + 1)}>
              Tải lại
            </Button>
          </div>
        </div>
        <div className="activity-status">
          <span aria-live="polite">{loading ? 'Đang tải…' : `${result.totalElements} tài khoản`}</span>
          {filtered && (
            <button
              type="button"
              className="activity-clear"
              onClick={() => pick({ tim: '', trangThai: '', vaiTro: '' })}
            >
              Xoá hết bộ lọc
            </button>
          )}
        </div>
        {result.items.length > 0 ? (
          <table className="account-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Người dùng</th>
                <th scope="col">Vai trò</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Ngày cấp</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((user) => (
                <AccountRow
                  key={user.id}
                  user={user}
                  self={user.id === session?.user.id}
                  busy={busy}
                  onOpen={(kind) => open({ kind, user })}
                  onLink={() => submitLink(user)}
                />
              ))}
            </tbody>
          </table>
        ) : loading && !loaded.key ? (
          <Loading>Đang tải tài khoản</Loading>
        ) : loading ? (
          <Skeleton>Đang tải tài khoản</Skeleton>
        ) : (
          !error && (
            <EmptyState icon="person_search" title="Không có tài khoản phù hợp">
              Thử bỏ bớt bộ lọc hoặc tìm bằng từ khác.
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
      {dialog?.kind === 'create' && (
        <CreateAccountDialog busy={busy} error={error} onClose={() => setDialog(null)} onSubmit={submitCreate} />
      )}
      {dialog?.kind === 'edit' && (
        <EditAccountDialog
          user={dialog.user}
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(edit) => submitEdit(dialog.user, edit)}
        />
      )}
      {dialog?.kind === 'roles' && (
        <RolesDialog
          user={dialog.user}
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(roles) => submitRoles(dialog.user, roles)}
        />
      )}
      {dialog?.kind === 'link' && (
        <ActivationLinkDialog user={dialog.user} link={dialog.link} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'lock' && (
        <LockAccountDialog
          user={dialog.user}
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onConfirm={(reason) => submitLock(dialog.user, reason)}
        />
      )}
      {dialog?.kind === 'password' && (
        <PasswordDialog
          user={dialog.user}
          busy={busy}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(password) => submitPassword(dialog.user, password)}
        />
      )}
    </>
  )
}

interface AccountRowProps {
  user: AuthUser
  /** Tài khoản đang đăng nhập, không tự khóa được. */
  self: boolean
  busy: boolean
  onOpen: (kind: 'edit' | 'roles' | 'password' | 'lock') => void
  onLink: () => void
}

function AccountRow({ user, self, busy, onOpen, onLink }: AccountRowProps) {
  const navigate = useNavigate()
  const active = user.status === 'ACTIVE'
  const path = `/admin/tai-khoan/${user.id}`
  return (
    <tr>
      <td>
        <div className="account-person">
          <span aria-hidden="true" className="account-avatar" data-locked={!active || undefined}>
            {initials(user.fullName)}
          </span>
          <div>
            <Link to={path}>{user.fullName}</Link>
            {self && <Badge>Bạn</Badge>}
            <small>{user.email}</small>
          </div>
        </div>
      </td>
      <td>
        {user.roles.map((role) => (
          <span key={role} className="account-role">
            <Icon name={roleIcons[role] ?? 'person'} size={18} />
            <span>{roleLabels[role] ?? role}</span>
          </span>
        ))}
        {user.customerProfile && (
          <small>
            {user.customerProfile.displayName}
            {user.customerProfile.phone ? ` · ${user.customerProfile.phone}` : ''}
          </small>
        )}
      </td>
      <td>
        <div className="account-state">
          <Badge tone={active ? 'success' : 'danger'}>{active ? 'Đang hoạt động' : 'Đã khóa'}</Badge>
          {user.activationPending && <Badge tone="warning">Chờ kích hoạt</Badge>}
        </div>
      </td>
      <td className="account-date">{new Date(user.createdAt).toLocaleDateString('vi-VN')}</td>
      <td>
        <div className="account-actions">
          <RowAction icon="visibility" label="Xem" onClick={() => navigate(path)} />
          <RowAction icon="edit" label="Sửa" onClick={() => onOpen('edit')} />
          <RowAction icon="manage_accounts" label="Vai trò" onClick={() => onOpen('roles')} />
          {isCustomer(user) ? (
            <RowAction
              icon="link"
              label={user.activationPending ? 'Link kích hoạt' : 'Link đặt lại mật khẩu'}
              disabled={busy}
              onClick={onLink}
            />
          ) : (
            <RowAction icon="key" label="Mật khẩu" onClick={() => onOpen('password')} />
          )}
          <RowAction
            icon={active ? 'lock' : 'lock_open'}
            label={active ? 'Khóa' : 'Mở khóa'}
            danger={active}
            disabled={busy || self}
            title={self ? 'Không tự khóa tài khoản đang đăng nhập' : undefined}
            onClick={() => onOpen('lock')}
          />
        </div>
      </td>
    </tr>
  )
}

interface RowActionProps {
  icon: string
  label: string
  danger?: boolean
  disabled?: boolean
  title?: string
  onClick: () => void
}

/** Máy tính chỉ hiện biểu tượng, rê chuột mới hiện chữ; điện thoại hiện cả chữ. */
function RowAction({ icon, label, danger, disabled, title, onClick }: RowActionProps) {
  return (
    <button type="button" data-danger={danger || undefined} disabled={disabled} title={title} onClick={onClick}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  )
}
