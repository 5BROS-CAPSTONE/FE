import { useState } from 'react'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import ActionDialog from './ActionDialog'

interface HandOverDialogProps {
  title: string
  description: string
  people: { name: string; role: string }[]
  onConfirm: (recipient: string, note: string) => string | null
  onClose: () => void
}

export default function HandOverDialog({ title, description, people, onConfirm, onClose }: HandOverDialogProps) {
  const [recipient, setRecipient] = useState('')
  const [note, setNote] = useState('')
  return (
    <ActionDialog
      title={title}
      description={description}
      confirm="Giao phiếu"
      onConfirm={() => onConfirm(recipient, note)}
      onClose={onClose}
    >
      <Field label="Người nhận" htmlFor="hand-over-person" required>
        <Select
          id="hand-over-person"
          value={recipient}
          placeholder="Chọn người nhận"
          options={people.map(({ name, role }) => ({ value: name, label: `${name} · ${role}` }))}
          onChange={setRecipient}
        />
      </Field>
      <Field label="Ghi chú bàn giao" htmlFor="hand-over-note" hint="Chỉ nhân viên thấy ghi chú này.">
        <textarea
          id="hand-over-note"
          className={inputClass()}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
    </ActionDialog>
  )
}
