import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { pageIndex, useUrlChoice, useUrlFilter } from './useUrlFilter'

function Probe() {
  const [filter, patch] = useUrlFilter({ tim: '', tu: '2027-01-01' })
  const [tab, setTab] = useUrlChoice('phan', ['info', 'logs'], 'info')
  return (
    <>
      <p>{JSON.stringify({ ...filter, tab })}</p>
      <output>{useLocation().search}</output>
      <button onClick={() => patch({ tim: 'an', tu: '' })}>lọc</button>
      <button onClick={() => patch({ tim: '', tu: '2027-01-01' })}>xoá</button>
      <button onClick={() => setTab('logs')}>log</button>
    </>
  )
}
const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Probe />
    </MemoryRouter>,
  )
const shown = () => JSON.parse(screen.getByText(/\{/).textContent ?? '')

describe('bộ lọc trên địa chỉ', () => {
  it('ghi đúng phần khác mặc định, giữ tham số của phần khác', async () => {
    const user = userEvent.setup()
    open('/?pin=P1')
    expect(shown()).toEqual({ tim: '', tu: '2027-01-01', tab: 'info' })
    await user.click(screen.getByText('lọc'))
    // Bỏ trống một ô có mặc định khác rỗng thì phải nhớ là đã bỏ trống.
    expect(shown()).toEqual({ tim: 'an', tu: '', tab: 'info' })
    await user.click(screen.getByText('log'))
    expect(shown().tab).toBe('logs')
    await user.click(screen.getByText('xoá'))
    expect(screen.getByRole('status').textContent).toBe('?pin=P1&phan=logs')
  })

  it('giá trị lạ trên địa chỉ thì về mặc định', () => {
    open('/?phan=la')
    expect(shown().tab).toBe('info')
    expect([pageIndex('3'), pageIndex('abc'), pageIndex('-5')]).toEqual([2, 0, 0])
  })
})
