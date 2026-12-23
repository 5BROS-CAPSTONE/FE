import { useState } from 'react'
import Button from '@/components/ui/Button'
import { Field } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import { safetyActions } from '../preflight'

export default function ConditionalForm({ onSend }: { onSend: (actions: string[], note: string) => string | null }) {
  const [actions, setActions] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  return (
    <form
      noValidate
      className="space-y-4 rounded-lg border border-outline-variant p-4"
      onSubmit={(event) => {
        event.preventDefault()
        setError(onSend(actions, note) ?? '')
      }}
    >
      <fieldset>
        <legend className="mb-3 text-sm font-semibold">Bạn sẽ bay an toàn hơn bằng cách nào?</legend>
        <div className="pick-list">
          {safetyActions.map((action) => (
            <label key={action}>
              <input
                type="checkbox"
                checked={actions.includes(action)}
                onChange={(event) => {
                  setError('')
                  setActions((list) =>
                    safetyActions.filter((item) => (item === action ? event.target.checked : list.includes(item))),
                  )
                }}
              />
              {action}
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
      <Button type="submit" icon="send">
        Gửi Manager duyệt
      </Button>
    </form>
  )
}
