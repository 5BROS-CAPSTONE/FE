import { useState } from 'react'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Segmented from '@/components/ui/Segmented'
import { resultLevels, type ResultLevel } from '../common'
import ActionDialog from './ActionDialog'

interface ResolveDialogProps {
  description: string
  initialLevel?: ResultLevel
  initialText?: string
  onConfirm: (text: string, level: ResultLevel, reason: string) => string | null | Promise<string | null>
  onClose: () => void
}

/** Manager chốt kết quả cả phiếu, dùng chung cho phiếu nhiệm vụ và phiếu cánh đồng. */
export default function ResolveDialog({
  description,
  initialLevel = resultLevels[0],
  initialText = '',
  onConfirm,
  onClose,
}: ResolveDialogProps) {
  const [level, setLevel] = useState<ResultLevel>(initialLevel)
  const [text, setText] = useState(initialText)
  const [reason, setReason] = useState('')
  return (
    <ActionDialog
      title="Gửi kết quả cho khách"
      description={description}
      confirm="Gửi kết quả"
      onClose={onClose}
      onConfirm={() => onConfirm(text, level, reason)}
    >
      <Field label="Mức hoàn thành" htmlFor="resolve-level">
        <Segmented
          name="resolve-level"
          label="Mức hoàn thành"
          value={level}
          options={resultLevels.map((value) => ({ value, label: value }))}
          onChange={setLevel}
        />
      </Field>
      <Field label="Nội dung kết quả" htmlFor="resolve-text" required>
        <textarea
          id="resolve-text"
          className={inputClass()}
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      {level !== resultLevels[0] && (
        <Field label="Lý do chưa hoàn tất" htmlFor="resolve-reason" required>
          <textarea
            id="resolve-reason"
            className={inputClass()}
            maxLength={1000}
            placeholder="Khách sẽ thấy lý do này"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      )}
    </ActionDialog>
  )
}
