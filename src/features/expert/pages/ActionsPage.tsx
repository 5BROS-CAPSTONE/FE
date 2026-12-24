import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@/components/ui/Button'
import DataTable, { RowActions } from '@/components/ui/DataTable'
import { Field, Select } from '@/components/ui/FormFields'
import { inputClass } from '@/components/ui/inputClass'
import Notice from '@/components/ui/Notice'
import PageHeading from '@/components/ui/PageHeading'
import ActionDialog from '@/features/manager/components/ActionDialog'
import { OnBadge } from '../components/PolicyBits'
import { actionTypes, saveAction, type ActionInput } from '../policyRules'
import type { ActionType, ConditionalAction } from '../policyTypes'
import { useDialogParam } from '../useDialogParam'
import { usePolicyWork } from '../usePolicyWork'

export default function ActionsPage() {
  const { policy } = usePolicyWork()
  // Hộp thoại nằm trên địa chỉ nên bấm cả dòng là mở được.
  const dialog = useDialogParam()
  const id = dialog.get('sua')
  const editing = policy.actions.find((action) => action.id === id)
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
      <div className="operation-panel overflow-hidden bg-surface-container-lowest">
        <DataTable
          label="Danh sách hành động"
          rows={policy.actions}
          keyOf={(action) => action.id}
          columns={[
            {
              label: 'Tên',
              cell: (action) => (
                <>
                  <Link {...dialog.link('sua', action.id)}>{action.name}</Link>
                  {action.description && <small>{action.description}</small>}
                </>
              ),
            },
            { label: 'Loại', cell: (action) => actionTypes[action.type].label },
            { label: 'Tham số', cell: (action) => action.parameter || '—' },
            { label: 'Đơn vị', cell: (action) => action.unit || '—' },
            {
              label: 'Trạng thái',
              cell: (action) => <OnBadge on={action.active} labels={['Đang dùng', 'Đã ngưng']} />,
            },
            {
              label: 'Thao tác',
              cell: (action) => <RowActions name={action.name} onEdit={() => dialog.open('sua', action.id)} />,
            },
          ]}
        />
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
