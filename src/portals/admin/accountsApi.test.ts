import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/auth/api'
import { demoPermissionsFor } from '@/mocks/rolePermissions'
import {
  activationUrl,
  assignRoles,
  backendRoles,
  createAccount,
  customerProfileProblem,
  listAccounts,
  listRoles,
  newAccountProblem,
  passwordMaxBytes,
  passwordMinLength,
  passwordProblem,
  resetDemoStore,
  updateAccount,
  updateCustomerProfile,
} from './accountsApi'

const good = {
  email: 'nhanvien@5bros.local',
  fullName: 'Nguyễn Văn A',
  password: 'MatKhau@123',
  roles: ['MANAGER'] as const,
}

describe('passwordProblem', () => {
  it('đòi đủ độ dài tối thiểu', () => {
    expect(passwordProblem('a'.repeat(passwordMinLength - 1))).toContain(String(passwordMinLength))
    expect(passwordProblem('a'.repeat(passwordMinLength))).toBeNull()
  })

  it('đếm theo byte UTF-8 chứ không theo ký tự', () => {
    // Mỗi chữ cái có dấu chiếm nhiều hơn một byte, nên chuỗi ngắn vẫn có thể vượt giới hạn.
    const vietnamese = 'ế'.repeat(30)
    expect(vietnamese.length).toBeLessThan(passwordMaxBytes)
    expect(new TextEncoder().encode(vietnamese).length).toBeGreaterThan(passwordMaxBytes)
    expect(passwordProblem(vietnamese)).toContain('byte')
  })

  it('chấp nhận chuỗi dài đúng bằng giới hạn', () => {
    expect(passwordProblem('a'.repeat(passwordMaxBytes))).toBeNull()
    expect(passwordProblem('a'.repeat(passwordMaxBytes + 1))).toContain('byte')
  })
})

describe('newAccountProblem', () => {
  it('cho qua tài khoản hợp lệ', () => {
    expect(newAccountProblem({ ...good, roles: [...good.roles] })).toBeNull()
  })

  it.each([
    ['email trống', { email: '  ' }, 'email'],
    ['email sai định dạng', { email: 'khong-phai-email' }, 'định dạng'],
    ['thiếu họ tên', { fullName: '   ' }, 'họ và tên'],
    ['chưa chọn vai trò', { roles: [] }, 'vai trò'],
    ['chọn hai vai trò', { roles: ['MANAGER' as const, 'EXPERT' as const] }, 'vai trò'],
    ['mật khẩu quá ngắn', { password: 'abc' }, 'ký tự'],
  ])('bắt được %s', (_name, patch, phrase) => {
    const problem = newAccountProblem({ ...good, roles: [...good.roles], ...patch })
    expect(problem?.toLowerCase()).toContain(phrase)
  })

  it('báo lỗi email trước khi báo lỗi mật khẩu', () => {
    const problem = newAccountProblem({ ...good, roles: [...good.roles], email: '', password: 'x' })
    expect(problem?.toLowerCase()).toContain('email')
  })
})

describe('mật khẩu khi cấp tài khoản', () => {
  // AUTH-02: Admin không đặt mật khẩu cho khách; khách tự đặt qua link kích hoạt.
  it('khách hàng không cần mật khẩu', () => {
    expect(newAccountProblem({ ...good, roles: ['CUSTOMER'], password: '' })).toBeNull()
  })

  it('nhân viên vẫn bắt buộc mật khẩu', () => {
    expect(newAccountProblem({ ...good, roles: ['OPERATOR'], password: '' })).toContain('ký tự')
  })
})

describe('activationUrl', () => {
  it('đặt token sau dấu # để không bị gửi lên máy chủ', () => {
    expect(activationUrl('abc_-123')).toBe(`${window.location.origin}/kich-hoat#token=abc_-123`)
  })
})

describe('đúng một vai trò mỗi tài khoản', () => {
  // BPMN "S5 - Người dùng & Phân quyền / Phân quyền" ghi rõ bước "Chọn 1 role".
  it('nhận đúng một vai trò', () => {
    expect(newAccountProblem({ ...good, roles: ['OPERATOR'] })).toBeNull()
  })

  it('từ chối nhiều hơn một vai trò', () => {
    expect(newAccountProblem({ ...good, roles: ['OPERATOR', 'MANAGER'] })).toBe('Chọn một vai trò.')
  })
})

describe('backendRoles', () => {
  // TECH-08: backend có CUSTOMER và đã bỏ ANALYST.
  it('liệt kê đúng sáu vai trò backend, có CUSTOMER và không còn ANALYST', () => {
    expect(backendRoles).toEqual(['ADMIN', 'MANAGER', 'EXPERT', 'OPERATOR', 'TECHNICIAN', 'CUSTOMER'])
  })
})

describe('customerProfileProblem', () => {
  it('cho để trống tên khi tạo, nhưng bắt buộc khi sửa', () => {
    expect(customerProfileProblem({ displayName: ' ', phone: '' }, false)).toBeNull()
    expect(customerProfileProblem({ displayName: ' ', phone: '' }, true)).toContain('tên khách hàng')
  })

  it.each(['0901234567', '0901 234 567', '+84 90-123.4567'])('nhận số điện thoại %s', (phone) => {
    expect(customerProfileProblem({ displayName: 'HTX', phone }, true)).toBeNull()
  })

  it.each(['goi-toi', '123', '09012345678901234567890'])('từ chối số điện thoại %s', (phone) => {
    expect(customerProfileProblem({ displayName: 'HTX', phone }, true)).toContain('Số điện thoại')
  })

  it('giới hạn tên khách hàng 160 ký tự như backend', () => {
    expect(customerProfileProblem({ displayName: 'x'.repeat(161), phone: '' }, true)).toContain('160')
  })
})

describe('chế độ demo', () => {
  beforeEach(resetDemoStore)

  it('lọc được tài khoản khách hàng theo vai trò', async () => {
    const result = await listAccounts('demo', undefined, {
      search: '',
      status: '',
      role: 'CUSTOMER',
      page: 0,
      size: 20,
    })
    expect(result.items.length).toBeGreaterThan(0)
    expect(result.items.every((user) => user.roles.includes('CUSTOMER'))).toBe(true)
  })

  it('tạo khách hàng kèm hồ sơ; để trống tên thì lấy họ và tên', async () => {
    const created = await createAccount('demo', undefined, {
      ...good,
      email: 'khach@5bros.local',
      roles: ['CUSTOMER'],
      customerProfile: { displayName: '  ', phone: '0901234567' },
    })
    expect(created.customerProfile).toEqual({ displayName: good.fullName, phone: '0901234567' })

    const staff = await createAccount('demo', undefined, { ...good, roles: [...good.roles] })
    expect(staff.customerProfile).toBeNull()
  })

  it('tìm được khách hàng theo tên khách hàng', async () => {
    await createAccount('demo', undefined, {
      ...good,
      email: 'htx@5bros.local',
      roles: ['CUSTOMER'],
      customerProfile: { displayName: 'HTX Phú Thạnh', phone: '' },
    })
    const result = await listAccounts('demo', undefined, { search: 'phú thạnh', status: '', page: 0, size: 20 })
    expect(result.items.map((user) => user.email)).toEqual(['htx@5bros.local'])
  })

  it('sửa hồ sơ khách hàng, xoá số điện thoại khi để trống', async () => {
    const updated = await updateCustomerProfile('demo', undefined, 'demo-customer', {
      displayName: ' HTX Mới ',
      phone: '',
    })
    expect(updated.customerProfile).toEqual({ displayName: 'HTX Mới', phone: null })
  })

  it('không đổi qua lại giữa vai trò khách hàng và nhân viên', async () => {
    await expect(assignRoles('demo', undefined, 'demo-customer', ['OPERATOR'])).rejects.toThrow(/tạo tài khoản mới/)
    await expect(assignRoles('demo', undefined, 'demo-operator', ['CUSTOMER'])).rejects.toThrow(/tạo tài khoản mới/)
    const moved = await assignRoles('demo', undefined, 'demo-operator', ['TECHNICIAN'])
    expect(moved.roles).toEqual(['TECHNICIAN'])
  })

  it('tài khoản vừa tạo xuất hiện trong danh sách', async () => {
    await createAccount('demo', undefined, { ...good, roles: [...good.roles] })
    const result = await listAccounts('demo', undefined, { search: 'nhanvien', status: '', page: 0, size: 20 })
    expect(result.items.map((user) => user.email)).toContain(good.email)
  })

  it('từ chối email đã tồn tại, không phân biệt hoa thường', async () => {
    await createAccount('demo', undefined, { ...good, roles: [...good.roles] })
    await expect(
      createAccount('demo', undefined, { ...good, roles: [...good.roles], email: 'NHANVIEN@5bros.local' }),
    ).rejects.toThrow(/đã được cấp/)
  })

  it('lọc theo trạng thái sau khi khóa một tài khoản', async () => {
    const created = await createAccount('demo', undefined, { ...good, roles: [...good.roles] })
    await updateAccount('demo', undefined, created.id, {
      email: created.email,
      fullName: created.fullName,
      status: 'DISABLED',
    })
    const disabled = await listAccounts('demo', undefined, { search: '', status: 'DISABLED', page: 0, size: 20 })
    expect(disabled.items.map((user) => user.id)).toContain(created.id)
    const active = await listAccounts('demo', undefined, { search: '', status: 'ACTIVE', page: 0, size: 20 })
    expect(active.items.map((user) => user.id)).not.toContain(created.id)
  })
})

describe('listRoles', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('chế độ demo dựng đủ 6 vai trò với quyền lấy từ src/mocks và không gọi fetch', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const roles = await listRoles('demo', undefined)
    expect(roles.map((role) => role.name)).toEqual(backendRoles)
    for (const role of roles) {
      expect(role.permissions).toEqual(demoPermissionsFor([role.name]))
    }
    expect(roles.find((role) => role.name === 'CUSTOMER')?.permissions).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('chế độ api gọi GET /roles kèm Bearer token và trả về đúng dữ liệu máy chủ', async () => {
    const serverRoles = [
      { name: 'ADMIN', label: 'Quản trị hệ thống', permissions: ['user:read', 'user:assign-roles'] },
      { name: 'TECHNICIAN', label: 'Kỹ thuật viên bảo trì', permissions: ['drone:read'] },
    ]
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(serverRoles), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const roles = await listRoles('api', 'tok-admin')
    expect(roles).toEqual(serverRoles)
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/roles$/),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer tok-admin' }),
      }),
    )
  })

  it('chế độ api ném ApiError kèm mã lỗi khi GET /roles thất bại', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ detail: 'Máy chủ đang bận.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(listRoles('api', 'tok-admin')).rejects.toThrow(ApiError)
    await expect(listRoles('api', 'tok-admin')).rejects.toMatchObject({ status: 500, message: 'Máy chủ đang bận.' })
  })
})
