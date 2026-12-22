import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/authContext'
import { ApiError, errorMessage } from '@/auth/api'
import { roleLabels, type AppRole, type AuthUser } from '@/auth/model'
import { inputClass, Notice, PageIntro, Panel, tableClass, tdClass, thClass } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import { Badge } from './AdminUi'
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
  resetAccountPassword,
  updateAccount,
  updateCustomerProfile,
  type AccountEdit,
  type AccountPage,
  type ActivationLink,
  type NewAccount,
} from './accountsApi'

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit' | 'roles' | 'password' | 'lock'; user: AuthUser }
  | { kind: 'link'; user: AuthUser; link: ActivationLink }

export default function AccountsPage() {
  const { session, expire } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [role, setRole] = useState('')
  const [page, setPage] = useState(0)
  const [result, setResult] = useState<AccountPage>({ items: [], totalElements: 0, totalPages: 0 })
  const [loading, setLoading] = useState(true)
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
        const next = await listAccounts(mode, token, { search, status, role, page, size: 20 })
        if (active) setResult(next)
      } catch (failure) {
        if (active) {
          if (failure instanceof ApiError && failure.status === 401) expire()
          else setError(errorMessage(failure))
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
  }, [search, status, role, page, token, mode, reload, expire])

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

  return (
    <>
      <PageIntro
        eyebrow="Người dùng và truy cập"
        title="Tài khoản"
        description="Cấp tài khoản cho nhân viên và khách hàng, đổi vai trò, đặt lại mật khẩu và khóa tài khoản."
        actions={
          <Button icon="person_add" onClick={() => setDialog({ kind: 'create' })}>
            Cấp tài khoản
          </Button>
        }
      />
      <Panel title="Danh sách tài khoản" aside={`${result.totalElements} tài khoản`}>
        <div className="flex flex-wrap gap-3 p-4">
          <input
            aria-label="Tìm tài khoản"
            className={`${inputClass} !w-auto min-w-[220px] flex-1`}
            maxLength={120}
            placeholder="Tìm theo tên, email hoặc tên khách hàng…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(0)
            }}
          />
          <select
            aria-label="Lọc trạng thái tài khoản"
            className={`${inputClass} !w-auto`}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(0)
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="DISABLED">Đã khóa</option>
          </select>
          <select
            aria-label="Lọc vai trò"
            className={`${inputClass} !w-auto`}
            value={role}
            onChange={(event) => {
              setRole(event.target.value)
              setPage(0)
            }}
          >
            <option value="">Tất cả vai trò</option>
            {backendRoles.map((item) => (
              <option key={item} value={item}>
                {roleLabels[item]}
              </option>
            ))}
          </select>
          <Button variant="outline" icon="refresh" onClick={() => setReload((value) => value + 1)}>
            Tải lại
          </Button>
        </div>
        {(error || done) && (
          <div className="px-4 pb-2">
            <Notice tone={error ? 'error' : 'info'}>{error || done}</Notice>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                {['Họ và tên', 'Email', 'Vai trò', 'Trạng thái', 'Thao tác'].map((label) => (
                  <th key={label} className={thClass}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!loading &&
                result.items.map((user) => (
                  <tr key={user.id}>
                    <td className={tdClass}>
                      <Link to={`/admin/tai-khoan/${user.id}`} className="font-semibold text-primary hover:underline">
                        {user.fullName}
                      </Link>
                      {user.activationPending && (
                        <span className="ml-2">
                          <Badge tone="warning">Chờ kích hoạt</Badge>
                        </span>
                      )}
                      {user.customerProfile && (
                        <small className="block text-on-surface-variant">
                          {user.customerProfile.displayName}
                          {user.customerProfile.phone ? ` · ${user.customerProfile.phone}` : ''}
                        </small>
                      )}
                    </td>
                    <td className={tdClass}>{user.email}</td>
                    <td className={tdClass}>
                      <div className="flex flex-wrap gap-1">
                        {user.roles.map((role) => (
                          <span
                            key={role}
                            className="rounded-md bg-primary-fixed/20 px-2 py-1 text-xs font-semibold text-primary"
                          >
                            {roleLabels[role] ?? role}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className={tdClass}>
                      <Badge tone={user.status === 'ACTIVE' ? 'success' : 'danger'}>
                        {user.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã khóa'}
                      </Badge>
                    </td>
                    <td className={tdClass}>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={() => navigate(`/admin/tai-khoan/${user.id}`)}>
                          Xem
                        </Button>
                        <Button variant="outline" onClick={() => setDialog({ kind: 'edit', user })}>
                          Sửa
                        </Button>
                        <Button variant="outline" onClick={() => setDialog({ kind: 'roles', user })}>
                          Vai trò
                        </Button>
                        {isCustomer(user) ? (
                          <Button variant="outline" disabled={busy} onClick={() => submitLink(user)}>
                            {user.activationPending ? 'Link kích hoạt' : 'Link đặt lại mật khẩu'}
                          </Button>
                        ) : (
                          <Button variant="danger-outline" onClick={() => setDialog({ kind: 'password', user })}>
                            Mật khẩu
                          </Button>
                        )}
                        <Button
                          variant={user.status === 'ACTIVE' ? 'danger-outline' : 'outline'}
                          disabled={busy || user.id === session?.user.id}
                          title={user.id === session?.user.id ? 'Không tự khóa tài khoản đang đăng nhập' : undefined}
                          onClick={() => setDialog({ kind: 'lock', user })}
                        >
                          {user.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {loading && (
            <p role="status" className="p-5 text-center text-sm">
              Đang tải tài khoản…
            </p>
          )}
          {!loading && !result.items.length && (
            <p className="p-5 text-center text-sm text-on-surface-variant">Không có tài khoản phù hợp.</p>
          )}
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-outline-variant/30 p-4">
          <Button variant="outline" disabled={loading || page === 0} onClick={() => setPage((value) => value - 1)}>
            Trước
          </Button>
          <span className="text-sm">
            Trang {page + 1} / {Math.max(1, result.totalPages)}
          </span>
          <Button
            variant="outline"
            disabled={loading || page + 1 >= result.totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            Sau
          </Button>
        </div>
      </Panel>
      {dialog?.kind === 'create' && (
        <CreateAccountDialog busy={busy} onClose={() => setDialog(null)} onSubmit={submitCreate} />
      )}
      {dialog?.kind === 'edit' && (
        <EditAccountDialog
          user={dialog.user}
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(edit) => submitEdit(dialog.user, edit)}
        />
      )}
      {dialog?.kind === 'roles' && (
        <RolesDialog
          user={dialog.user}
          busy={busy}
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
          onClose={() => setDialog(null)}
          onConfirm={(reason) => submitLock(dialog.user, reason)}
        />
      )}
      {dialog?.kind === 'password' && (
        <PasswordDialog
          user={dialog.user}
          busy={busy}
          onClose={() => setDialog(null)}
          onSubmit={(password) => submitPassword(dialog.user, password)}
        />
      )}
    </>
  )
}
