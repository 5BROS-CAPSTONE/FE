import BrandMark from '@/components/brand/BrandMark'

interface LoadingProps {
  /** Đang chờ việc gì, ví dụ "Đang tải phiếu". Dấu ba chấm do hoạt hoạ thêm vào. */
  children: string
  /**
   * page: cả màn hình, khi chưa có gì để hiện. block: một vùng trong trang. inline: một dòng nhỏ.
   * overlay: phủ lên trang trong lúc lưu, để không bấm được nữa.
   */
  variant?: 'page' | 'block' | 'inline' | 'overlay'
}

/** Cánh quạt của logo quay trong lúc chờ, dùng chung cho mọi vai trò. */
export default function Loading({ children, variant = 'block' }: LoadingProps) {
  return (
    <div role="status" className={`loading loading--${variant}`}>
      <span className="loading-rotor" aria-hidden="true">
        <BrandMark />
      </span>
      <span className="loading-text">
        {children}
        <span className="loading-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </span>
    </div>
  )
}
