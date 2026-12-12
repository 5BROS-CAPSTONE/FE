import { Fragment, useEffect, useState } from 'react'
import { useAuth } from '@/auth/authContext'
import { ApiError, apiRequest, errorMessage } from '@/auth/api'
import { roleLabels, rolePermissions, type AppRole, type BackendRole } from '@/auth/model'
import { Notice, PageIntro, Panel, tableClass, tdClass, thClass } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import { actionText, resourceLabels, roleDescriptions } from './roleInfo'

interface RoleRecord {
  name: AppRole
  label: string
  permissions: string[]
}
export default function RolesPage() {
  const { session, expire } = useAuth()
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const token = session?.accessToken
  const mode = session?.mode
  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const next =
          mode === 'demo'
            ? [
                ...(Object.keys(rolePermissions) as BackendRole[]).map((name) => ({
                  name,
                  label: roleLabels[name],
                  permissions: rolePermissions[name],
                })),
                // Khách hàng không có quyền nội bộ; quyền sở hữu dữ liệu được kiểm theo từng API.
                { name: 'CUSTOMER' as const, label: roleLabels.CUSTOMER, permissions: [] },
              ]
            : await apiRequest<RoleRecord[]>('/roles', token)
        if (active) setRoles(next)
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
  const permissions = [...new Set(roles.flatMap((role) => role.permissions))].sort()
  const resources = [...new Set(permissions.map((permission) => permission.split(':')[0]))]

  return (
    <>
      <PageIntro
        eyebrow="Người dùng và truy cập"
        title="Vai trò và quyền"
        description="Mỗi tài khoản có đúng một vai trò. Quyền của vai trò do hệ thống quy định; muốn đổi cần dev lead duyệt và sửa ở BE."
        actions={
          <Button variant="outline" icon="refresh" onClick={() => setReload((value) => value + 1)}>
            Tải lại
          </Button>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {loading ? (
        <p role="status">Đang tải vai trò…</p>
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {roles.map((role) => (
              <div
                key={role.name}
                className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-5 py-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-on-surface">{roleLabels[role.name] ?? role.label}</p>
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
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={thClass}>Quyền</th>
                    {roles.map((role) => (
                      <th key={role.name} className={`${thClass} text-center`}>
                        {roleLabels[role.name] ?? role.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {resources.map((resource) => (
                    <Fragment key={resource}>
                      <tr>
                        <td
                          colSpan={roles.length + 1}
                          className="bg-surface-container-low/60 px-4 py-2 text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                        >
                          {resourceLabels[resource] ?? resource}
                        </td>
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
                              const granted = role.permissions.includes(permission)
                              return (
                                <td key={role.name} className={`${tdClass} text-center`}>
                                  <span
                                    role="img"
                                    aria-label={`${roleLabels[role.name] ?? role.label} ${granted ? 'có' : 'không có'} quyền ${permission}`}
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
        </>
      )}
    </>
  )
}
