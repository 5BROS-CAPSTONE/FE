import { apiRequest } from '@/auth/api'
import { demoAccounts } from '@/auth/demoAccounts'
import { roleLabels, staffRoles, type AppRole, type AuthUser, type CustomerProfile } from '@/auth/model'
import { demoPermissionsFor } from '@/mocks/rolePermissions'

/** Sáu vai trò backend nhận, đúng thứ tự hiển thị. Mỗi tài khoản giữ đúng một vai trò. */
export const backendRoles: AppRole[] = ['ADMIN', ...staffRoles, 'CUSTOMER']

/** Khách và nhân viên không đổi qua lại được (backend trả 409 CUSTOMER_ROLE_LOCKED). */
export const isCustomer = (user: Pick<AuthUser, 'roles'>) => user.roles.includes('CUSTOMER')

// Giữ khớp với CustomerProfileRequest bên backend.
export const customerNameMaxLength = 160
const phonePattern = /^\+?[0-9][0-9 .-]{6,18}[0-9]$/

// Giữ khớp với PasswordPolicy bên backend. Lệch hai con số này thì người dùng
// điền xong mới biết sai, mà lỗi lại hiện bằng tiếng Anh từ máy chủ.
export const passwordMinLength = 8
export const passwordMaxBytes = 72

export interface AccountPage {
  items: AuthUser[]
  totalElements: number
  totalPages: number
}

export interface AccountQuery {
  search: string
  status: string
  role?: string
  page: number
  size: number
}

/** Ô nhập hồ sơ khách hàng. Chuỗi rỗng nghĩa là bỏ trống. */
export interface CustomerProfileInput {
  displayName: string
  phone: string
}

export interface NewAccount {
  email: string
  fullName: string
  /** Bỏ trống với khách hàng: khách tự đặt mật khẩu qua link kích hoạt. */
  password: string
  roles: AppRole[]
  /** Chỉ dùng khi vai trò là CUSTOMER. */
  customerProfile?: CustomerProfileInput
}

export interface AccountEdit {
  email: string
  fullName: string
  status: AuthUser['status']
  /** Lý do khóa hoặc mở khóa, ghi vào nhật ký. */
  reason?: string
  /** Chỉ có với tài khoản khách hàng. */
  customerProfile?: CustomerProfileInput
}

const utf8Bytes = (value: string) => new TextEncoder().encode(value).length

/** Trả về lời giải thích đầu tiên tìm được, hoặc null khi mật khẩu dùng được. */
export function passwordProblem(password: string): string | null {
  if (password.length < passwordMinLength) return `Mật khẩu cần ít nhất ${passwordMinLength} ký tự.`
  if (utf8Bytes(password) > passwordMaxBytes) return `Mật khẩu quá dài, tối đa ${passwordMaxBytes} byte UTF-8.`
  return null
}

/** Kiểm tra hồ sơ khách hàng; requireName là true khi sửa, vì lúc tạo để trống thì lấy họ và tên. */
export function customerProfileProblem(profile: CustomerProfileInput, requireName: boolean): string | null {
  const name = profile.displayName.trim()
  if (requireName && !name) return 'Chưa nhập tên khách hàng.'
  if (name.length > customerNameMaxLength) return `Tên khách hàng tối đa ${customerNameMaxLength} ký tự.`
  const phone = profile.phone.trim()
  if (phone && !phonePattern.test(phone))
    return 'Số điện thoại chỉ gồm chữ số, dấu cách, dấu chấm, gạch nối, có thể bắt đầu bằng +.'
  return null
}

/** Kiểm tra tại chỗ trước khi gọi máy chủ. Backend vẫn kiểm lại, đây chỉ để phản hồi nhanh. */
export function newAccountProblem(account: NewAccount): string | null {
  if (!account.email.trim()) return 'Chưa nhập email.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email.trim())) return 'Email không đúng định dạng.'
  if (!account.fullName.trim()) return 'Chưa nhập họ và tên.'
  if (account.roles.length !== 1) return 'Chọn một vai trò.'
  if (account.roles[0] === 'CUSTOMER') {
    return account.customerProfile ? customerProfileProblem(account.customerProfile, false) : null
  }
  return passwordProblem(account.password)
}

const profileBody = (profile: CustomerProfileInput) => ({
  displayName: profile.displayName.trim(),
  phone: profile.phone.trim(),
})

// Chế độ demo không có máy chủ, nên giữ một bản sao trong bộ nhớ để các thao tác
// tạo và sửa hiện ra ngay. Dữ liệu mất khi tải lại trang, đúng tính chất bản demo.
let demoStore: AuthUser[] = structuredClone(demoAccounts)

export function resetDemoStore() {
  demoStore = structuredClone(demoAccounts)
}

const now = () => new Date().toISOString()

const demoFind = (id: string) => {
  const user = demoStore.find((item) => item.id === id)
  if (!user) throw new Error('Không tìm thấy tài khoản trong dữ liệu demo.')
  return user
}

const demoReplace = (id: string, patch: Partial<AuthUser>) => {
  const updated = { ...demoFind(id), ...patch, updatedAt: now() }
  demoStore = demoStore.map((item) => (item.id === id ? updated : item))
  return updated
}

export async function listAccounts(mode: string, token: string | undefined, query: AccountQuery): Promise<AccountPage> {
  if (mode === 'demo') {
    const keyword = query.search.trim().toLowerCase()
    const items = demoStore.filter(
      (user) =>
        `${user.email} ${user.fullName} ${user.customerProfile?.displayName ?? ''}`.toLowerCase().includes(keyword) &&
        (!query.status || user.status === query.status) &&
        (!query.role || user.roles.includes(query.role as AppRole)),
    )
    return { items, totalElements: items.length, totalPages: 1 }
  }
  const params = new URLSearchParams({ search: query.search, page: String(query.page), size: String(query.size) })
  if (query.status) params.set('status', query.status)
  if (query.role) params.set('role', query.role)
  return apiRequest<AccountPage>(`/users?${params}`, token)
}

export async function createAccount(mode: string, token: string | undefined, account: NewAccount): Promise<AuthUser> {
  if (mode === 'demo') {
    const email = account.email.trim().toLowerCase()
    if (demoStore.some((user) => user.email.toLowerCase() === email))
      throw new Error('Email này đã được cấp cho một tài khoản khác.')
    const fullName = account.fullName.trim()
    const profile = account.customerProfile ? profileBody(account.customerProfile) : undefined
    const created: AuthUser = {
      id: `demo-${Date.now()}`,
      email,
      fullName,
      roles: account.roles,
      status: 'ACTIVE',
      createdAt: now(),
      updatedAt: now(),
      customerProfile: account.roles.includes('CUSTOMER')
        ? { displayName: profile?.displayName || fullName, phone: profile?.phone || null }
        : null,
      activationPending: account.roles.includes('CUSTOMER'),
    }
    demoStore = [created, ...demoStore]
    return created
  }
  return apiRequest<AuthUser>('/users', token, {
    method: 'POST',
    body: JSON.stringify({
      email: account.email.trim(),
      fullName: account.fullName.trim(),
      ...(account.roles.includes('CUSTOMER') ? {} : { password: account.password }),
      roles: account.roles,
      ...(account.roles.includes('CUSTOMER') && account.customerProfile
        ? { customerProfile: profileBody(account.customerProfile) }
        : {}),
    }),
  })
}

export async function updateAccount(
  mode: string,
  token: string | undefined,
  id: string,
  edit: AccountEdit,
): Promise<AuthUser> {
  if (mode === 'demo')
    return demoReplace(id, {
      email: edit.email.trim().toLowerCase(),
      fullName: edit.fullName.trim(),
      status: edit.status,
    })
  return apiRequest<AuthUser>(`/users/${id}`, token, {
    method: 'PUT',
    body: JSON.stringify({
      email: edit.email.trim(),
      fullName: edit.fullName.trim(),
      status: edit.status,
      ...(edit.reason?.trim() ? { reason: edit.reason.trim() } : {}),
    }),
  })
}

export async function updateCustomerProfile(
  mode: string,
  token: string | undefined,
  id: string,
  profile: CustomerProfileInput,
): Promise<AuthUser> {
  const body = profileBody(profile)
  if (mode === 'demo') {
    const customerProfile: CustomerProfile = { displayName: body.displayName, phone: body.phone || null }
    return demoReplace(id, { customerProfile })
  }
  return apiRequest<AuthUser>(`/users/${id}/customer-profile`, token, { method: 'PUT', body: JSON.stringify(body) })
}

export async function assignRoles(
  mode: string,
  token: string | undefined,
  id: string,
  roles: AppRole[],
): Promise<AuthUser> {
  if (mode === 'demo') {
    if (isCustomer(demoFind(id)) !== roles.includes('CUSTOMER'))
      throw new Error('Không đổi được giữa vai trò khách hàng và nhân viên. Hãy tạo tài khoản mới.')
    return demoReplace(id, { roles })
  }
  return apiRequest<AuthUser>(`/users/${id}/roles`, token, { method: 'PUT', body: JSON.stringify({ roles }) })
}

export interface ActivationLink {
  token: string
  expiresAt: string
}

/** Link khách mở để tự đặt mật khẩu. Token nằm sau dấu # nên không bị gửi lên máy chủ hay ghi vào log. */
export const activationUrl = (token: string) => `${window.location.origin}/kich-hoat#token=${encodeURIComponent(token)}`

/** Cấp link kích hoạt mới cho khách hàng; link cũ chưa dùng sẽ hết hiệu lực. */
export async function issueActivationLink(
  mode: string,
  token: string | undefined,
  id: string,
): Promise<ActivationLink> {
  if (mode === 'demo') {
    if (!isCustomer(demoFind(id))) throw new Error('Tài khoản này không phải khách hàng.')
    return { token: `demo-${id}-${Date.now()}`, expiresAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString() }
  }
  return apiRequest<ActivationLink>(`/users/${id}/activation-link`, token, { method: 'POST' })
}

export async function resetAccountPassword(
  mode: string,
  token: string | undefined,
  id: string,
  password: string,
): Promise<AuthUser> {
  if (mode === 'demo') return demoReplace(id, {})
  return apiRequest<AuthUser>(`/users/${id}/password`, token, { method: 'PUT', body: JSON.stringify({ password }) })
}

export interface RoleRecord {
  name: AppRole
  label: string
  permissions: string[]
}

/** Danh sách vai trò và quyền kèm theo; chế độ demo dựng từ src/mocks, chế độ api lấy từ GET /roles. */
export async function listRoles(mode: string, token: string | undefined): Promise<RoleRecord[]> {
  if (mode === 'demo') {
    return backendRoles.map((name) => ({
      name,
      label: roleLabels[name],
      permissions: demoPermissionsFor([name]),
    }))
  }
  return apiRequest<RoleRecord[]>('/roles', token)
}

/** Xem một tài khoản (S5.2.3). */
export async function getAccount(mode: string, token: string | undefined, id: string): Promise<AuthUser> {
  if (mode === 'demo') return structuredClone(demoFind(id))
  return apiRequest<AuthUser>(`/users/${id}`, token)
}

/** Backend cho tối đa 100 dòng một trang; dừng ở mức này để một lần làm mới không kéo quá lâu. */
const overviewPageSize = 100
const overviewMaxPages = 20

/**
 * Lấy toàn bộ tài khoản cho màn Tổng quan, gộp nhiều trang.
 * truncated là true khi hệ thống có nhiều hơn mức tối đa và số liệu chỉ tính trên phần đã lấy.
 */
export async function listAllAccounts(
  mode: string,
  token: string | undefined,
): Promise<{ items: AuthUser[]; totalElements: number; truncated: boolean }> {
  const items: AuthUser[] = []
  let totalElements = 0
  for (let page = 0; page < overviewMaxPages; page += 1) {
    const result = await listAccounts(mode, token, { search: '', status: '', page, size: overviewPageSize })
    items.push(...result.items)
    totalElements = result.totalElements
    if (page + 1 >= result.totalPages || !result.items.length) break
  }
  return { items, totalElements, truncated: items.length < totalElements }
}
