import { useEffect } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthStore } from '@/auth/authContext'
import type { AuthSession, Portal } from '@/auth/model'
import { demoPassword } from '@/auth/demoAccounts'
import { makeUser } from '@/test/dom'

function futureExpiry() {
  return new Date(Date.now() + 3600_000).toISOString()
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: status === 204 ? undefined : { 'Content-Type': 'application/json' },
  })
}

async function loadAuth(mode: 'api' | 'demo') {
  vi.resetModules()
  vi.stubEnv('VITE_AUTH_MODE', mode)
  const [{ AuthProvider }, { useAuth }] = await Promise.all([
    import('@/auth/AuthProvider'),
    import('@/auth/authContext'),
  ])
  return { AuthProvider, useAuth }
}

function mountAuth(
  AuthProvider: typeof import('@/auth/AuthProvider').AuthProvider,
  useAuth: typeof import('@/auth/authContext').useAuth,
  portal: Portal,
) {
  const ref: { current: AuthStore | null } = { current: null }

  function Probe() {
    const auth = useAuth()
    useEffect(() => {
      ref.current = auth
    }, [auth])
    return (
      <div>
        <output aria-label="Trạng thái tải">{String(auth.loading)}</output>
        <output aria-label="Danh sách quyền">{(auth.session?.permissions ?? []).join(',')}</output>
        <output aria-label="Quyền xem khu vực">{String(auth.can('area:read'))}</output>
        <output aria-label="Quyền tạo khu vực">{String(auth.can('area:create'))}</output>
        <output aria-label="Quyền xem drone">{String(auth.can('drone:read'))}</output>
        <output aria-label="Quyền sửa drone">{String(auth.can('drone:update'))}</output>
        <output aria-label="Quyền tạo tài khoản">{String(auth.can('user:create'))}</output>
      </div>
    )
  }

  const view = render(
    <AuthProvider portal={portal}>
      <Probe />
    </AuthProvider>,
  )
  return {
    ...view,
    getAuth: () => {
      if (!ref.current) throw new Error('AuthStore chưa sẵn sàng')
      return ref.current
    },
  }
}

describe('AuthProvider', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  afterEach(() => {
    sessionStorage.clear()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('đăng nhập chế độ api lưu đúng quyền từ /auth/me/permissions và bỏ chuỗi lạ', async () => {
    const manager = makeUser({ id: 'u-manager', email: 'manager@5bros.vn', roles: ['MANAGER'] })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/auth/login') && init?.method === 'POST') {
        return jsonResponse({
          accessToken: 'tok-manager',
          tokenType: 'Bearer',
          expiresIn: 3600,
          expiresAt: futureExpiry(),
          user: manager,
        })
      }
      if (url.endsWith('/auth/me/permissions')) {
        return jsonResponse({
          role: 'MANAGER',
          permissions: ['area:read', 'drone:read', 'unknown:permission'],
        })
      }
      if (url.endsWith('/auth/me')) {
        return jsonResponse(manager)
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    const { AuthProvider, useAuth } = await loadAuth('api')
    const { getAuth } = mountAuth(AuthProvider, useAuth, 'staff')

    let session!: AuthSession
    await act(async () => {
      session = await getAuth().login('manager@5bros.vn', 'Secret@123', 'staff')
    })

    expect(session.permissions).toEqual(['area:read', 'drone:read'])
    await waitFor(() => {
      expect(screen.getByLabelText('Danh sách quyền').textContent).toBe('area:read,drone:read')
    })
    expect(screen.getByLabelText('Quyền xem khu vực').textContent).toBe('true')
    expect(screen.getByLabelText('Quyền xem drone').textContent).toBe('true')
    // Không lấy theo bảng rolePermissions cũ (MANAGER demo có area:create nhưng BE không trả).
    expect(screen.getByLabelText('Quyền tạo khu vực').textContent).toBe('false')

    const stored = JSON.parse(sessionStorage.getItem('smartdronehub-auth-v2-staff') ?? 'null') as AuthSession
    expect(stored.permissions).toEqual(['area:read', 'drone:read'])
  })

  it('cập nhật can() ngay khi /auth/me/permissions trả quyền mới trong lúc verify', async () => {
    const technician = makeUser({ id: 'u-tech', email: 'tech@5bros.vn', roles: ['TECHNICIAN'] })
    const initialSession: AuthSession = {
      accessToken: 'tok-tech',
      expiresAt: futureExpiry(),
      user: technician,
      permissions: ['drone:read'],
      portal: 'staff',
      mode: 'api',
    }
    sessionStorage.setItem('smartdronehub-auth-v2-staff', JSON.stringify(initialSession))

    let serverPermissions = ['drone:read']
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/me')) return jsonResponse(technician)
      if (url.endsWith('/auth/me/permissions')) {
        return jsonResponse({ role: 'TECHNICIAN', permissions: serverPermissions })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    const { AuthProvider, useAuth } = await loadAuth('api')
    mountAuth(AuthProvider, useAuth, 'staff')

    await waitFor(() => {
      expect(screen.getByLabelText('Trạng thái tải').textContent).toBe('false')
    })
    expect(screen.getByLabelText('Quyền xem drone').textContent).toBe('true')
    expect(screen.getByLabelText('Quyền sửa drone').textContent).toBe('false')

    serverPermissions = ['drone:update', 'future:permission']
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
    })

    await waitFor(() => {
      expect(screen.getByLabelText('Quyền sửa drone').textContent).toBe('true')
    })
    expect(screen.getByLabelText('Quyền xem drone').textContent).toBe('false')
    expect(screen.getByLabelText('Danh sách quyền').textContent).toBe('drone:update')
  })

  it('đăng xuất phiên vừa tạo và báo lỗi nếu /auth/me/permissions thất bại khi đăng nhập', async () => {
    const manager = makeUser({ id: 'u-manager', email: 'manager@5bros.vn', roles: ['MANAGER'] })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/auth/login') && init?.method === 'POST') {
        return jsonResponse({
          accessToken: 'tok-broken',
          tokenType: 'Bearer',
          expiresIn: 3600,
          expiresAt: futureExpiry(),
          user: manager,
        })
      }
      if (url.endsWith('/auth/me/permissions')) {
        return jsonResponse({ detail: 'Không tải được danh sách quyền.' }, 500)
      }
      if (url.endsWith('/auth/logout') && init?.method === 'POST') {
        return jsonResponse(null, 204)
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    const { AuthProvider, useAuth } = await loadAuth('api')
    const { getAuth } = mountAuth(AuthProvider, useAuth, 'staff')

    await expect(
      act(async () => {
        await getAuth().login('manager@5bros.vn', 'Secret@123', 'staff')
      }),
    ).rejects.toThrow('Không tải được danh sách quyền.')

    expect(getAuth().session).toBeNull()
    expect(sessionStorage.getItem('smartdronehub-auth-v2-staff')).toBeNull()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/logout$/),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer tok-broken' }),
      }),
    )
  })

  it('bỏ phiên cũ trong sessionStorage khi thiếu mảng permissions', async () => {
    const legacySession = {
      accessToken: 'demo-legacy',
      expiresAt: futureExpiry(),
      user: makeUser({ roles: ['MANAGER'] }),
      portal: 'staff',
      mode: 'demo',
    }
    sessionStorage.setItem('smartdronehub-auth-v2-staff', JSON.stringify(legacySession))

    const { AuthProvider, useAuth } = await loadAuth('demo')
    const { getAuth } = mountAuth(AuthProvider, useAuth, 'staff')

    expect(getAuth().session).toBeNull()
    expect(screen.getByLabelText('Quyền xem khu vực').textContent).toBe('false')
  })

  it('khách hàng đăng nhập được cổng khách hàng ở chế độ api', async () => {
    const customer = makeUser({ id: 'u-customer', email: 'khach@example.vn', roles: ['CUSTOMER'] })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/auth/login'))
          return jsonResponse({ accessToken: 'tok-customer', expiresAt: futureExpiry(), user: customer })
        if (url.endsWith('/auth/me/permissions')) return jsonResponse({ role: 'CUSTOMER', permissions: [] })
        if (url.endsWith('/auth/me')) return jsonResponse(customer)
        return jsonResponse({}, 404)
      }),
    )
    const { AuthProvider, useAuth } = await loadAuth('api')
    const { getAuth } = mountAuth(AuthProvider, useAuth, 'customer')

    await act(async () => {
      await getAuth().login('khach@example.vn', 'Secret@123', 'customer')
    })

    expect(getAuth().session?.user.id).toBe('u-customer')
    expect(getAuth().session?.portal).toBe('customer')
  })

  describe('gia hạn phiên', () => {
    const manager = makeUser({ id: 'u-manager', email: 'manager@5bros.vn', roles: ['MANAGER'] })
    const later = (ms: number) => new Date(Date.now() + ms).toISOString()

    /** BE giả: chỉ nhận access token đang hiệu lực, mỗi refresh token dùng một lần. */
    function fakeServer({ refreshWorks = true } = {}) {
      let access = 'tok-2'
      let refresh = 'ref-1'
      const calls: string[] = []
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          const path = String(input).replace(/^.*\/api\/v1/, '')
          calls.push(path)
          if (path === '/auth/refresh') {
            const sent = (JSON.parse(String(init?.body)) as { refreshToken: string }).refreshToken
            if (!refreshWorks || sent !== refresh) return jsonResponse({ code: 'REFRESH_TOKEN_INVALID' }, 401)
            refresh = 'ref-2'
            access = 'tok-2'
            return jsonResponse({
              accessToken: access,
              expiresAt: later(1800_000),
              refreshToken: refresh,
              refreshExpiresAt: later(10 * 3600_000),
              user: manager,
            })
          }
          const authorization = (init?.headers as Record<string, string> | undefined)?.Authorization
          if (authorization !== `Bearer ${access}`) return jsonResponse({ code: 'UNAUTHENTICATED' }, 401)
          if (path === '/auth/me/permissions') return jsonResponse({ role: 'MANAGER', permissions: ['area:read'] })
          return jsonResponse(manager)
        }),
      )
      return calls
    }

    const saveSession = (patch: Partial<AuthSession>) =>
      sessionStorage.setItem(
        'smartdronehub-auth-v2-staff',
        JSON.stringify({
          accessToken: 'tok-1',
          expiresAt: later(-1000),
          refreshToken: 'ref-1',
          refreshExpiresAt: later(10 * 3600_000),
          user: manager,
          permissions: [],
          portal: 'staff',
          mode: 'api',
          ...patch,
        }),
      )

    it('mở lại trang khi access token đã hết hạn thì tự gia hạn, và nhiều lời gọi chỉ gia hạn một lần', async () => {
      saveSession({})
      const calls = fakeServer()
      const { AuthProvider, useAuth } = await loadAuth('api')
      const { getAuth } = mountAuth(AuthProvider, useAuth, 'staff')

      await waitFor(() => expect(getAuth().can('area:read')).toBe(true))
      expect(getAuth().loading).toBe(false)
      expect(getAuth().session).toMatchObject({ accessToken: 'tok-2', refreshToken: 'ref-2' })
      expect(calls.filter((path) => path === '/auth/refresh')).toHaveLength(1)
    })

    it('đưa về đăng nhập khi máy chủ không cho gia hạn nữa', async () => {
      saveSession({})
      fakeServer({ refreshWorks: false })
      const { AuthProvider, useAuth } = await loadAuth('api')
      const { getAuth } = mountAuth(AuthProvider, useAuth, 'staff')

      await waitFor(() => expect(getAuth().session).toBeNull())
      expect(getAuth().notice).toContain('hết hạn')
    })

    it('không khôi phục phiên đã qua mốc tối đa', async () => {
      saveSession({ refreshExpiresAt: later(-500) })
      const calls = fakeServer()
      const { AuthProvider, useAuth } = await loadAuth('api')
      const { getAuth } = mountAuth(AuthProvider, useAuth, 'staff')

      expect(getAuth().session).toBeNull()
      expect(calls).toHaveLength(0)
    })

    it('gia hạn trước khi access token hết hạn dù không có lời gọi nào', async () => {
      saveSession({ expiresAt: later(1500) })
      const calls = fakeServer()
      const { AuthProvider, useAuth } = await loadAuth('api')
      // tok-1 còn hạn phía FE; để BE nhận nó, chỉ xét lời gọi gia hạn do hẹn giờ.
      const { getAuth } = mountAuth(AuthProvider, useAuth, 'staff')

      await waitFor(() => expect(getAuth().session?.accessToken).toBe('tok-2'), { timeout: 3000 })
      expect(calls.filter((path) => path === '/auth/refresh')).toHaveLength(1)
    })
  })

  it('chế độ demo cấp đúng quyền theo bảng mocks/rolePermissions', async () => {
    const { AuthProvider, useAuth } = await loadAuth('demo')

    const staffView = mountAuth(AuthProvider, useAuth, 'staff')
    await act(async () => {
      await staffView.getAuth().login('manager@5bros.demo', demoPassword, 'staff')
    })
    expect(screen.getByLabelText('Quyền xem khu vực').textContent).toBe('true')
    expect(screen.getByLabelText('Quyền tạo khu vực').textContent).toBe('true')
    expect(screen.getByLabelText('Quyền xem drone').textContent).toBe('true')
    expect(screen.getByLabelText('Quyền sửa drone').textContent).toBe('false')
    expect(screen.getByLabelText('Quyền tạo tài khoản').textContent).toBe('false')
    staffView.unmount()

    const adminView = mountAuth(AuthProvider, useAuth, 'admin')
    await act(async () => {
      await adminView.getAuth().login('admin@5bros.demo', demoPassword, 'admin')
    })
    expect(screen.getByLabelText('Quyền tạo tài khoản').textContent).toBe('true')
    expect(screen.getByLabelText('Quyền xem drone').textContent).toBe('true')
    expect(screen.getByLabelText('Quyền sửa drone').textContent).toBe('false')
    adminView.unmount()

    const customerView = mountAuth(AuthProvider, useAuth, 'customer')
    await act(async () => {
      await customerView.getAuth().login('customer@5bros.demo', demoPassword, 'customer')
    })
    expect(screen.getByLabelText('Danh sách quyền').textContent).toBe('')
    expect(screen.getByLabelText('Quyền xem khu vực').textContent).toBe('false')
  })
})
