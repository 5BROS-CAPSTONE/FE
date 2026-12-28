import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoAccounts } from '@/auth/demoAccounts'
import ProposeDialog from '@/features/manager/components/ProposeDialog'
import { customerRoute } from '@/portals/customer/routes'
import { installLocalStorage, installMatchMedia, renderWorkspace } from '@/test/dom'
import { endedShifts, pastSlotProblem } from './dates'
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

describe('ca đã qua của hôm nay', () => {
  it('tính theo giờ kết thúc ca, chỉ với hôm nay', () => {
    const at = (time: string) => endedShifts('2026-12-28', new Date(`2026-12-28T${time}:00+07:00`))
    expect(at('10:59')).toEqual([])
    expect(at('11:00')).toEqual(['MORNING'])
    expect(at('18:00')).toEqual(['MORNING', 'AFTERNOON'])
    expect(endedShifts('2026-12-29')).toEqual([])
    expect(pastSlotProblem('2026-12-28', null, new Date('2026-12-28T18:00:00+07:00'))).toContain('hết cả hai ca')
  })

  it('form đặt nhiệm vụ: khóa ca sáng, bỏ ca đang chọn; đổi ngày khác thì mở lại', () => {
    openCustomer('/customer/quan-ly-phieu/moi')
    fireEvent.click(shift(/Ca sáng/))
    expect(shift(/Ca sáng/).checked).toBe(true)
    pickDate(/Ngày mong muốn/, '2026-12-28')
    expect(shift(/Ca sáng/)).toMatchObject({ checked: false, disabled: true })
    expect(shift(/Ca chiều/).disabled).toBe(false)
    expect(screen.getByText('Ca sáng hôm nay đã qua.')).toBeTruthy()
    pickDate(/Ngày mong muốn/, '2026-12-29')
    expect(shift(/Ca sáng/).disabled).toBe(false)
    expect(screen.queryByText('Ca sáng hôm nay đã qua.')).toBeNull()
  })

  it('sau 18:00 khóa cả hai ca và nhắc chọn ngày khác', () => {
    clock('18:00')
    openCustomer('/customer/quan-ly-phieu/moi')
    pickDate(/Ngày mong muốn/, '2026-12-28')
    expect(shift(/Ca sáng/).disabled).toBe(true)
    expect(shift(/Ca chiều/).disabled).toBe(true)
    expect(screen.getByText('Hôm nay đã hết cả hai ca. Hãy chọn ngày khác.')).toBeTruthy()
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
