import { useSearchParams } from 'react-router-dom'

type Strings<T> = { [K in keyof T]: string }

/**
 * Bộ lọc nằm trên địa chỉ trang, để mở chi tiết rồi Quay lại vẫn đúng nhóm đang xem.
 * Giá trị bằng mặc định thì không ghi lên địa chỉ. Đổi lọc không làm trang nhảy lên đầu.
 */
export function useUrlFilter<T extends Strings<T>>(defaults: T): [T, (patch: Partial<Strings<T>>) => void] {
  const [params, setParams] = useSearchParams()
  const keys = Object.keys(defaults) as (keyof T & string)[]
  const values = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? defaults[key]])) as T
  const patch = (changes: Partial<Strings<T>>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const key of keys) {
          const value = changes[key]
          if (value === undefined) continue
          if (value === defaults[key]) next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  return [values, patch]
}

/** Một lựa chọn trong vài giá trị cố định; địa chỉ ghi giá trị lạ thì về mặc định. */
export function useUrlChoice<T extends string>(
  name: string,
  choices: readonly T[],
  fallback: T,
): [T, (value: T) => void] {
  const [values, patch] = useUrlFilter<Record<string, string>>({ [name]: fallback })
  return [choices.find((item) => item === values[name]) ?? fallback, (value) => patch({ [name]: value })]
}

/** Số trang trên địa chỉ đếm từ 1, máy chủ đếm từ 0. */
export const pageIndex = (value: string) => Math.max(0, (Number.parseInt(value, 10) || 1) - 1)
