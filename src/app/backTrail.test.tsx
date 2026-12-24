import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import BackTrailProvider from '@/app/BackTrailProvider'
import { stepsBack } from '@/app/backTrail'
import BackButton from '@/components/ui/BackButton'

const trail = (...paths: string[]) => paths.map((pathname, index) => ({ key: `k${index}`, pathname }))
const last = (...paths: string[]) => stepsBack(trail(...paths), `k${paths.length - 1}`)

describe('stepsBack', () => {
  it('lùi về trang vừa xem, dù đó không phải trang cha', () => {
    expect(last('/staff', '/staff/drones/d1')).toBe(-1)
  })
  it('bỏ qua form đã lưu và chính trang đang xem', () => {
    expect(last('/staff/drones', '/staff/drones/new', '/staff/drones/d1')).toBe(-2)
    expect(last('/staff/drones', '/staff/drones/d1', '/staff/drones/d1/edit', '/staff/drones/d1')).toBe(-3)
  })
  it('không lùi qua trang đăng nhập hay sang cổng khác', () => {
    expect(last('/staff/pin', '/staff/dang-nhap', '/staff/drones/d1')).toBe(0)
    expect(last('/customer', '/staff/drones/d1')).toBe(0)
    expect(last('/staff/drones/d1')).toBe(0)
  })
})

function setup(initial: string) {
  const page = <BackButton to="/staff/drones" />
  const router = createMemoryRouter(
    [
      {
        element: (
          <BackTrailProvider>
            <Outlet />
          </BackTrailProvider>
        ),
        children: [{ path: '*', element: page }],
      },
    ],
    { initialEntries: [initial] },
  )
  render(<RouterProvider router={router} />)
  const back = () => userEvent.click(screen.getByRole('button', { name: 'Quay lại trang trước' }))
  return { router, back, path: () => router.state.location.pathname + router.state.location.search }
}

describe('nút Quay lại', () => {
  it('giữ bộ lọc của danh sách và không quay vòng', async () => {
    const { router, back, path } = setup('/staff')
    await act(() => router.navigate('/staff/drones'))
    await act(() => router.navigate('/staff/drones?q=T25', { replace: true }))
    await act(() => router.navigate('/staff/drones/d1'))
    await back()
    expect(path()).toBe('/staff/drones?q=T25')
    await back()
    expect(path()).toBe('/staff')
  })
  it('mở thẳng bằng đường dẫn thì về trang cha', async () => {
    const { back, path } = setup('/staff/drones/d1')
    await back()
    expect(path()).toBe('/staff/drones')
  })
})
