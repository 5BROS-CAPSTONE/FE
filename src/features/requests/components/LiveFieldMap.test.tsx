import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import FieldMap from './FieldMap'
import LiveFieldMap from './LiveFieldMap'
import type { Point } from '@/features/operations/geometry'

it('giữ tọa độ khi đổi nền, chọn cánh đồng và khép vùng bằng đỉnh đầu', () => {
  const polygon: Point[] = [
    [106.95, 10.79],
    [106.951, 10.79],
    [106.951, 10.791],
  ]
  const props = { title: 'Bản đồ thử', center: polygon[0], shapes: [{ id: 'field', label: 'Ruộng', polygon }] }
  const select = vi.fn()
  const add = vi.fn()
  const close = vi.fn()
  const view = render(<LiveFieldMap {...props} layer="satellite" onSelect={select} />)
  const map = screen.getByRole('region', { name: props.title })
  fireEvent.click(map.querySelector('path.leaflet-interactive')!)
  expect(select).toHaveBeenCalledWith('field')
  view.rerender(<LiveFieldMap {...props} layer="street" onAddPoint={add} />)
  expect(screen.getByText('OpenStreetMap')).toBeTruthy()
  fireEvent.click(map, { clientX: 0, clientY: 0 })
  expect(add.mock.calls[0][0][0]).toBeCloseTo(106.95, 2)
  expect(add.mock.calls[0][0][1]).toBeCloseTo(10.79, 2)
  view.rerender(<LiveFieldMap {...props} layer="street" draft={polygon} onAddPoint={add} onCloseBoundary={close} />)
  fireEvent.click(map.querySelector('path.leaflet-interactive')!)
  expect(close).toHaveBeenCalledOnce()
  expect(add).toHaveBeenCalledOnce()
  view.rerender(<LiveFieldMap {...props} layer="street" draft={polygon} />)
  expect(map.classList.contains('leaflet-container')).toBe(true)
  expect(map.querySelector('img.leaflet-tile')).toBeTruthy()
})

it('chỉ thu phóng bản đồ dưới con trỏ khi chụm hai ngón trên nền vệ tinh hoặc đường đi', () => {
  const props = { title: 'Bản đồ thử', center: [106.95, 10.79] as Point, shapes: [] }
  const view = render(<LiveFieldMap {...props} layer="satellite" />)
  const map = screen.getByRole('region', { name: props.title })
  const pinch = (target: Element, deltaY: number) =>
    fireEvent.wheel(target, { ctrlKey: true, deltaY, cancelable: true, bubbles: true, clientX: 0, clientY: 0 })
  expect(pinch(document.body, -25)).toBe(true)
  expect(pinch(map, -25)).toBe(false)
  expect(pinch(map, 25)).toBe(false)
  view.rerender(<LiveFieldMap {...props} layer="street" />)
  expect(pinch(map, -12)).toBe(false)
  view.unmount()
  expect(pinch(map, -12)).toBe(true)
})

it('phóng to sơ đồ quanh con trỏ và vẫn đặt đúng tọa độ đỉnh', () => {
  const add = vi.fn()
  render(<FieldMap title="Sơ đồ thử" shapes={[]} onAddPoint={add} />)
  const grid = screen.getByRole('img', { name: 'Sơ đồ thử' })
  vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 640, 300))
  const location = { clientX: 160, clientY: 120 }
  const original = grid.getAttribute('viewBox')
  fireEvent.click(grid, location)
  expect(fireEvent.wheel(grid, { ...location, ctrlKey: true, deltaY: -70, cancelable: true })).toBe(false)
  expect(grid.getAttribute('viewBox')).not.toBe(original)
  fireEvent.click(grid, location)
  expect(add.mock.calls[1]).toEqual(add.mock.calls[0])
  fireEvent.wheel(grid, { ...location, ctrlKey: true, deltaY: 100, cancelable: true })
  expect(grid.getAttribute('viewBox')).toBe(original)
})
