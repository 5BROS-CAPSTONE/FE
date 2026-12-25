import { useRef, useState, type ReactNode } from 'react'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import Notice from '@/components/ui/Notice'

interface ActionDialogProps {
  title: string
  description?: ReactNode
  confirm: string
  cancel?: string
  icon?: string
  /** Biểu mẫu dài: hộp rộng hơn và bấm ra ngoài không đóng. */
  form?: boolean
  /** Nút phụ, đứng trước hai nút chính. */
  extra?: ReactNode
  danger?: boolean
  disabled?: boolean
  children?: ReactNode
  /** Trả câu lỗi để giữ hộp thoại, null khi xong. */
  onConfirm: () => string | null | Promise<string | null>
  onClose: () => void
}

/** Hộp thoại có nội dung tùy ý; lỗi nghiệp vụ hiện ngay trong hộp. */
export default function ActionDialog({
  title,
  description,
  confirm,
  cancel = 'Quay lại',
  icon,
  form,
  extra,
  danger,
  disabled,
  children,
  onConfirm,
  onClose,
}: ActionDialogProps) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const top = useRef<HTMLDivElement>(null)
  return (
    <Modal
      title={title}
      description={description}
      tone={danger ? 'error' : 'info'}
      icon={icon}
      wide={form}
      keepOpen={form}
      onClose={() => {
        if (!saving) onClose()
      }}
      footer={
        <>
          {extra}
          <Button variant="outline" disabled={saving} onClick={onClose}>
            {cancel}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={disabled || saving}
            onClick={async () => {
              const result = onConfirm()
              if (result instanceof Promise) setSaving(true)
              const problem = result instanceof Promise ? await result : result
              setSaving(false)
              if (!problem) return onClose()
              setError(problem)
              // Hộp dài có thể đang cuộn ở dưới, đưa câu lỗi trên đầu vào tầm nhìn.
              top.current?.parentElement?.scrollTo?.({ top: 0 })
            }}
          >
            {confirm}
          </Button>
        </>
      }
    >
      <div ref={top} className="space-y-4">
        {error && (
          <Notice tone="error" alert className="">
            {error}
          </Notice>
        )}
        {children}
      </div>
    </Modal>
  )
}
