import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { BackTrailContext, type TrailEntry } from '@/app/backTrail'

/** Ghi các trang đã đi qua, để nút Quay lại biết trang trước đó là trang nào. */
export default function BackTrailProvider({ children }: { children: ReactNode }) {
  const { key, pathname } = useLocation()
  const type = useNavigationType()
  const trail = useRef<TrailEntry[]>([])
  const position = useRef(-1)

  useEffect(() => {
    const known = trail.current.findIndex((entry) => entry.key === key)
    if (known >= 0) {
      position.current = known
      return
    }
    const entry = { key, pathname }
    if (type === 'REPLACE' && position.current >= 0) {
      trail.current = trail.current.with(position.current, entry)
      return
    }
    trail.current = type === 'PUSH' ? [...trail.current.slice(0, position.current + 1), entry] : [entry]
    position.current = trail.current.length - 1
  }, [key, pathname, type])

  const read = useCallback(() => trail.current, [])
  return <BackTrailContext.Provider value={read}>{children}</BackTrailContext.Provider>
}
