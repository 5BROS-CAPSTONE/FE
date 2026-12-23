import type { ReactNode } from 'react'
import Icon from '@/components/ui/Icon'

/** Nhãn cho màn chạy bằng dữ liệu tạm, kèm mã chức năng để biết phải nối API nào. */
export function PreviewBanner({ code, children }: { code: string; children?: ReactNode }) {
  return (
    <div
      role="note"
      className="mb-5 flex items-start gap-3 rounded-xl border border-warning-outline bg-warning-container px-4 py-3 text-sm text-on-warning-container"
    >
      <Icon name="construction" size={20} className="mt-0.5 shrink-0" />
      <p>
        <strong>Chưa nối API ({code}).</strong> Màn này đang chạy bằng dữ liệu tạm trong trình duyệt, tải lại trang là
        mất. {children}
      </p>
    </div>
  )
}
