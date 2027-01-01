import { useEffect, useState, type ReactNode } from 'react'
import Loading from '@/components/ui/Loading'
import { ApiError, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { FormActionBar } from '@/components/ui/FormFields'
import Panel from '@/components/ui/Panel'
import { Notice, PageIntro, tableClass, tdClass, thClass } from '@/features/operations/OperationUi'
import { formatDateTime } from './adminHelpers'
import ConfirmChangesDialog from './ConfirmChangesDialog'
import { BatteryBar, OperatingNumber } from './OperatingControls'
import {
  fromOperatingDraft,
  getOperatingConfig,
  operatingChanges,
  operatingErrors,
  operatingKeys,
  operatingProblem,
  operatingText,
  saveOperatingConfig,
  toOperatingDraft,
  type OperatingConfigState,
  type OperatingDraft,
  type OperatingKey,
} from './operatingConfigApi'
import { SettingCard } from './SettingsControls'

/** Giờ hết hạn của số đo lấy lúc 08:00, ví dụ "08:45" hoặc "08:00 hôm sau". */
function expiresAt(minutes: number) {
  const total = 8 * 60 + minutes
  const time = `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  return total >= 24 * 60 ? `${time} hôm sau` : time
}

const dayAfter = (from: number, days: number) => {
  const at = new Date(from)
  at.setDate(at.getDate() + days)
  return at.toLocaleDateString('vi-VN')
}

/** CFG-03. Expert sửa; Admin, Manager, Operator và Kỹ thuật viên chỉ xem. */
export default function OperatingConfigPage() {
  const { session, can, expire } = useAuth()
  const mode = session?.mode ?? 'demo'
  const token = session?.accessToken
  const edits = can('operating-config:update')
  const [state, setState] = useState<OperatingConfigState | null>(null)
  const [draft, setDraft] = useState<OperatingDraft>(() => toOperatingDraft())
  const [openedAt] = useState(() => Date.now())
  const [reload, setReload] = useState(0)
  const [showErrors, setShowErrors] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  useEffect(() => {
    let active = true
    getOperatingConfig(mode, token).then(
      (next) => {
        if (!active) return
        setState(next)
        setDraft(toOperatingDraft(next.current?.values))
        setError('')
      },
      (failure) => {
        if (!active) return
        if (failure instanceof ApiError && failure.status === 401) expire()
        else setError(errorMessage(failure))
      },
    )
    return () => {
      active = false
    }
  }, [mode, token, expire, reload])

  const current = state?.current ?? null
  const saved = current?.values
  const errors = showErrors ? operatingErrors(draft) : {}
  const missing = operatingKeys.filter((key) => !draft[key].trim()).length
  const touched = operatingKeys.some((key) => draft[key] !== toOperatingDraft(saved)[key])
  const changes = operatingChanges(saved, fromOperatingDraft(draft))

  const review = () => {
    setShowErrors(true)
    setError('')
    const wrong = operatingKeys.find((key) => operatingProblem(key, draft[key]))
    if (wrong) document.getElementById(wrong)?.focus()
    else if (changes.length) setConfirming(true)
  }

  const save = async (reason: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const caller = { mode, token, actor: session?.user.fullName ?? 'Chuyên gia an toàn' }
      const next = await saveOperatingConfig(caller, fromOperatingDraft(draft), reason, current?.versionNo ?? 0)
      setState(next)
      setDraft(toOperatingDraft(next.current?.values))
      setShowErrors(false)
      setDone('Đã lưu. Các con số mới được áp dụng ngay.')
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) expire()
      else setError(errorMessage(failure))
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  const number = (name: OperatingKey) =>
    edits ? (
      <OperatingNumber
        name={name}
        value={draft[name]}
        saved={saved?.[name]}
        error={errors[name]}
        onChange={(next) => {
          setDone('')
          setDraft((value) => ({ ...value, [name]: next }))
        }}
      />
    ) : (
      saved && <p className="text-display tabular-nums text-on-surface">{operatingText(name, saved[name])}</p>
    )

  /** Ví dụ chỉ hiện khi mọi số nó cần đều đã nhập đúng. */
  const example = (names: OperatingKey[], text: (...values: number[]) => ReactNode) =>
    names.some((name) => operatingProblem(name, draft[name]))
      ? 'Chọn số để xem ví dụ.'
      : text(...names.map((name) => Number(draft[name])))

  return (
    <div className="ui-form-layout">
      <PageIntro
        title="Thiết lập vận hành"
        description={
          edits
            ? 'Các con số an toàn dùng cho mọi chuyến bay. Kéo hoặc gõ số, xem ví dụ ngay bên dưới.'
            : 'Các con số an toàn dùng cho mọi chuyến bay, do Expert quyết định.'
        }
        actions={
          <Button
            variant="outline"
            icon="refresh"
            onClick={() => {
              setDone('')
              setShowErrors(false)
              setReload((value) => value + 1)
            }}
          >
            Tải lại
          </Button>
        }
      />
      {error && (
        <Notice tone="error" alert>
          {error}
        </Notice>
      )}
      {done && (
        <div role="status">
          <Notice tone="success">{done}</Notice>
        </div>
      )}
      {!state && !error && <Loading>Đang tải thiết lập</Loading>}

      {state && !current && !edits && (
        <Panel title="Đang áp dụng">
          <EmptyState icon="settings_alert" title="Expert chưa nhập con số nào">
            Khi Expert lưu lần đầu, các con số sẽ hiện ở đây.
          </EmptyState>
        </Panel>
      )}
      {state && !current && edits && (
        <Notice tone="info">Chưa có con số nào. Nhập đủ 6 ô rồi bấm Lưu để áp dụng lần đầu.</Notice>
      )}

      {state && (current || edits) && (
        <>
          <div className="mb-5 grid gap-5 lg:grid-cols-3">
            <SettingCard
              icon="partly_cloudy_day"
              title="Hạn dữ liệu thời tiết"
              example={example(['weatherTtlMinutes'], (minutes) => (
                <>
                  Lấy lúc 08:00 thì sau <strong>{expiresAt(minutes)}</strong> phải lấy lại.
                </>
              ))}
            >
              {number('weatherTtlMinutes')}
            </SettingCard>
            <SettingCard
              icon="battery_status_good"
              title="Hạn số đo mức pin"
              example={example(['socTtlMinutes'], (minutes) => (
                <>
                  Đo lúc 08:00 thì sau <strong>{expiresAt(minutes)}</strong> phải đo lại.
                </>
              ))}
            >
              {number('socTtlMinutes')}
            </SettingCard>
            <SettingCard
              icon="battery_profile"
              title="Hạn số đo độ chai pin"
              example={example(['sohMaxAgeDays'], (days) => (
                <>
                  Đo hôm nay thì sau ngày <strong>{dayAfter(openedAt, days)}</strong> phải đo lại.
                </>
              ))}
            >
              {number('sohMaxAgeDays')}
            </SettingCard>
          </div>
          <div className="mb-5 grid gap-5 lg:grid-cols-3">
            <SettingCard
              icon="shield"
              title="Pin luôn chừa lại"
              example={example(['energyReservePercent'], (reserve) => (
                <div className="grid gap-2">
                  <BatteryBar reserve={reserve} />
                  <span>
                    Pin đầy thì được tính <strong>{operatingText('energyReservePercent', 100 - reserve)}</strong> để
                    bay, chừa lại <strong>{operatingText('energyReservePercent', reserve)}</strong>.
                  </span>
                </div>
              ))}
            >
              {number('energyReservePercent')}
            </SettingCard>
            <div className="grid lg:col-span-2">
              <SettingCard
                icon="ev_station"
                title="Giả lập sạc pin"
                example={example(['chargeRatePercentPerMinute', 'chargeTargetPercent'], (rate, target) => (
                  <>
                    Sạc từ 0% tới <strong>{operatingText('chargeTargetPercent', target)}</strong> mất khoảng{' '}
                    <strong>{Math.ceil(target / rate).toLocaleString('vi-VN')} phút</strong>.
                  </>
                ))}
              >
                <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
                  <div>
                    <p className="text-label-lg text-on-surface-variant">Mỗi phút sạc được</p>
                    {number('chargeRatePercentPerMinute')}
                  </div>
                  <div>
                    <p className="text-label-lg text-on-surface-variant">Sạc tới mức này thì dừng</p>
                    {number('chargeTargetPercent')}
                  </div>
                </div>
              </SettingCard>
            </div>
          </div>
          {state.versions.length > 0 && <History versions={state.versions} />}
        </>
      )}

      {state && edits && touched && (
        <FormActionBar status={missing ? `Còn ${missing} ô chưa nhập` : `${changes.length} thay đổi chưa lưu`}>
          <Button
            variant="outline"
            onClick={() => {
              setDraft(toOperatingDraft(saved))
              setShowErrors(false)
              setError('')
            }}
          >
            Hoàn tác
          </Button>
          <Button icon="save" onClick={review}>
            Lưu thay đổi
          </Button>
        </FormActionBar>
      )}
      {confirming && (
        <ConfirmChangesDialog
          title="Lưu thiết lập vận hành"
          changes={changes}
          busy={busy}
          onClose={() => !busy && setConfirming(false)}
          onConfirm={save}
        />
      )}
    </div>
  )
}

function History({ versions }: { versions: OperatingConfigState['versions'] }) {
  return (
    <Panel title="Lịch sử thay đổi" aside={`${versions.length} lần lưu`}>
      <div className="overflow-x-auto">
        <table className={tableClass}>
          <thead>
            <tr>
              {['Lúc', 'Người đổi', 'Đã đổi', 'Lý do'].map((label) => (
                <th key={label} className={thClass}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {versions.map((version, index) => {
              const before = versions.at(index + 1)?.values
              return (
                <tr key={version.id}>
                  <td className={`${tdClass} whitespace-nowrap`}>{formatDateTime(version.activatedAt ?? undefined)}</td>
                  <td className={tdClass}>{version.createdByName ?? '—'}</td>
                  <td className={tdClass}>
                    {before ? (
                      <ul className="grid gap-1">
                        {operatingChanges(before, version.values).map((change) => (
                          <li key={change.key}>
                            {change.label}: {change.before} → <strong>{change.after}</strong>
                          </li>
                        ))}
                      </ul>
                    ) : version.versionNo === 1 ? (
                      'Nhập lần đầu'
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={tdClass}>{version.reason ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}
