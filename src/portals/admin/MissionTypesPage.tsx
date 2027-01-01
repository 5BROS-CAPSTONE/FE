import { useEffect, useState } from 'react'
import Loading from '@/components/ui/Loading'
import { ApiError, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import Panel from '@/components/ui/Panel'
import Tabs from '@/components/ui/Tabs'
import { Notice, PageIntro } from '@/features/operations/OperationUi'
import { useAction } from './adminHelpers'
import { departureModeLabels, type MissionType } from './adminPreview'
import { capabilityLabel, parameterText, requiredFieldLabel } from './missionTypeText'
import MissionTypeCard from './MissionTypeCard'
import { CapabilitiesDialog, MissionTypeDialog, ToggleDialog } from './MissionTypeDialogs'
import {
  createMissionType,
  listMissionTypes,
  setMissionTypeActive,
  setMissionTypeCapabilities,
  updateMissionType,
} from './missionTypesApi'

type Filter = 'active' | 'inactive' | 'all'
type Dialog = { kind: 'create' } | { kind: 'edit' | 'toggle' | 'capabilities'; item: MissionType }

/** Dùng chung cho Admin (khai báo loại), Expert (chọn năng lực drone) và Manager (chỉ xem). */
export default function MissionTypesPage() {
  const { session, can, expire } = useAuth()
  const mode = session?.mode ?? 'demo'
  const token = session?.accessToken
  const caller = { mode, token, actor: session?.user.fullName ?? 'Quản trị viên' }
  const [items, setItems] = useState<MissionType[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [filter, setFilter] = useState<Filter>('active')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [reload, setReload] = useState(0)
  const action = useAction(() => {
    setDialog(null)
    setReload((value) => value + 1)
  })
  const manages = can('mission-type:update')
  const choosesCapabilities = can('mission-type:update-capabilities')

  useEffect(() => {
    let active = true
    listMissionTypes(mode, token).then(
      (next) => {
        if (!active) return
        setItems(next)
        setLoadError('')
      },
      (failure) => {
        if (!active) return
        if (failure instanceof ApiError && failure.status === 401) expire()
        else setLoadError(errorMessage(failure))
      },
    )
    return () => {
      active = false
    }
  }, [mode, token, expire, reload])

  const open = (next: Dialog) => {
    action.clear()
    setDialog(next)
  }
  const close = () => {
    action.clear()
    setDialog(null)
  }
  const all = items ?? []
  const shown = all.filter((item) => filter === 'all' || item.active === (filter === 'active'))
  const addButton = can('mission-type:create') && (
    <Button icon="add" onClick={() => open({ kind: 'create' })}>
      Thêm loại nhiệm vụ
    </Button>
  )

  return (
    <>
      <PageIntro
        title="Loại nhiệm vụ"
        description={
          manages
            ? 'Những việc khách được đặt, và khách phải khai gì cho từng việc.'
            : choosesCapabilities
              ? 'Chọn drone phải làm được gì thì mới nhận từng loại nhiệm vụ.'
              : 'Những việc khách được đặt và yêu cầu của từng việc.'
        }
        actions={
          <>
            <Button variant="outline" icon="refresh" onClick={() => setReload((value) => value + 1)}>
              Tải lại
            </Button>
            {addButton}
          </>
        }
      />
      {loadError && (
        <Notice tone="error" alert>
          {loadError}
        </Notice>
      )}
      {action.done && !dialog && <Notice tone="info">{action.done}</Notice>}
      {!items && !loadError && <Loading>Đang tải loại nhiệm vụ</Loading>}
      {items && (
        <>
          <Tabs
            label="Lọc loại nhiệm vụ"
            value={filter}
            onChange={setFilter}
            tabs={[
              { value: 'active', label: 'Đang dùng', count: all.filter((item) => item.active).length },
              { value: 'inactive', label: 'Ngưng sử dụng', count: all.filter((item) => !item.active).length },
              { value: 'all', label: 'Tất cả', count: all.length },
            ]}
          />
          {shown.length ? (
            <div className="grid gap-5 lg:grid-cols-2">
              {shown.map((item) => (
                <MissionTypeCard
                  key={item.id}
                  title={item.name}
                  code={item.code}
                  active={item.active}
                  description={item.description}
                  required={item.requiredFields.map(requiredFieldLabel)}
                  modes={item.departureModes.map((mode) => ({
                    label: departureModeLabels[mode],
                    preferred: mode === item.defaultDepartureMode,
                  }))}
                  parameters={item.operatingParameters.map(parameterText)}
                  capabilities={item.capabilities.map(capabilityLabel)}
                  actions={
                    manages ? (
                      <>
                        <Button variant="outline" icon="edit" onClick={() => open({ kind: 'edit', item })}>
                          Sửa
                        </Button>
                        <Button
                          variant={item.active ? 'danger-outline' : 'outline'}
                          icon={item.active ? 'block' : 'restart_alt'}
                          onClick={() => open({ kind: 'toggle', item })}
                        >
                          {item.active ? 'Ngưng sử dụng' : 'Dùng lại'}
                        </Button>
                      </>
                    ) : (
                      choosesCapabilities && (
                        <Button icon="tune" onClick={() => open({ kind: 'capabilities', item })}>
                          Chọn năng lực drone
                        </Button>
                      )
                    )
                  }
                />
              ))}
            </div>
          ) : (
            <Panel title="Danh sách">
              <EmptyState icon="category" title="Chưa có loại nhiệm vụ nào ở mục này">
                {manages
                  ? 'Thêm loại đầu tiên, ví dụ Phun thuốc hoặc Khảo sát.'
                  : 'Admin thêm loại nhiệm vụ thì sẽ hiện ở đây.'}
              </EmptyState>
            </Panel>
          )}
        </>
      )}
      {(dialog?.kind === 'create' || dialog?.kind === 'edit') && (
        <MissionTypeDialog
          item={dialog.kind === 'edit' ? dialog.item : undefined}
          busy={action.busy}
          error={action.error}
          onClose={close}
          onSubmit={(input, reason) =>
            dialog.kind === 'edit'
              ? action.run(() => updateMissionType(caller, dialog.item, input, reason), `Đã lưu ${input.name}.`)
              : action.run(() => createMissionType(caller, input), `Đã thêm loại nhiệm vụ ${input.name}.`)
          }
        />
      )}
      {dialog?.kind === 'toggle' && (
        <ToggleDialog
          item={dialog.item}
          busy={action.busy}
          error={action.error}
          onClose={close}
          onSubmit={(reason) =>
            action.run(
              () => setMissionTypeActive(caller, dialog.item, !dialog.item.active, reason),
              dialog.item.active ? `Đã ngưng sử dụng ${dialog.item.name}.` : `Đã dùng lại ${dialog.item.name}.`,
            )
          }
        />
      )}
      {dialog?.kind === 'capabilities' && (
        <CapabilitiesDialog
          item={dialog.item}
          busy={action.busy}
          error={action.error}
          onClose={close}
          onSubmit={(capabilities, reason) =>
            action.run(
              () => setMissionTypeCapabilities(caller, dialog.item, capabilities, reason),
              `Đã lưu năng lực drone cho ${dialog.item.name}.`,
            )
          }
        />
      )}
    </>
  )
}
