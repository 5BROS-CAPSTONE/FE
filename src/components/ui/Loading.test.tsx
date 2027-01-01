import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import Loading from './Loading'

afterEach(cleanup)

it.each(['page', 'block', 'inline', 'overlay'] as const)(
  'kiểu %s báo cho trình đọc màn hình đang chờ việc gì',
  (variant) => {
    const { container } = render(<Loading variant={variant}>Đang tải phiếu</Loading>)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Đang tải phiếu')
    expect(status.className).toContain(`loading--${variant}`)
    // Hình quay và ba chấm chỉ để nhìn, không được đọc lên.
    for (const part of container.querySelectorAll('.loading-rotor, .loading-dots'))
      expect(part.getAttribute('aria-hidden')).toBe('true')
  },
)
