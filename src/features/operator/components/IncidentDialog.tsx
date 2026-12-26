import { Fragment, useState } from 'react'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Segmented from '@/components/ui/Segmented'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { incidentTypes, toInputTime, type IncidentInput } from '../flightRules'

const notes = [
  { key: 'details', label: 'Diễn biến', required: true },
  { key: 'action', label: 'Đã xử lý thế nào' },
  { key: 'result', label: 'Kết quả xử lý' },
  { key: 'evidence', label: 'Bằng chứng', hint: 'Tên ảnh, video hoặc nhật ký liên quan.' },
] as const

interface IncidentDialogProps {
  onSave: (input: IncidentInput) => string | null | Promise<string | null>
  onClose: () => void
}

export default function IncidentDialog({ onSave, onClose }: IncidentDialogProps) {
  const [input, setInput] = useState<IncidentInput>(() => ({
    type: '',
    severity: null,
    at: toInputTime(new Date()),
    details: '',
    action: '',
    actedAt: toInputTime(new Date()),
    result: '',
    evidence: '',
  }))
  const change = (patch: Partial<IncidentInput>) => setInput((value) => ({ ...value, ...patch }))
  return (
    <ActionDialog
      title="Báo sự cố"
      description="Xử lý an toàn tại ruộng trước, ghi lại sau. Manager sẽ nhận thông báo."
      confirm="Lưu sự cố"
      onClose={onClose}
      onConfirm={() => onSave(input)}
    >
      <Field label="Loại sự cố" htmlFor="incident-type" required>
        <Select
          id="incident-type"
          value={input.type}
          placeholder="Chọn loại"
          options={incidentTypes.map((value) => ({ value, label: value }))}
          onChange={(type) => change({ type })}
        />
      </Field>
      <Field label="Mức độ" htmlFor="incident-severity" required>
        <Segmented
          name="incident-severity"
          label="Mức độ"
          value={input.severity}
          options={[
            { value: 'light', label: 'Nhẹ' },
            { value: 'severe', label: 'Nghiêm trọng' },
          ]}
          onChange={(severity) => change({ severity })}
        />
      </Field>
      <Field label="Xảy ra lúc" htmlFor="incident-at" required>
        <input
          id="incident-at"
          type="datetime-local"
          className={inputClass()}
          value={input.at}
          onChange={(event) => change({ at: event.target.value })}
        />
      </Field>
      {notes.map((note) => (
        <Fragment key={note.key}>
          <Field
            label={note.label}
            htmlFor={`incident-${note.key}`}
            required={'required' in note}
            hint={'hint' in note ? note.hint : undefined}
          >
            <textarea
              id={`incident-${note.key}`}
              className={inputClass()}
              rows={2}
              maxLength={1000}
              value={input[note.key]}
              onChange={(event) => change({ [note.key]: event.target.value })}
            />
          </Field>
          {note.key === 'action' && input.action.trim() && (
            <Field label="Xử lý lúc" htmlFor="incident-acted" required>
              <input
                id="incident-acted"
                type="datetime-local"
                className={inputClass()}
                value={input.actedAt}
                onChange={(event) => change({ actedAt: event.target.value })}
              />
            </Field>
          )}
        </Fragment>
      ))}
    </ActionDialog>
  )
}
