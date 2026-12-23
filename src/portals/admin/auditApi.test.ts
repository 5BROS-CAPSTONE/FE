import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMissionType, resetPreviewStore } from './adminPreview'
import {
  actorLabel,
  dayBoundary,
  emptyAuditFilter,
  listAuditRecords,
  reasonLabel,
  recordChanges,
  type AuditRecord,
} from './auditApi'

const record = (patch: Partial<AuditRecord> = {}): AuditRecord => ({
  id: 'e1',
  actorId: 'u1',
  actorEmail: 'admin@5bros.local',
  actorName: 'Quản trị',
  actorRoles: ['ADMIN'],
  entityType: 'USER_ACCOUNT',
  entityKey: 'u2',
  actionCode: 'LOCK',
  before: { status: 'ACTIVE', email: 'a@b.c' },
  after: { status: 'DISABLED', email: 'a@b.c' },
  reason: null,
  occurredAt: '2026-12-12T03:00:00Z',
  ...patch,
})

describe('listAuditRecords ở chế độ API', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ items: [record()], totalElements: 1, totalPages: 1 }), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    fetchMock.mockReset()
  })

  it('gửi đủ bộ lọc, đổi ngày thành mốc đầu và cuối ngày theo giờ máy', async () => {
    const page = await listAuditRecords(
      'api',
      'token-1',
      {
        search: ' khoa ',
        entityType: 'USER_ACCOUNT',
        actionCode: 'LOCK',
        from: '2026-12-01',
        to: '2026-12-12',
        involving: 'u2',
      },
      2,
      20,
    )
    expect(page.items[0].actionCode).toBe('LOCK')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const params = new URL(url).searchParams
    expect(new URL(url).pathname).toMatch(/\/audit-events$/)
    expect(params.get('search')).toBe('khoa')
    expect(params.get('entityType')).toBe('USER_ACCOUNT')
    expect(params.get('actionCode')).toBe('LOCK')
    expect(params.get('involving')).toBe('u2')
    expect(params.get('page')).toBe('2')
    expect(params.get('from')).toBe(dayBoundary('2026-12-01', 'start'))
    expect(params.get('to')).toBe(dayBoundary('2026-12-12', 'end'))
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token-1')
  })

  it('không gửi tham số rỗng', async () => {
    await listAuditRecords('api', 'token-1', emptyAuditFilter, 0, 20)
    const params = new URL(fetchMock.mock.calls[0][0] as string).searchParams
    expect([...params.keys()].sort()).toEqual(['page', 'search', 'size'])
  })
})

describe('listAuditRecords ở chế độ demo', () => {
  beforeEach(() => resetPreviewStore())

  it('lấy thao tác cấu hình trong phiên và phân trang tại chỗ', async () => {
    for (const code of ['KHAO_SAT', 'PHUN_THUOC', 'BON_PHAN'])
      await createMissionType('Quản trị 5BROS', {
        code,
        name: code,
        description: '',
        requiredFields: ['cropType'],
        departureModes: ['ON_SITE'],
        defaultDepartureMode: 'ON_SITE',
        operatingParameters: [],
      })
    const first = await listAuditRecords('demo', undefined, emptyAuditFilter, 0, 2)
    expect(first.totalElements).toBe(3)
    expect(first.totalPages).toBe(2)
    expect(first.items).toHaveLength(2)
    expect(first.items[0].actorName).toBe('Quản trị 5BROS')
    const mine = await listAuditRecords('demo', undefined, { ...emptyAuditFilter, involving: 'x' }, 0, 2)
    expect(mine.items).toEqual([])
  })
})

describe('hiển thị nhật ký', () => {
  it('chỉ liệt kê trường thật sự đổi', () => {
    expect(recordChanges(record())).toEqual([{ key: 'status', before: 'ACTIVE', after: 'DISABLED' }])
    expect(recordChanges(record({ before: null, after: { name: 'A' } }))).toEqual([
      { key: 'name', before: undefined, after: 'A' },
    ])
  })

  it('người thực hiện: tên, rồi email, rồi lý do không có', () => {
    expect(actorLabel(record())).toBe('Quản trị')
    expect(actorLabel(record({ actorName: null }))).toBe('admin@5bros.local')
    expect(actorLabel(record({ actorName: null, actorEmail: null, actionCode: 'LOGIN_FAILED' }))).toBe('Chưa đăng nhập')
    expect(actorLabel(record({ actorName: null, actorEmail: null }))).toBe('Hệ thống')
  })

  it('dịch lý do đăng nhập bị từ chối, giữ nguyên lý do người dùng tự nhập', () => {
    expect(reasonLabel('BAD_CREDENTIALS')).toBe('Sai email hoặc mật khẩu')
    expect(reasonLabel('Tạm dừng mùa mưa')).toBe('Tạm dừng mùa mưa')
    expect(reasonLabel(null)).toBeNull()
  })
})
