import { useState } from 'react'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import { useSending } from '@/features/requests/useSending'

interface ConditionalFormProps {
  /** Danh mục do Expert quản lý, chỉ gồm hành động đang dùng. */
  options: { name: string; description: string }[]
  onSend: (actions: string[], note: string) => string | null | Promise<string | null>
}

export default function ConditionalForm({ options, onSend }: ConditionalFormProps) {
  const [actions, setActions] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const { sending, send } = useSending()
  return (
    <form
      noValidate
      className="space-y-4 rounded-lg border border-outline-variant p-4"
      onSubmit={(event) => {
        event.preventDefault()
        send(
          () => onSend(actions, note),
          (problem) => setError(problem ?? ''),
        )
      }}
    >
      <fieldset>
        <legend className="mb-3 text-sm font-semibold">Bạn sẽ bay an toàn hơn bằng cách nào?</legend>
        <div className="pick-list">
          {options.map(({ name, description }) => (
            <label key={name}>
              <input
                type="checkbox"
                checked={actions.includes(name)}
                onChange={(event) => {
                  setError('')
                  setActions((list) =>
                    options
                      .map((item) => item.name)
                      .filter((item) => (item === name ? event.target.checked : list.includes(item))),
                  )
                }}
              />
              <span>
                {name}
                {description && <small className="block text-body-sm text-on-surface-variant">{description}</small>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Ghi chú cho Manager" htmlFor="conditional-note">
        <textarea
          id="conditional-note"
          className={inputClass()}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      {error && (
        <Notice tone="error" alert className="">
          {error}
        </Notice>
      )}
      <Button type="submit" icon="send" disabled={sending}>
        {sending ? 'Đang gửi…' : 'Gửi Manager duyệt'}
      </Button>
    </form>
  )
}
