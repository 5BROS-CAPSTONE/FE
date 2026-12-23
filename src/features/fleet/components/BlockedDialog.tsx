import type { ReactNode } from 'react'
import Button from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'

interface BlockedDialogProps {
  title: string
  children: ReactNode
  /** Nút dẫn tới chỗ xử lý được. */
  action?: { label: string; onClick: () => void }
  onClose: () => void
}

/** Thao tác chưa làm được: nói lý do và chỉ chỗ xử lý. */
export default function BlockedDialog({ title, children, action, onClose }: BlockedDialogProps) {
  return (
    <Modal
      title={title}
      description={children}
      onClose={onClose}
      footer={
        <>
          <Button variant={action ? 'outline' : 'primary'} onClick={onClose}>
            Đã hiểu
          </Button>
          {action && <Button onClick={action.onClick}>{action.label}</Button>}
        </>
      }
    />
  )
}
