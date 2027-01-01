import { Fragment } from 'react'
import Icon from '@/components/ui/Icon'
import type { RoleRecord } from './accountsApi'
import { adjustable, nameOf } from './permissionView'
import { actionText, permissionLabel, resourceIcons, resourceLabels, roleIcons } from './roleInfo'

interface PermissionMatrixProps {
  roles: RoleRecord[]
  permissions: string[]
  /** Quyền đang bật trên màn hình, kể cả chưa lưu. */
  has: (role: RoleRecord, permission: string) => boolean
  changed: (role: RoleRecord, permission: string) => boolean
  onToggle: (role: RoleRecord, permission: string) => void
}

const resourceOf = (permission: string) => permission.split(':')[0]
const actionOf = (permission: string) => {
  const action = permission.split(':')[1]
  return actionText[action] ?? action
}

/** Mọi vai trò cạnh nhau; dòng tên vai trò và cột tên quyền đứng yên khi cuộn. */
export default function PermissionMatrix({ roles, permissions, has, changed, onToggle }: PermissionMatrixProps) {
  const resources = [...new Set(permissions.map(resourceOf))]
  return (
    <div className="permission-matrix" tabIndex={0} role="region" aria-label="Bảng so sánh quyền">
      <table>
        <thead>
          <tr>
            <th scope="col">Quyền</th>
            {roles.map((role) => (
              <th key={role.name} scope="col">
                <Icon name={roleIcons[role.name] ?? 'person'} />
                {nameOf(role)}
                <small>{permissions.filter((permission) => has(role, permission)).length} quyền</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {resources.map((resource) => (
            <Fragment key={resource}>
              <tr className="permission-group">
                <th scope="colgroup" colSpan={roles.length + 1}>
                  <span>
                    <Icon name={resourceIcons[resource] ?? 'key'} size={18} />
                    {resourceLabels[resource] ?? resource}
                  </span>
                </th>
              </tr>
              {permissions
                .filter((permission) => resourceOf(permission) === resource)
                .map((permission) => (
                  <tr key={permission}>
                    <th scope="row">{actionOf(permission)}</th>
                    {roles.map((role) => {
                      const granted = has(role, permission)
                      return (
                        <td key={role.name} data-changed={changed(role, permission) || undefined}>
                          {adjustable(role).includes(permission) ? (
                            <label>
                              <input
                                type="checkbox"
                                aria-label={`${nameOf(role)} – ${permissionLabel(permission)}`}
                                checked={granted}
                                onChange={() => onToggle(role, permission)}
                              />
                            </label>
                          ) : (
                            <span
                              role="img"
                              title="Cố định, không đổi được"
                              aria-label={`${nameOf(role)} ${granted ? 'có' : 'không có'} quyền ${permission}`}
                              data-granted={granted || undefined}
                            >
                              <Icon name={granted ? 'lock' : 'remove'} size={18} />
                            </span>
                          )}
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
  )
}
