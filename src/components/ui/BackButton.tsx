import Icon from '@/components/ui/Icon'
import { useGoBack } from '@/app/backTrail'

/** `to` là trang cha, dùng khi không có trang trước; truyền hàm khi "quay lại" chỉ là một bước trong trang. */
export default function BackButton({ to }: { to: string | (() => void) }) {
  const goBack = useGoBack(typeof to === 'string' ? to : '')
  return (
    <button
      type="button"
      aria-label="Quay lại trang trước"
      onClick={typeof to === 'string' ? goBack : to}
      className="ui-button ui-button--outline inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-surface-container-lowest px-3 font-label-md text-label-md text-on-surface shadow-sm hover:bg-surface-container-low md:min-h-9"
    >
      <Icon name="arrow_back" size={18} />
      Quay lại
    </button>
  )
}
