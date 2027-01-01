import { roleLabels } from '@/auth/model'
import type { RoleRecord } from './accountsApi'

export const nameOf = (role: RoleRecord) => roleLabels[role.name] ?? role.label
export const adjustable = (role: RoleRecord) => role.adjustablePermissions ?? []
