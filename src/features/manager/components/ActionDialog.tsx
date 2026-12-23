import { useState, type ReactNode } from 'react'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import Notice from '@/components/ui/Notice'

interface ActionDialogProps {
  title: string
  description?: ReactNode
  confirm: string
  danger?: boolean
  disabled?: boolean
  children?: ReactNode
  /** Trả câu lỗi để giữ hộp thoại, null khi xong. */
  onConfirm: () => string | null
  onClose: () => void
}

/** Hộp thoại có nội dung tùy ý; lỗi nghiệp vụ hiện ngay trong hộp. */
export default function ActionDialog({
  title,
  description,
  confirm,
  danger,
  disabled,
  children,
  onConfirm,
  onClose,
}: ActionDialogProps) {
  const [error, setError] = useState('')
  return (
    <Modal
      title={title}
      description={description}
      tone={danger ? 'error' : 'info'}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Quay lại
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={disabled}
            onClick={() => {
              const problem = onConfirm()
              if (problem) setError(problem)
              else onClose()
            }}
          >
            {confirm}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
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
