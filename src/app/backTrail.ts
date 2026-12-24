import { createContext, useContext } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

export interface TrailEntry {
  key: string
  pathname: string
}

/** Trang nhập liệu: đã lưu hoặc huỷ xong thì quay lại không mở lại form cũ. */
const formPage = /\/(moi|new|sua|edit|ket-qua|thay-doi|cap-nhat-soh)$|\/lap-ke-hoach\/[^/]+$/
const loginPage = /\/dang-nhap$/
const portalOf = (pathname: string) => pathname.split('/')[1]

/** Số bước cần lùi để về trang trước đó trong cùng cổng; 0 là không có trang nào để lùi. */
export function stepsBack(trail: readonly TrailEntry[], key: string): number {
  const current = trail.findIndex((entry) => entry.key === key)
  for (let index = current - 1; index >= 0; index -= 1) {
    const { pathname } = trail[index]
    // Qua trang đăng nhập là phiên của người khác, không lùi về đó.
    if (loginPage.test(pathname) || portalOf(pathname) !== portalOf(trail[current].pathname)) return 0
    if (pathname !== trail[current].pathname && !formPage.test(pathname)) return index - current
  }
  return 0
}

export const BackTrailContext = createContext<() => readonly TrailEntry[]>(() => [])

/** Về trang vừa xem; mở thẳng bằng đường dẫn hoặc vừa tải lại trang thì về `fallback`. */
export function useGoBack(fallback: string) {
  const readTrail = useContext(BackTrailContext)
  const { key } = useLocation()
  const navigate = useNavigate()
  return () => {
    const steps = stepsBack(readTrail(), key)
    if (steps) navigate(steps)
    else navigate(fallback)
  }
}
