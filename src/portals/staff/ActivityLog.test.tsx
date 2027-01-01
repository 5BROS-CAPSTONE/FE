import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flattenNavigation, navigationFor } from '@/app/navigation'
import type { RequestsStore } from '@/features/requests/requestsContext'
import { RequestsContext } from '@/features/requests/requestsContext'
import type { AuditRecord } from '@/portals/admin/auditApi'
import { makeSession, renderWorkspace } from '@/test/dom'
import ActivityLogPage from './ActivityLogPage'
import { changesOf, groupByDay, namesFrom, periodOf, periodStart, resolveSearch, sentence } from './activityLog'

const id = (digit: string) =>
  `${digit.repeat(8)}-${digit.repeat(4)}-4${digit.repeat(3)}-8${digit.repeat(3)}-${digit.repeat(12)}`
const ticketId = id('1')
const fieldId = id('2')
const managerId = id('3')
const expertId = id('4')

const record = (patch: Partial<AuditRecord> = {}): AuditRecord => ({
  id: 'e1',
  actorId: managerId,
  actorEmail: 'ly@5bros.vn',
  actorName: 'Lê Quản Lý',
  actorRole: 'MANAGER',
  actorRoles: ['MANAGER'],
  ticketId,
  entityType: 'TICKET',
  entityKey: ticketId,
  actionCode: 'ASSIGN',
  before: { code: 'NV-001', status: 'UNDER_REVIEW', currentAssigneeId: managerId },
  after: { code: 'NV-001', status: 'IN_PROGRESS', currentAssigneeId: expertId },
  reason: null,
  occurredAt: new Date().toISOString(),
  ...patch,
})
const comment = record({
  id: 'e2',
  actionCode: 'COMMENT',
  before: null,
  after: { commentId: id('9'), internal: true },
})
const data = {
  staff: [
    { id: managerId, name: 'Lê Quản Lý', role: 'MANAGER' },
    { id: expertId, name: 'Phạm Chuyên Gia', role: 'EXPERT' },
  ],
  customers: [],
  fields: [{ id: fieldId, name: 'Ruộng lúa A' }],
  fieldTickets: [],
  missionTickets: [{ id: ticketId, code: 'NV-001' }],
} as unknown as RequestsStore['data']

let items: AuditRecord[]
let total: number
const server = vi.fn(async (input: string) => {
  void input
  return Response.json({ items, totalElements: total, totalPages: Math.ceil(total / 20) })
})
const lastUrl = () => decodeURIComponent(String(server.mock.lastCall?.[0]))

const open = async (mode: 'api' | 'demo' = 'api') => {
  render(
    renderWorkspace(
      <RequestsContext.Provider value={{ data } as RequestsStore}>
        <ActivityLogPage />
      </RequestsContext.Provider>,
      { portal: 'staff', user: { roles: ['MANAGER'] }, permissions: ['audit:read-operations'], mode },
    ),
  )
  if (mode === 'api') await screen.findByText(/trong \d+ hoạt động|Không có hoạt động$/)
  return userEvent.setup()
}

beforeEach(() => {
  items = [record(), comment]
  total = 2
  server.mockClear()
  window.scrollTo = vi.fn()
  vi.stubGlobal('fetch', server)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Nhật ký hoạt động của Manager', () => {
  it('mỗi dòng là một câu có tên thật, không lộ mã máy', async () => {
    const user = await open()
    expect(screen.getByRole('heading', { name: 'Nhật ký hoạt động' })).toBeTruthy()
    const assigned = screen.getByRole('button', { name: /Lê Quản Lý giao phiếu NV-001/ })
    expect(assigned.textContent).toContain('Trạng thái: Đang xem xét → Đang xử lý')
    // Dòng bình luận chỉ có mã máy, tên phiếu phải lấy từ dữ liệu phiếu.
    expect(screen.getByRole('button', { name: /bình luận trong phiếu NV-001/ })).toBeTruthy()
    await user.click(assigned)
    const table = within(screen.getByRole('table'))
    expect(table.getByText('Phạm Chuyên Gia')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Mở phiếu/ }).getAttribute('href')).toBe('/staff/quan-ly-phieu/NV-001')
    for (const code of [ticketId, managerId, expertId]) expect(document.body.textContent).not.toContain(code)
  })

  it('bấm lại thì đóng, mở dòng khác thì dòng cũ tự đóng', async () => {
    const user = await open()
    const [first, second] = [/giao phiếu/, /bình luận/].map((name) => screen.getByRole('button', { name }))
    await user.click(first)
    await user.click(second)
    expect(first.getAttribute('aria-expanded')).toBe('false')
    expect(second.getAttribute('aria-expanded')).toBe('true')
    await user.click(second)
    expect(second.getAttribute('aria-expanded')).toBe('false')
  })

  it('lọc nhanh theo loại và khoảng thời gian, xoá được hết', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Cánh đồng' }))
    await user.click(screen.getByRole('radio', { name: 'Hôm nay' }))
    await waitFor(() => expect(lastUrl()).toMatch(/entityType=FIELD.*from=/))
    await user.click(screen.getByRole('button', { name: 'Xoá hết bộ lọc' }))
    await waitFor(() => expect(lastUrl()).not.toMatch(/entityType|from=/))
    expect(screen.queryByRole('button', { name: 'Xoá hết bộ lọc' })).toBeNull()
  })

  it('bộ lọc thêm chỉ có phần nghiệp vụ, không có tài khoản và đăng nhập', async () => {
    const user = await open()
    expect(screen.queryByRole('combobox', { name: 'Hành động' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Thêm bộ lọc/ }))
    const types = within(screen.getByRole('combobox', { name: 'Loại đối tượng' }))
    for (const name of ['Drone', 'Pin', 'File đo độ chai pin', 'Lượt bay', 'Thiết lập vận hành'])
      expect(types.getByRole('option', { name })).toBeTruthy()
    expect(types.queryByRole('option', { name: 'Tài khoản' })).toBeNull()
    const actions = within(screen.getByRole('combobox', { name: 'Hành động' }))
    for (const name of ['Thay ranh giới', 'Bắt đầu bảo trì', 'Ghi mức pin trước bay', 'Ngưng cánh đồng'])
      expect(actions.getByRole('option', { name })).toBeTruthy()
    expect(actions.queryByRole('option', { name: 'Đăng nhập' })).toBeNull()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Vai trò người làm' }), 'OPERATOR')
    await waitFor(() => expect(lastUrl()).toContain('actorRole=OPERATOR'))
    expect(screen.getByRole('button', { name: 'Thêm bộ lọc (1)' })).toBeTruthy()
  })

  it('xem mọi việc của một phiếu hoặc một người rồi bỏ lọc', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: /giao phiếu/ }))
    await user.click(screen.getByRole('button', { name: 'Xem cả phiếu này' }))
    await waitFor(() => expect(lastUrl()).toContain(`ticketId=${ticketId}`))
    await user.click(screen.getByRole('button', { name: /Chỉ phiếu NV-001/ }))
    await waitFor(() => expect(lastUrl()).not.toContain('ticketId'))
    await user.click(screen.getByRole('button', { name: /giao phiếu/ }))
    await user.click(screen.getByRole('button', { name: 'Xem việc của người này' }))
    await waitFor(() => expect(lastUrl()).toContain(`actorId=${managerId}`))
    await user.click(screen.getByRole('button', { name: /Chỉ Lê Quản Lý/ }))
    await waitFor(() => expect(lastUrl()).not.toContain('actorId'))
  })

  it('gõ mã phiếu thì tìm đúng phiếu đó, gõ tên người thì để máy chủ tìm', async () => {
    const user = await open()
    const search = screen.getByRole('combobox', { name: 'Tìm trong nhật ký' })
    await user.type(search, 'nv-001')
    await waitFor(() => expect(lastUrl()).toContain(`ticketId=${ticketId}`))
    await user.clear(search)
    await user.type(search, 'Lê')
    await waitFor(() => expect(lastUrl()).toContain('search=Lê'))
    expect(lastUrl()).not.toContain('ticketId')
  })

  it('chuyển trang và cho biết đang ở đâu', async () => {
    total = 45
    const user = await open()
    expect(screen.getByText('1–2 trong 45 hoạt động')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Trang sau' }))
    await waitFor(() => expect(lastUrl()).toContain('page=1'))
    expect(await screen.findByText('Trang 2 / 3')).toBeTruthy()
  })

  it('máy chủ lỗi thì báo lỗi, không nói là chưa có hoạt động', async () => {
    server.mockResolvedValueOnce(new Response(null, { status: 500 }) as never)
    render(
      renderWorkspace(<ActivityLogPage />, {
        portal: 'staff',
        user: { roles: ['MANAGER'] },
        permissions: ['audit:read-operations'],
        mode: 'api',
      }),
    )
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText('Chưa có hoạt động nào')).toBeNull()
  })

  it('dòng cũ không lưu vai trò lúc thao tác thì nói rõ là vai trò hiện tại', async () => {
    items = [record({ actorRole: null, actorRoles: ['TECHNICIAN'] })]
    await open()
    expect(screen.getByText('Kỹ thuật viên bảo trì (vai trò hiện tại)')).toBeTruthy()
  })

  it('giờ có cả giây, ở danh sách lẫn phần chi tiết', async () => {
    items = [record({ occurredAt: new Date(2026, 11, 31, 9, 5, 7).toISOString() })]
    const user = await open()
    expect(screen.getByText('09:05:07')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /giao phiếu/ }))
    expect(screen.getByText(/09:05:07.*31\/12\/26/)).toBeTruthy()
  })

  it('bản demo không gọi máy chủ', async () => {
    await open('demo')
    expect(await screen.findByText('Chưa có hoạt động nào')).toBeTruthy()
    expect(server).not.toHaveBeenCalled()
  })

  it('menu mang tên mới và chỉ hiện với Manager', () => {
    const items = (role: 'MANAGER' | 'TECHNICIAN') =>
      flattenNavigation(navigationFor('staff', makeSession('staff', { user: { roles: [role] } })))
    expect(items('MANAGER').find((item) => item.to === '/staff/nhat-ky')?.label).toBe('Nhật ký hoạt động')
    expect(items('TECHNICIAN').some((item) => item.to === '/staff/nhat-ky')).toBe(false)
  })
})

describe('chữ trong nhật ký', () => {
  const names = namesFrom(data, undefined, [])
  const line = (patch: Partial<AuditRecord>) => {
    const { text, name } = sentence(record(patch), names)
    return `${text} ${name}`.trim()
  }

  it('đọc thành câu kể cả khi không biết tên', () => {
    expect(
      line({ entityType: 'FIELD', entityKey: fieldId, actionCode: 'DEACTIVATE_FIELD', before: null, after: null }),
    ).toBe('ngưng sử dụng cánh đồng Ruộng lúa A')
    const unknown = { entityKey: id('8'), before: null, after: null }
    expect(line({ ...unknown, entityType: 'FLIGHT_RECORD', actionCode: 'CANCEL' })).toBe(
      'hủy lượt bay của phiếu NV-001',
    )
    expect(line({ ...unknown, entityType: 'DRONE', ticketId: null, actionCode: 'MAINTENANCE_START' })).toBe(
      'bắt đầu bảo trì drone',
    )
    expect(line({ ...unknown, entityType: 'BATTERY_IMPORT', ticketId: null, actionCode: 'IMPORT_SOH' })).toBe(
      'nhập độ chai pin từ file',
    )
  })

  it('đối tượng đã đổi tên thì giữ tên lúc thao tác', () => {
    const before = { name: 'Ruộng cũ ven đường', status: 'ACTIVE' }
    expect(line({ entityType: 'FIELD', entityKey: fieldId, actionCode: 'DEACTIVATE_FIELD', before, after: null })).toBe(
      'ngưng sử dụng cánh đồng Ruộng cũ ven đường',
    )
  })

  it('người không còn trong danh sách thì nói không rõ tên, không hiện mã', () => {
    const [change] = changesOf(
      record({ before: { currentAssigneeId: id('7') }, after: { currentAssigneeId: expertId } }),
      names,
    )
    expect(change).toMatchObject({ label: 'Người đang xử lý', before: 'Không rõ tên', after: 'Phạm Chuyên Gia' })
  })

  it('gom theo ngày, gọi tên hôm nay và hôm qua', () => {
    const now = new Date(2027, 0, 1, 9)
    const at = (day: number, hour: number) => record({ occurredAt: new Date(2027, 0, day, hour).toISOString() })
    const groups = groupByDay([at(1, 8), at(1, 0), at(0, 23), at(-1, 10)], now)
    expect(groups.map((group) => group.records.length)).toEqual([2, 1, 1])
    expect(groups[0].label).toMatch(/^Hôm nay/)
    expect(groups[1].label).toMatch(/^Hôm qua.*31/)
    expect(groups[2].label).not.toMatch(/^Hôm/)
  })

  it('khoảng thời gian tính cả hôm nay; tự chọn ngày thì không nút nào sáng', () => {
    const now = new Date(2027, 0, 1, 9)
    expect(periodStart('week', now)).toBe('2026-12-26')
    expect(periodOf({ from: '2026-12-26', to: '' }, now)).toBe('week')
    expect(periodOf({ from: '2026-12-26', to: '2026-12-30' }, now)).toBeNull()
  })

  it('tên cánh đồng gõ đúng thì lọc theo cánh đồng đó', () => {
    const filter = { search: ' ruộng lúa a ', entityType: '', actionCode: '', from: '', to: '' }
    expect(resolveSearch(filter, names)).toMatchObject({ search: '', entityKey: fieldId })
  })
})
