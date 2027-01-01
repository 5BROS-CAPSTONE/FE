import { useEffect, useState } from 'react'
import Loading from '@/components/ui/Loading'
import { useAuth } from '@/auth/authContext'
import { ApiError, errorMessage } from '@/auth/api'
import { allPermissions } from '@/auth/model'
import { togglePermission } from '@/auth/permissionRules'
import { Notice } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import { FormActionBar } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import PageHeading from '@/components/ui/PageHeading'
import { listRoles, updateRolePermissions, type RoleRecord } from './accountsApi'
import ConfirmChangesDialog from './ConfirmChangesDialog'
import PermissionMatrix from './PermissionMatrix'
import { formatDateTime } from './adminHelpers'
import { adjustable, nameOf } from './permissionView'
import { permissionLabel } from './roleInfo'

/** Quyền đang tích trên màn hình của từng vai trò. */
type Draft = Record<string, string[]>

const toDraft = (roles: RoleRecord[]): Draft => Object.fromEntries(roles.map((role) => [role.name, role.permissions]))
const order: readonly string[] = allPermissions
const byOrder = (a: string, b: string) => order.indexOf(a) - order.indexOf(b)

export default function RolesPage() {
  const { session, expire } = useAuth()
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [draft, setDraft] = useState<Draft>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const token = session?.accessToken
  const mode = session?.mode ?? 'demo'
  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const next = await listRoles(mode, token)
        if (active) {
          setRoles(next)
          setDraft(toDraft(next))
        }
      } catch (failure) {
        if (active) {
          if (failure instanceof ApiError && failure.status === 401) expire()
          else setError(errorMessage(failure))
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [token, mode, expire, reload])
  const permissions = [
    ...new Set(roles.flatMap((role) => [...role.permissions, ...(role.defaultPermissions ?? []), ...adjustable(role)])),
  ].sort(byOrder)
  const has = (role: RoleRecord, permission: string) => (draft[role.name] ?? []).includes(permission)
  const changed = (role: RoleRecord, permission: string) =>
    has(role, permission) !== role.permissions.includes(permission)
  const changes = roles.flatMap((role) =>
    permissions
      .filter((permission) => changed(role, permission))
      .map((permission) => ({
        key: `${role.name} ${permission}`,
        label: `${nameOf(role)} – ${permissionLabel(permission)}`,
        before: has(role, permission) ? 'Không có' : 'Có',
        after: has(role, permission) ? 'Có' : 'Không có',
      })),
  )
  const customised = roles.some(
    (role) =>
      adjustable(role).length > 0 &&
      permissions.some((permission) => has(role, permission) !== !!role.defaultPermissions?.includes(permission)),
  )
  const edited = roles.filter((role) => role.updatedByName && role.updatedAt)

  const toggle = (role: RoleRecord, permission: string) => {
    setDone('')
    setDraft((current) => ({
      ...current,
      [role.name]: togglePermission(current[role.name], permission, !current[role.name].includes(permission)),
    }))
  }
  const restore = () => {
    setDone('')
    setDraft(
      Object.fromEntries(
        roles.map((role) => [
          role.name,
          adjustable(role).length ? (role.defaultPermissions ?? role.permissions) : role.permissions,
        ]),
      ),
    )
  }
  const save = async (reason: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const next = await updateRolePermissions(
        mode,
        token,
        session?.user.fullName ?? 'Quản trị viên',
        roles
          .filter((role) => permissions.some((permission) => changed(role, permission)))
          .map((role) => ({ role: role.name, permissions: draft[role.name], version: role.version ?? 0 })),
        reason,
      )
      setRoles(next)
      setDraft(toDraft(next))
      setDone('Đã lưu. Người đang đăng nhập được áp dụng ngay, menu của họ đổi khi tải lại trang.')
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) expire()
      else setError(errorMessage(failure))
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <div className={changes.length ? 'ui-form-layout' : undefined}>
      <PageHeading
        title="Vai trò và quyền"
        subtitle="Mỗi tài khoản có đúng một vai trò. Đổi quyền ở đây là đổi cho mọi người giữ vai trò đó."
        actions={
          <>
            <Button
              variant="outline"
              icon="refresh"
              onClick={() => {
                setDone('')
                setReload((value) => value + 1)
              }}
            >
              Tải lại
            </Button>
            <Button
              variant="outline"
              icon="settings_backup_restore"
              disabled={loading || !customised}
              onClick={restore}
            >
              Khôi phục mặc định
            </Button>
          </>
        }
      />
      {error && (
        <Notice tone="error" alert>
          {error}
        </Notice>
      )}
      {done && (
        <div role="status">
          <Notice tone="success">{done}</Notice>
        </div>
      )}
      {loading ? (
        <Loading>Đang tải vai trò</Loading>
      ) : (
        <>
          <p className="permission-note">
            <span>
              <Icon name="check_box" size={18} /> Đổi được, bấm vào ô để bật hoặc tắt
            </span>
            <span>
              <Icon name="lock" size={18} /> Cố định, luôn có
            </span>
            <span>
              <Icon name="remove" size={18} /> Không cấp được cho vai trò này
            </span>
          </p>
          <PermissionMatrix roles={roles} permissions={permissions} has={has} changed={changed} onToggle={toggle} />
          {edited.length > 0 && (
            <ul className="permission-edited">
              {edited.map((role) => (
                <li key={role.name}>
                  {nameOf(role)}: sửa lần cuối bởi {role.updatedByName}, {formatDateTime(role.updatedAt!)}.
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {changes.length > 0 && (
        <FormActionBar status={`${changes.length} thay đổi chưa lưu`}>
          <Button variant="outline" onClick={() => setDraft(toDraft(roles))}>
            Hoàn tác
          </Button>
          <Button icon="save" onClick={() => setConfirming(true)}>
            Lưu thay đổi
          </Button>
        </FormActionBar>
      )}
      {confirming && (
        <ConfirmChangesDialog
          title="Lưu quyền của vai trò"
          changes={changes}
          busy={busy}
          onClose={() => !busy && setConfirming(false)}
          onConfirm={save}
        />
      )}
    </div>
  )
}
