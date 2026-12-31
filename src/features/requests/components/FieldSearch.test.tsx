import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import FieldSearch from './FieldSearch'

afterEach(() => vi.unstubAllGlobals())

it('dán vĩ độ, kinh độ từ Google Maps, không gửi form hoặc gọi dịch vụ tìm địa chỉ', () => {
  const submit = vi.fn()
  const choose = vi.fn()
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  render(
    <form onSubmit={submit}>
      <FieldSearch onChoose={choose} />
    </form>,
  )
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: '10.79, 106.95' } })
  expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false)
  return vi.waitFor(() => {
    expect(choose).toHaveBeenCalledWith([106.95, 10.79])
    expect(submit).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

it('chọn địa danh trùng tên trước đường cùng tên và xóa điểm tìm kiếm', async () => {
  const choose = vi.fn()
  const reply = (name: string) =>
    Response.json({
      features: [{ properties: { name, state: 'Đồng Nai' }, geometry: { coordinates: [106.95, 10.79] } }],
    })
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(reply('Cao tốc Long Thành'))
    .mockResolvedValueOnce(reply('Long Thành'))
  vi.stubGlobal('fetch', fetchMock)
  render(<FieldSearch onChoose={choose} />)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Long Thành, Đồng Nai' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tìm' }))
  const options = await screen.findAllByRole('button', { name: /Đồng Nai/ })
  expect(options[0].textContent).toContain('Long Thành, Đồng Nai')
  fireEvent.click(options[0])
  expect(choose).toHaveBeenCalledWith([106.95, 10.79])
  fireEvent.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }))
  expect(choose).toHaveBeenLastCalledWith(null)
})
