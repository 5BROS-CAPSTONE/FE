import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProfilePage from '@/auth/ProfilePage'
import { renderWorkspace } from '@/test/dom'

describe('Tự sửa hồ sơ', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('nhân viên chỉ gửi họ tên', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'u', fullName: 'Tên Mới' })))
    vi.stubGlobal('fetch', fetchMock)
    render(renderWorkspace(<ProfilePage />, { portal: 'staff', user: { roles: ['OPERATOR'] }, mode: 'api' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sửa hồ sơ' }))
    expect(screen.queryByLabelText('Số điện thoại')).toBeNull()
    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: ' Tên Mới ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
    expect(await screen.findByText('Đã lưu hồ sơ.')).toBeTruthy()
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/auth\/me$/)
    expect(init.method).toBe('PUT')
    expect(JSON.parse(String(init.body))).toEqual({ fullName: 'Tên Mới' })
  })

  it('khách hàng sửa được số điện thoại, số sai thì không gửi', async () => {
    const fetchMock = vi.fn(async () => new Response('{}'))
    vi.stubGlobal('fetch', fetchMock)
    render(
      renderWorkspace(<ProfilePage />, {
        portal: 'customer',
        user: { roles: ['CUSTOMER'], fullName: 'Khách', customerProfile: { displayName: 'HTX', phone: null } },
        mode: 'api',
      }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Sửa hồ sơ' }))
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: 'abc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Số điện thoại')
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0901234567' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý và lưu' }))
    // Lần gọi đầu là ghi nhật ký đồng ý, lần sau mới lưu hồ sơ.
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const [, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    expect(JSON.parse(String(init.body)).customerProfile).toEqual({ displayName: 'HTX', phone: '0901234567' })
  })
})
