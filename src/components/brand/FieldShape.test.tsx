import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import FieldShape from './FieldShape'

afterEach(cleanup)

it('hình cánh đồng nằm gọn trong khung và đúng số đỉnh', () => {
  const { container } = render(
    <FieldShape
      polygon={[
        [105.1, 10.1],
        [105.104, 10.1],
        [105.104, 10.101],
      ]}
    />,
  )
  const points = container.querySelector('polygon')!.getAttribute('points')!.split(' ')
  expect(points).toHaveLength(3)
  for (const value of points.join(',').split(',').map(Number)) {
    expect(value).toBeGreaterThanOrEqual(6)
    expect(value).toBeLessThanOrEqual(42)
  }
})

it('chưa vẽ ranh giới thì hiện ghim', () => {
  const { container } = render(<FieldShape polygon={[]} />)
  expect(container.querySelector('polygon')).toBeNull()
  expect(container.querySelector('path')).toBeTruthy()
})
