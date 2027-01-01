import { Fragment, useEffect, useState } from 'react'
import Loading from '@/components/ui/Loading'
import { useAuth } from '@/auth/authContext'
import { ApiError, errorMessage } from '@/auth/api'
import { allPermissions, roleLabels } from '@/auth/model'
import { togglePermission } from '@/auth/permissionRules'
import { Notice, PageIntro, Panel, tableClass, tdClass, thClass } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import { FormActionBar } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import { listRoles, updateRolePermissions, type RoleRecord } from './accountsApi'
import { formatDateTime } from './adminHelpers'
import ConfirmChangesDialog from './ConfirmChangesDialog'
import { actionText, permissionLabel, resourceLabels, roleDescriptions } from './roleInfo'

/** Quyền đang tích trên màn hình của từng vai trò. */
type Draft = Record<string, string[]>

const toDraft = (roles: RoleRecord[]): Draft => Object.fromEntries(roles.map((role) => [role.name, role.permissions]))
const nameOf = (role: RoleRecord) => roleLabels[role.name] ?? role.label
const adjustable = (role: RoleRecord) => role.adjustablePermissions ?? []
const groupClass = 'bg-surface-container-low/60 px-4 py-2 text-xs font-bold text-on-surface-variant'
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
  const resources = [...new Set(permissions.map((permission) => permission.split(':')[0]))]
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
      <PageIntro
        title="Vai trò và quyền"
        description="Mỗi tài khoản có đúng một vai trò. Tích hoặc bỏ tích để đổi quyền của cả vai trò đó, rồi bấm Lưu."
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
          <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {roles.map((role) => (
              <div
                key={role.name}
                className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-5 py-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-on-surface">{nameOf(role)}</p>
                  <span className="font-mono text-xs text-on-surface-variant">{role.name}</span>
                </div>
                <p className="mt-1 text-sm text-on-surface-variant">{roleDescriptions[role.name]}</p>
                <p className="mt-2 text-xs font-semibold text-primary">
                  {role.permissions.length
                    ? `${role.permissions.length} quyền nội bộ`
                    : role.name === 'CUSTOMER'
                      ? 'Chỉ dữ liệu của chính mình'
                      : 'Chưa có quyền API nghiệp vụ'}
                </p>
              </div>
            ))}
          </div>
          <Panel title="Ma trận quyền" aside={`${permissions.length} quyền · ${roles.length} vai trò`}>
            <p className="px-5 py-3 text-body-sm text-on-surface-variant">
              Ô vuông là quyền đổi được. Dấu tròn và dấu gạch là cố định: tài khoản và cấu hình hệ thống chỉ Quản trị,
              cánh đồng chỉ Quản lý, con số an toàn chỉ Chuyên gia. Quyền xử lý phiếu và chuyến bay đi theo vai trò,
              không nằm trong bảng này.
            </p>
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={thClass}>Quyền</th>
                    {roles.map((role) => (
                      <th key={role.name} className={`${thClass} text-center`}>
                        {nameOf(role)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {resources.map((resource) => (
                    <Fragment key={resource}>
                      <tr>
                        <td className={groupClass}>{resourceLabels[resource] ?? resource}</td>
                        {/* Nhắc lại tên vai trò: bảng dài, cuộn xuống là khuất dòng đầu. */}
                        {roles.map((role) => (
                          <td key={role.name} className={`${groupClass} text-center`}>
                            {nameOf(role)}
                          </td>
                        ))}
                      </tr>
                      {permissions
                        .filter((permission) => permission.startsWith(`${resource}:`))
                        .map((permission) => (
                          <tr key={permission}>
                            <td className={`${tdClass} min-w-48 whitespace-nowrap`}>
                              {actionText[permission.split(':')[1]] ?? permission.split(':')[1]}
                              <span className="block font-mono text-xs text-on-surface-variant">{permission}</span>
                            </td>
                            {roles.map((role) => {
                              const granted = has(role, permission)
                              return adjustable(role).includes(permission) ? (
                                <td
                                  key={role.name}
                                  className={`${tdClass} text-center ${changed(role, permission) ? 'bg-warning-container' : ''}`}
                                >
                                  <input
                                    type="checkbox"
                                    className="size-5 cursor-pointer accent-primary"
                                    aria-label={`${nameOf(role)} – ${permissionLabel(permission)}`}
                                    checked={granted}
                                    onChange={() => toggle(role, permission)}
                                  />
                                </td>
                              ) : (
                                <td key={role.name} className={`${tdClass} text-center`}>
                                  <span
                                    role="img"
                                    title="Cố định, không đổi được"
                                    aria-label={`${nameOf(role)} ${granted ? 'có' : 'không có'} quyền ${permission}`}
                                    className={granted ? 'text-primary' : 'text-outline-variant'}
                                  >
                                    <Icon name={granted ? 'check_circle' : 'remove'} size={18} filled={granted} />
                                  </span>
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          {edited.length > 0 && (
            <ul className="mt-4 text-body-sm text-on-surface-variant">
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
