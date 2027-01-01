import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { RowActions } from '@/components/ui/DataTable'
import { Field, Select } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { expertPaths } from '../paths'
import { actionTypes, saveAction, type ActionInput } from '../policyRules'
import type { ActionType, ConditionalAction } from '../policyTypes'
import { useDialogParam } from '../useDialogParam'
import { usePolicyWork } from '../usePolicyWork'

const typeIcons: Record<ActionType, string> = {
  REDUCE_PAYLOAD: 'weight',
  REDUCE_AREA: 'crop_free',
  LIMIT_SPEED: 'speed',
  EARLY_RETURN: 'u_turn_left',
  OTHER: 'more_horiz',
}

export default function ActionsPage() {
  const { policy, act } = usePolicyWork()
  const [error, setError] = useState('')
  // Hộp thoại nằm trên địa chỉ nên bấm tên hành động là mở được.
  const dialog = useDialogParam()
  const id = dialog.get('sua')
  const editing = policy.actions.find((action) => action.id === id)

  const toggle = ({ id: target, ...action }: ConditionalAction) =>
    setError(
      act(
        (draft, actor) => saveAction(draft, actor, { ...action, active: !action.active }, target),
        action.active ? `Đã ngưng "${action.name}".` : `Đã dùng lại "${action.name}".`,
      ) ?? '',
    )
  return (
    <>
      <PageHeading
        title="Hành động khi bay có điều kiện"
        subtitle="Operator phải chọn ít nhất một hành động dưới đây khi xin Manager duyệt bay có điều kiện."
        actions={
          <Button icon="add" onClick={() => dialog.open('sua', 'moi')}>
            Thêm hành động
          </Button>
        }
      />
      {error && (
        <Notice tone="error" alert>
          {error}
        </Notice>
      )}
      <div className="policy-grid policy-grid--three">
        {policy.actions.map((action) => {
          const rules = policy.rules.filter((rule) => rule.actionId === action.id)
          return (
            <article
              key={action.id}
              className="policy-card policy-action"
              aria-label={action.name}
              data-off={!action.active || undefined}
            >
              <header>
                <span>
                  <Icon name={typeIcons[action.type]} size={22} />
                </span>
                <div>
                  <h3>
                    <Link {...dialog.link('sua', action.id)}>{action.name}</Link>
                  </h3>
                  <small>{actionTypes[action.type].label}</small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={action.active}
                  aria-label={`${action.active ? 'Ngưng' : 'Dùng lại'} ${action.name}`}
                  className="settings-switch settings-switch--small"
                  onClick={() => toggle(action)}
                />
              </header>
              {action.description && <p>{action.description}</p>}
              <div>
                <small>Operator phải nhập</small>
                {action.parameter ? (
                  <p>
                    <strong>{action.parameter}</strong>
                    {action.unit && <span>{action.unit}</span>}
                  </p>
                ) : (
                  <p>Không cần nhập số</p>
                )}
              </div>
              <footer>
                <span>
                  {rules.length ? (
                    <>
                      Gợi ý bởi{' '}
                      {rules.map((rule, index) => (
                        <span key={rule.code}>
                          {index > 0 && ', '}
                          <Link to={expertPaths.rule(rule.code)}>{rule.code}</Link>
                        </span>
                      ))}
                    </>
                  ) : (
                    'Chưa luật nào gợi ý'
                  )}
                </span>
                {!action.active && <strong>Đã ngưng</strong>}
                <RowActions name={action.name} onEdit={() => dialog.open('sua', action.id)} />
              </footer>
            </article>
          )
        })}
      </div>
      {(editing || id === 'moi') && <ActionForm key={id} action={editing} onClose={dialog.close} />}
    </>
  )
}

function ActionForm({ action, onClose }: { action?: ConditionalAction; onClose: () => void }) {
  const { act } = usePolicyWork()
  const [input, setInput] = useState<ActionInput>(
    action ?? { name: '', type: 'REDUCE_PAYLOAD', parameter: 'Tải tối đa', unit: 'kg', description: '', active: true },
  )
  const change = (patch: Partial<ActionInput>) => setInput((current) => ({ ...current, ...patch }))
  const text = (
    key: 'name' | 'parameter' | 'unit',
    label: string,
    maxLength: number,
    placeholder: string,
    required = false,
  ) => (
    <Field label={label} htmlFor={`action-${key}`} required={required}>
      <input
        id={`action-${key}`}
        className={inputClass()}
        maxLength={maxLength}
        placeholder={placeholder}
        value={input[key]}
        onChange={(event) => change({ [key]: event.target.value })}
      />
    </Field>
  )
  return (
    <ActionDialog
      form
      icon={action ? 'edit' : 'add'}
      title={action ? 'Sửa hành động' : 'Thêm hành động'}
      description={action && 'Yêu cầu bay đã gửi trước đó vẫn giữ tên cũ.'}
      confirm={action ? 'Lưu thay đổi' : 'Thêm hành động'}
      onClose={onClose}
      onConfirm={() =>
        act(
          (draft, actor) => {
            const { name, type, parameter, unit, description, active } = input
            saveAction(draft, actor, { name, type, parameter, unit, description, active }, action?.id ?? null)
          },
          action ? 'Đã lưu hành động.' : 'Đã thêm hành động.',
        )
      }
    >
      {text('name', 'Tên hành động', 100, 'Ví dụ: Giảm tải trọng mỗi lượt', true)}
      <Field label="Loại" htmlFor="action-type" required>
        <Select
          id="action-type"
          value={input.type}
          options={Object.entries(actionTypes).map(([value, { label }]) => ({ value, label }))}
          onChange={(value) => {
            const type = value as ActionType
            const { parameter, unit } = actionTypes[type]
            change({ type, parameter, unit })
          }}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {text('parameter', 'Tên tham số', 60, 'Tải tối đa')}
        {text('unit', 'Đơn vị', 20, 'kg')}
      </div>
      <Field label="Mô tả" htmlFor="action-description" hint="Hiện dưới tên khi Operator chọn">
        <textarea
          id="action-description"
          className={inputClass()}
          maxLength={300}
          value={input.description}
          onChange={(event) => change({ description: event.target.value })}
        />
      </Field>
      <label className="flex min-h-11 items-center gap-2 text-body-md">
        <input type="checkbox" checked={input.active} onChange={(event) => change({ active: event.target.checked })} />
        Đang dùng
      </label>
      <Notice className="">Phải luôn còn ít nhất một hành động đang dùng. Hành động cũ chỉ ngưng, không xóa.</Notice>
    </ActionDialog>
  )
}
