import { useSearchParams } from 'react-router-dom'

/** Bộ lọc nằm trên địa chỉ, để quay lại hoặc gửi đường dẫn vẫn giữ nguyên. */
export function useListParams() {
  const [params, setParams] = useSearchParams()
  const set = (name: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(name, value)
        else next.delete(name)
        return next
      },
      { replace: true },
    )
  return { get: (name: string) => params.get(name) ?? '', set, clear: () => setParams({}, { replace: true }) }
}
