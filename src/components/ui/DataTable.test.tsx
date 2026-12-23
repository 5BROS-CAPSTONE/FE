import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import DataTable from './DataTable'

const rows = Array.from({ length: 23 }, (_, index) => `Dòng ${index + 1}`)
const table = (resetKey: string, items = rows) => (
  <DataTable
    label="Thử"
    unit="mục"
    resetKey={resetKey}
    rows={items}
    keyOf={(row) => row}
    columns={[{ label: 'Tên', cell: (row) => row }]}
  />
)
const text = () => document.body.textContent

it('chia trang, đổi số mục và về trang đầu khi đổi bộ lọc', async () => {
  const user = userEvent.setup()
  const { rerender } = render(table('a'))
  expect(text()).toContain('Hiển thị 1 - 10 trong tổng số 23 mục')
  await user.click(screen.getByRole('button', { name: 'Trang sau' }))
  await user.click(screen.getByRole('button', { name: 'Trang sau' }))
  expect(text()).toContain('Hiển thị 21 - 23')
  expect((screen.getByRole('button', { name: 'Trang sau' }) as HTMLButtonElement).disabled).toBe(true)
  // Bớt dòng thì không kẹt ở trang trống.
  rerender(table('a', rows.slice(0, 12)))
  expect(text()).toContain('Hiển thị 11 - 12')
  rerender(table('b'))
  expect(text()).toContain('Hiển thị 1 - 10')
  await user.selectOptions(screen.getByLabelText('Số mục'), '50')
  expect(text()).toContain('Hiển thị 1 - 23')
})
