import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Button from '@/components/ui/Button'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import PageHeading from '@/components/ui/PageHeading'
import { FleetRow, FleetRows } from '@/features/fleet/components/FleetRow'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { OnBadge } from '../components/PolicyBits'
import { expertPaths } from '../paths'
import { actionTypes, saveAction, type ActionInput } from '../policyRules'
import type { ActionType, ConditionalAction } from '../policyTypes'
import { usePolicyWork } from '../usePolicyWork'

export default function ActionsPage() {
  const { policy } = usePolicyWork()
  // Hộp thoại nằm trên địa chỉ nên bấm cả dòng là mở được.
  const [params, setParams] = useSearchParams()
  const id = params.get('sua')
  const editing = policy.actions.find((action) => action.id === id)
  return (
    <>
      <PageHeading
        title="Hành động khi bay có điều kiện"
        subtitle="Operator phải chọn ít nhất một hành động dưới đây khi xin Manager duyệt bay có điều kiện."
        actions={
          <Button icon="add" onClick={() => setParams({ sua: 'moi' })}>
            Thêm hành động
          </Button>
        }
      />
      <FleetRows head={['Hành động', 'Thông số kèm theo', 'Đơn vị', 'Tình trạng']}>
        {policy.actions.map((action) => (
          <FleetRow
            key={action.id}
            to={expertPaths.action(action.id)}
            icon="build_circle"
            title={action.name}
            detail={`Loại: ${actionTypes[action.type].label}`}
            brief={action.parameter ? `${action.parameter} (${action.unit})` : 'Không kèm thông số'}
            field={action.parameter || '—'}
            fact={action.unit || '—'}
            status={<OnBadge on={action.active} labels={['Đang dùng', 'Đã ngưng']} />}
          />
        ))}
      </FleetRows>
      {(editing || id === 'moi') && (
        <ActionForm key={id} action={editing} onClose={() => setParams({}, { replace: true })} />
      )}
    </>
  )
}

function ActionForm({ action, onClose }: { action?: ConditionalAction; onClose: () => void }) {
  const { act } = usePolicyWork()
  const [input, setInput] = useState<ActionInput>(
    action ?? { name: '', type: 'REDUCE_PAYLOAD', parameter: 'Tải tối đa', unit: 'kg', description: '', active: true },
  )
  const change = (patch: Partial<ActionInput>) => setInput((current) => ({ ...current, ...patch }))
  const text = (key: 'name' | 'parameter' | 'unit', label: string, maxLength: number, required = false) => (
    <Field label={label} htmlFor={`action-${key}`} required={required}>
      <input
        id={`action-${key}`}
        className={inputClass()}
        maxLength={maxLength}
        value={input[key]}
        onChange={(event) => change({ [key]: event.target.value })}
      />
    </Field>
  )
  return (
    <ActionDialog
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
      {text('name', 'Tên hành động', 100, true)}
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
        {text('parameter', 'Thông số kèm theo', 60)}
        {text('unit', 'Đơn vị', 20)}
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
    </ActionDialog>
  )
}
