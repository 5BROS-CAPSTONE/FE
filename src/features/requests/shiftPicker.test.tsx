import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import ProposeDialog from '@/features/manager/components/ProposeDialog'
import { customerRoute } from '@/portals/customer/routes'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { closedShifts, pastSlotProblem } from './dates'
import type { MissionTicket } from './types'

vi.mock('@/motion/PageTransition', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

const Router = () => useRoutes([customerRoute])
const customer = demoAccounts.find((account) => account.roles.includes('CUSTOMER'))!
const openCustomer = (route: string) =>
  render(renderWorkspace(<Router />, { portal: 'customer', route, user: customer }))
const clock = (time: string) => vi.setSystemTime(new Date(`2026-12-28T${time}:00+07:00`))
const shift = (name: RegExp) => screen.getByRole('radio', { name }) as HTMLInputElement
const pickDate = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  installMatchMedia(true)
  installLocalStorage()
  vi.useFakeTimers({ toFake: ['Date'] })
  clock('12:25')
})
afterEach(() => vi.useRealTimers())

describe('ca hôm nay đã quá giờ nhận đặt', () => {
  it('ca sáng khóa từ 07:30, ca chiều từ 14:00, chỉ với hôm nay', () => {
    const at = (time: string) => closedShifts('2026-12-28', new Date(`2026-12-28T${time}:00+07:00`))
    expect(at('07:29')).toEqual([])
    expect(at('07:30')).toEqual(['MORNING'])
    expect(at('13:59')).toEqual(['MORNING'])
    expect(at('14:00')).toEqual(['MORNING', 'AFTERNOON'])
    expect(closedShifts('2026-12-29')).toEqual([])
    expect(pastSlotProblem('2026-12-28', null, new Date('2026-12-28T14:00:00+07:00'))).toContain(
      'hết giờ nhận đặt cả hai ca',
    )
  })

  it('form đặt nhiệm vụ: khóa ca sáng, bỏ ca đang chọn; đổi ngày khác thì mở lại', () => {
    openCustomer('/customer/quan-ly-phieu/moi')
    fireEvent.click(shift(/Ca sáng/))
    expect(shift(/Ca sáng/).checked).toBe(true)
    pickDate(/Ngày mong muốn/, '2026-12-28')
    expect(shift(/Ca sáng/)).toMatchObject({ checked: false, disabled: true })
    expect(shift(/Ca chiều/).disabled).toBe(false)
    expect(screen.getByText('Ca sáng hôm nay chỉ nhận đặt trước 07:30.')).toBeTruthy()
    pickDate(/Ngày mong muốn/, '2026-12-29')
    expect(shift(/Ca sáng/).disabled).toBe(false)
    expect(screen.queryByText('Ca sáng hôm nay chỉ nhận đặt trước 07:30.')).toBeNull()
  })

  it('từ 14:00 khóa cả hai ca và nhắc chọn ngày khác', () => {
    clock('14:00')
    openCustomer('/customer/quan-ly-phieu/moi')
    pickDate(/Ngày mong muốn/, '2026-12-28')
    expect(shift(/Ca sáng/).disabled).toBe(true)
    expect(shift(/Ca chiều/).disabled).toBe(true)
    expect(screen.getByText('Hôm nay đã hết giờ nhận đặt cả hai ca. Hãy chọn ngày khác.')).toBeTruthy()
  })

  it('mở form trước 07:30 nhưng tới 07:30 mới gửi thì vẫn bị chặn', () => {
    clock('07:29')
    openCustomer('/customer/quan-ly-phieu/moi')
    pickDate(/Ngày mong muốn/, '2026-12-28')
    fireEvent.click(shift(/Ca sáng/))
    expect(shift(/Ca sáng/)).toMatchObject({ checked: true, disabled: false })
    clock('07:30')
    fireEvent.click(screen.getByRole('button', { name: /Rà soát và gửi/ }))
    expect(screen.getByText(/chỉ nhận đặt trước 07:30\. Hãy chọn/)).toBeTruthy()
  })

  it('khách yêu cầu chỉnh lại đề xuất', () => {
    openCustomer('/customer/quan-ly-phieu/S8-024/thay-doi')
    fireEvent.click(screen.getByRole('button', { name: /điều chỉnh|chỉnh lại/i }))
    fireEvent.click(shift(/Ca sáng/))
    pickDate(/Ngày mong muốn/, '2026-12-28')
    expect(shift(/Ca sáng/)).toMatchObject({ checked: false, disabled: true })
  })

  it('Manager đổi ngày hoặc khung giờ', () => {
    const ticket = { terms: { date: '2026-12-30', shift: 'MORNING', summary: '' } } as MissionTicket
    render(<ProposeDialog ticket={ticket} part="time" area={1} onConfirm={() => null} onClose={() => {}} />)
    expect(shift(/Ca sáng/)).toMatchObject({ checked: true, disabled: false })
    pickDate(/Ngày bay/, '2026-12-28')
    expect(shift(/Ca sáng/)).toMatchObject({ checked: false, disabled: true })
  })
})
