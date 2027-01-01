import { useState } from 'react'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Modal from '@/components/ui/Modal'
import { tdClass, thClass } from '@/features/operations/OperationUi'

export interface SettingChange {
  key: string
  label: string
  before: string
  after: string
}

/** Bước cuối trước khi lưu một màn cấu hình: xem lại những gì đổi và ghi lý do. */
export default function ConfirmChangesDialog({
  title,
  changes,
  busy,
  onClose,
  onConfirm,
}: {
  title: string
  changes: SettingChange[]
  busy: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState('')
  return (
    <Modal
      tone="info"
      title={title}
      description="Có hiệu lực ngay sau khi lưu và được ghi vào nhật ký hoạt động."
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Huỷ
          </Button>
          <Button
            disabled={busy}
            onClick={() => (reason.trim() ? onConfirm(reason) : setProblem('Nhập lý do thay đổi.'))}
          >
            {busy ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </>
      }
    >
      <table className="mb-4 w-full text-left text-sm">
        <thead>
          <tr>
            <th className={thClass}>Thiết lập</th>
            <th className={thClass}>Hiện tại</th>
            <th className={thClass}>Đổi thành</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <tr key={change.key}>
              <td className={tdClass}>{change.label}</td>
              <td className={`${tdClass} break-words`}>{change.before}</td>
              <td className={`${tdClass} break-words font-semibold text-primary`}>{change.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Field label="Lý do thay đổi" htmlFor="settings-reason" required error={problem}>
        <input
          id="settings-reason"
          className={inputClass(problem)}
          maxLength={300}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value)
            setProblem('')
          }}
        />
      </Field>
    </Modal>
  )
}
