import { useRef, useState } from 'react'

type Outcome = string | null

/** Khóa nút trong lúc chờ máy chủ, để bấm hai lần không gửi hai lần. `done` nhận câu lỗi, hoặc null khi xong. */
export function useSending() {
  const locked = useRef(false)
  const [sending, setSending] = useState(false)
  const send = (action: () => Outcome | Promise<Outcome>, done: (problem: Outcome) => void) => {
    if (locked.current) return
    const result = action()
    if (!(result instanceof Promise)) {
      done(result)
      return
    }
    locked.current = true
    setSending(true)
    const finish = (problem: Outcome) => {
      locked.current = false
      setSending(false)
      done(problem)
    }
    void result.then(finish, () => finish('Chưa gửi được. Hãy thử lại.'))
  }
  return { sending, send }
}
