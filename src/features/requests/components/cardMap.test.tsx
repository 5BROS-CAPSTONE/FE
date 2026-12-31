import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { Point } from '@/features/operations/geometry'
import LiveFieldMap from './LiveFieldMap'

it('bản đồ trên thẻ không giành cuộn trang cho tới khi bấm vào, và có nút về lại cánh đồng', async () => {
  const polygon: Point[] = [
    [106.95, 10.79],
    [106.951, 10.79],
    [106.951, 10.791],
  ]
  render(
    <LiveFieldMap
      card
      title="Bản đồ Ruộng A"
      center={polygon[0]}
      layer="satellite"
      shapes={[{ id: 'a', label: 'Ruộng A', polygon }]}
      selectedId="a"
    />,
  )
  const map = screen.getByRole('region', { name: 'Bản đồ Ruộng A' })
  const wheel = () => fireEvent.wheel(map, { deltaY: 100, cancelable: true, bubbles: true, clientX: 0, clientY: 0 })
  expect(screen.queryByRole('button', { name: 'Về cánh đồng' })).toBeNull()
  expect(wheel()).toBe(true)
  fireEvent.click(map, { clientX: 1, clientY: 1 })
  expect(wheel()).toBe(false)
  // Leaflet gom các lần lăn chuột rồi mới phóng, chờ xong để không chạy sau khi test đã đóng bản đồ.
  await new Promise((resolve) => setTimeout(resolve, 80))
  fireEvent.mouseOut(map)
  expect(wheel()).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
  fireEvent.click(screen.getByRole('button', { name: 'Về cánh đồng' }))
  expect(screen.queryByRole('button', { name: 'Về cánh đồng' })).toBeNull()
})
