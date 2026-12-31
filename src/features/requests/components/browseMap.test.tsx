import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { Point } from '@/features/operations/geometry'
import { fieldPhoto } from '../mapTiles'
import FieldMap from './FieldMap'

const square = (lon: number, lat: number): Point[] => [
  [lon, lat],
  [lon + 0.001, lat],
  [lon + 0.001, lat + 0.001],
]
const near = [
  { id: 'a', label: 'Ruộng A', polygon: square(106.95, 10.79) },
  { id: 'b', label: 'Ruộng B', polygon: square(106.96, 10.79) },
]

it('bản đồ xem cánh đồng mở vệ tinh, không có ô tìm địa chỉ, hiện tên mọi ruộng và bấm chọn được', async () => {
  const select = vi.fn()
  render(<FieldMap browse title="Bản đồ thử" shapes={near} selectedId="b" onSelect={select} />)
  const map = await screen.findByRole('region', { name: 'Bản đồ thử' })
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Vệ tinh' }).checked).toBe(true)
  expect(screen.queryByPlaceholderText(/Tìm địa chỉ/)).toBeNull()
  expect(map.textContent).toContain('Ruộng A')
  expect(map.textContent).toContain('Ruộng B')
  fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả' }))
  fireEvent.click(map.querySelector('path.leaflet-interactive')!)
  expect(select).toHaveBeenCalled()
})

it('ảnh trên thẻ ôm vừa ranh giới và phủ kín khung bằng các mảnh ảnh', () => {
  for (const points of [square(106.95, 10.79), [[106.95, 10.79] as Point], [...square(106, 10), [107, 11] as Point]]) {
    const { width, height, tiles, outline } = fieldPhoto(points)
    for (const [x, y] of outline) {
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(width)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(height)
    }
    expect(Math.min(...tiles.map((tile) => tile.x))).toBeLessThanOrEqual(0)
    expect(Math.max(...tiles.map((tile) => tile.x + 256))).toBeGreaterThanOrEqual(width)
    expect(Math.max(...tiles.map((tile) => tile.y + 256))).toBeGreaterThanOrEqual(height)
    expect(tiles.length).toBeLessThanOrEqual(20)
  }
})
