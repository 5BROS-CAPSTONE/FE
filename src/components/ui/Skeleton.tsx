interface SkeletonProps {
  /** Đang chờ việc gì, chỉ trình đọc màn hình đọc. */
  children: string
  /** rows: danh sách từng dòng. cards: hàng ô số rồi một bảng, như trang Thời tiết. */
  variant?: 'rows' | 'cards'
  rows?: number
}

const times = (count: number) => Array.from({ length: count }, (_, index) => index)

/** Khung xám giữ chỗ khi chuyển tab nhỏ hoặc đổi bộ lọc; mở trang lần đầu thì dùng Loading. */
export default function Skeleton({ children, variant = 'rows', rows = 6 }: SkeletonProps) {
  return (
    <div role="status" className="skeleton">
      <span className="sr-only">{children}</span>
      {variant === 'cards' && (
        <div className="skeleton-cards" aria-hidden="true">
          {times(4).map((index) => (
            <i key={index} />
          ))}
        </div>
      )}
      <div className="skeleton-rows" data-boxed={variant === 'cards' || undefined} aria-hidden="true">
        {times(rows).map((index) => (
          <div key={index}>
            <i />
            <span>
              <i />
              <i />
            </span>
            <i />
          </div>
        ))}
      </div>
    </div>
  )
}
