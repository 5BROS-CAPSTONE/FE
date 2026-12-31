import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Route, Routes, useLocation } from 'react-router-dom'
import { installMatchMedia, renderWorkspace } from '@/test/dom'
import AuthScreen from './AuthScreen'
import { landingAfterLogin } from './model'
import { RequirePortal } from './RouteGuards'

// gsap đọc bố cục thật, jsdom không có.
vi.mock('@/motion/gsap', () => ({ gsap: {}, useGSAP: () => undefined }))

const Here = () => <p>Đang ở {useLocation().pathname}</p>

beforeEach(() => installMatchMedia(true))
afterEach(cleanup)

it('khách luôn vào Tổng quan; nhân viên và quản trị trở lại trang đang mở dở', () => {
  expect(landingAfterLogin('/customer/thoi-tiet', 'customer')).toBe('/customer')
  expect(landingAfterLogin(undefined, 'customer')).toBe('/customer')
  expect(landingAfterLogin('/staff/drones', 'staff')).toBe('/staff/drones')
  expect(landingAfterLogin('/admin/vai-tro', 'admin')).toBe('/admin/vai-tro')
})

it('đăng xuất khi đang ở Thời tiết rồi đăng nhập lại thì vào Tổng quan', () => {
  const app = (
    <Routes>
      <Route path="/dang-nhap" element={<AuthScreen portal="customer" />} />
      <Route element={<RequirePortal portal="customer" />}>
        <Route path="/customer/*" element={<Here />} />
      </Route>
    </Routes>
  )
  const options = { portal: 'customer' as const, route: '/customer/thoi-tiet' }
  const view = render(renderWorkspace(app, { ...options, session: null }))
  expect(screen.getByRole('button', { name: /Đăng nhập/ })).toBeTruthy()
  view.rerender(renderWorkspace(app, { ...options, user: { roles: ['CUSTOMER'] } }))
  expect(screen.getByText('Đang ở /customer')).toBeTruthy()
})
