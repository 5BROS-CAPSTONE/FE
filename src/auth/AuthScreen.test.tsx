import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '@/app/routes'
import { demoAccounts, demoPassword } from '@/auth/demoAccounts'
import { installMatchMedia } from '@/test/dom'

// GSAP cần layout thật; jsdom không có, nên bỏ phần hiệu ứng của khung đăng nhập và chuyển trang.
vi.mock('@/motion/gsap', () => ({
  gsap: { matchMedia: () => ({ add: () => {}, revert: () => {} }), to: () => {} },
  useGSAP: () => {},
}))

const adminAccount = demoAccounts.find((account) => account.roles.includes('ADMIN'))!
const managerAccount = demoAccounts.find((account) => account.roles.includes('MANAGER'))!

function memoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => void store.delete(key),
    setItem: (key: string, value: string) => void store.set(key, value),
  }
}

describe('Chuyển hướng sau đăng nhập theo state.from', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.stubGlobal('localStorage', memoryStorage())
    installMatchMedia(false)
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  afterEach(() => {
    sessionStorage.clear()
    vi.unstubAllGlobals()
  })

  it('quay lại /admin/vai-tro khi chưa đăng nhập mà vào thẳng đường dẫn này', async () => {
    const user = userEvent.setup()
    const router = createMemoryRouter(routes, { initialEntries: ['/admin/vai-tro'] })
    const visited: string[] = []
    const unsubscribe = router.subscribe((state) => visited.push(state.location.pathname))
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { name: 'Chào quản trị viên.' })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/admin/dang-nhap')

    await user.type(screen.getByLabelText('Địa chỉ email'), adminAccount.email)
    await user.type(screen.getByLabelText('Mật khẩu'), demoPassword)
    await user.click(screen.getByRole('button', { name: /Đăng nhập/i }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Vai trò và quyền' })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/admin/vai-tro')
    expect(visited).not.toContain('/admin')
    unsubscribe()
  })

  it('về trang chủ /admin khi đăng nhập thẳng từ /admin/dang-nhap', async () => {
    const user = userEvent.setup()
    const router = createMemoryRouter(routes, { initialEntries: ['/admin/dang-nhap'] })
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { name: 'Chào quản trị viên.' })).toBeTruthy()

    await user.type(screen.getByLabelText('Địa chỉ email'), adminAccount.email)
    await user.type(screen.getByLabelText('Mật khẩu'), demoPassword)
    await user.click(screen.getByRole('button', { name: /Đăng nhập/i }))

    expect(await screen.findByRole('heading', { name: 'Không gian quản trị' })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/admin')
  })

  it('quay lại /staff/drones khi chưa đăng nhập mà vào thẳng route staff này', async () => {
    const user = userEvent.setup()
    const router = createMemoryRouter(routes, { initialEntries: ['/staff/drones'] })
    const visited: string[] = []
    const unsubscribe = router.subscribe((state) => visited.push(state.location.pathname))
    render(<RouterProvider router={router} />)

    expect(await screen.findByRole('heading', { name: 'Bắt đầu ca làm việc.' })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/staff/dang-nhap')

    await user.type(screen.getByLabelText('Địa chỉ email'), managerAccount.email)
    await user.type(screen.getByLabelText('Mật khẩu'), demoPassword)
    await user.click(screen.getByRole('button', { name: /Đăng nhập/i }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Danh sách drone' })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/staff/drones')
    expect(visited).not.toContain('/staff')
    unsubscribe()
  })
})
