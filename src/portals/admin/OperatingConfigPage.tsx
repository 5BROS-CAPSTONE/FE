import { useEffect, useState, type ReactNode } from 'react'
import Loading from '@/components/ui/Loading'
import { ApiError, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import { FormActionBar } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import PageHeading from '@/components/ui/PageHeading'
import Panel from '@/components/ui/Panel'
import { Notice } from '@/features/operations/OperationUi'
import { formatDateTime } from './adminHelpers'
import ConfirmChangesDialog from './ConfirmChangesDialog'
import { ChargeChart, FlightBattery, OperatingNumber, OperatingValue, Rolling } from './OperatingControls'
import {
  fromOperatingDraft,
  getOperatingConfig,
  operatingChanges,
  operatingErrors,
  operatingKeys,
  operatingProblem,
  saveOperatingConfig,
  toOperatingDraft,
  type OperatingConfigState,
  type OperatingDraft,
  type OperatingKey,
} from './operatingConfigApi'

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
  // Gõ sai thì báo ngay; ô còn trống thì đợi tới lúc bấm Lưu.
  const problems = operatingErrors(draft)
  const errorOf = (key: OperatingKey) => (showErrors || draft[key].trim() ? problems[key] : undefined)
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

  const isChanged = (key: OperatingKey) => !!saved && Number(draft[key]) !== saved[key]
  /** Số đang chọn, null khi chưa nhập hoặc nhập sai. */
  const chosen = (key: OperatingKey) => (problems[key] ? null : Number(draft[key]))
  const control = (name: OperatingKey, dial = false) =>
    edits ? (
      <OperatingNumber
        name={name}
        dial={dial}
        value={draft[name]}
        saved={saved?.[name]}
        error={errorOf(name)}
        onChange={(next) => {
          setDone('')
          setDraft((value) => ({ ...value, [name]: next }))
        }}
      />
    ) : (
      saved && <OperatingValue name={name} value={saved[name]} dial={dial} />
    )
  const weather = chosen('weatherTtlMinutes')
  const soc = chosen('socTtlMinutes')
  const soh = chosen('sohMaxAgeDays')
  const reserve = chosen('energyReservePercent')
  const rate = chosen('chargeRatePercentPerMinute')
  const target = chosen('chargeTargetPercent')

  return (
    <div className="ui-form-layout">
      <PageHeading
        title="Thiết lập vận hành"
        subtitle={
          edits
            ? 'Các con số an toàn dùng cho mọi chuyến bay. Kéo hoặc gõ số, rồi bấm Lưu.'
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
        <div className="settings-missing">
          <Icon name="edit_note" />
          <p>
            <strong>Chưa có con số nào.</strong> Nhập đủ {operatingKeys.length} ô rồi bấm Lưu để áp dụng lần đầu.
          </p>
          <div className="operating-progress">
            <span>
              Đã nhập {operatingKeys.length - missing}/{operatingKeys.length}
            </span>
            <progress aria-label="Số ô đã nhập" max={operatingKeys.length} value={operatingKeys.length - missing} />
          </div>
        </div>
      )}

      {/* Lưu xong thì các thẻ lần lượt sáng lên một nhịp. */}
      {state && (current || edits) && (
        <div className="op-page" data-saved={!!done || undefined}>
          <h2>Số đo dùng được bao lâu</h2>
          <div className="op-cards">
            <Card icon="partly_cloudy_day" title="Dữ liệu thời tiết" changed={isChanged('weatherTtlMinutes')}>
              {control('weatherTtlMinutes', true)}
              <p className="op-example">
                {weather === null ? (
                  'Quá hạn thì phải lấy lại.'
                ) : (
                  <>
                    Lấy lúc 08:00 thì sau <Rolling value={weather} format={expiresAt} /> phải lấy lại.
                  </>
                )}
              </p>
            </Card>
            <Card icon="battery_status_good" title="Số đo mức pin" changed={isChanged('socTtlMinutes')}>
              {control('socTtlMinutes', true)}
              <p className="op-example">
                {soc === null ? (
                  'Quá hạn thì phải đo lại.'
                ) : (
                  <>
                    Đo lúc 08:00 thì sau <Rolling value={soc} format={expiresAt} /> phải đo lại.
                  </>
                )}
              </p>
            </Card>
            <Card icon="battery_profile" title="Số đo độ chai pin" changed={isChanged('sohMaxAgeDays')}>
              {control('sohMaxAgeDays', true)}
              <p className="op-example">
                {soh === null ? (
                  'Quá hạn thì phải đo lại.'
                ) : (
                  <>
                    Đo hôm nay thì sau ngày <Rolling value={soh} format={(days) => dayAfter(openedAt, days)} /> phải đo
                    lại.
                  </>
                )}
              </p>
            </Card>
          </div>

          <h2>Pin khi bay</h2>
          <Card wide icon="shield" title="Luôn chừa lại" changed={isChanged('energyReservePercent')}>
            <div>
              {control('energyReservePercent')}
              <p className="op-example">
                {reserve === null ? (
                  'Phần pin không được dùng để bay.'
                ) : (
                  <>
                    Pin đầy thì được dùng <Rolling value={100 - reserve} format={(value) => `${value}%`} /> để bay.
                  </>
                )}
              </p>
            </div>
            <FlightBattery reserve={reserve} />
          </Card>

          <h2>Giả lập sạc pin</h2>
          <Card
            wide
            icon="ev_station"
            title="Tốc độ và mức dừng"
            changed={isChanged('chargeRatePercentPerMinute') || isChanged('chargeTargetPercent')}
          >
            <div>
              <h4>Mỗi phút sạc được</h4>
              {control('chargeRatePercentPerMinute')}
              <h4>Sạc tới mức này thì dừng</h4>
              {control('chargeTargetPercent')}
              <p className="op-example">
                {rate === null || target === null ? (
                  'Nhập cả hai ô để biết sạc mất bao lâu.'
                ) : (
                  <>
                    Sạc từ 0% mất khoảng{' '}
                    <Rolling
                      value={Math.ceil(target / rate)}
                      format={(value) => `${value.toLocaleString('vi-VN')} phút`}
                    />
                    .
                  </>
                )}
              </p>
            </div>
            <ChargeChart rate={rate} target={target} />
          </Card>
          {state.versions.length > 0 && <History versions={state.versions} />}
        </div>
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

interface CardProps {
  icon: string
  title: string
  changed: boolean
  /** Chỗ chỉnh bên trái, hình minh họa bên phải. */
  wide?: boolean
  children: ReactNode
}

function Card({ icon, title, changed, wide, children }: CardProps) {
  return (
    <section className="op-card" data-changed={changed || undefined}>
      <header>
        <Icon name={icon} size={22} />
        <h3>{title}</h3>
        {changed && <span className="settings-enter">Chưa lưu</span>}
      </header>
      <div data-wide={wide || undefined}>{children}</div>
    </section>
  )
}

const shownAtFirst = 3

/** Các lần lưu, mới nhất trước: ai, lúc nào, đổi gì và vì sao. */
function History({ versions }: { versions: OperatingConfigState['versions'] }) {
  const [all, setAll] = useState(false)
  return (
    <section>
      <h2>
        Lịch sử thay đổi <small>{versions.length} lần lưu</small>
      </h2>
      <ol className="operating-history" aria-label="Lịch sử thay đổi">
        {(all ? versions : versions.slice(0, shownAtFirst)).map((version, index) => {
          const before = versions.at(index + 1)?.values
          return (
            <li key={version.id}>
              <p>
                <strong>{version.createdByName ?? 'Không rõ ai'}</strong>
                <time dateTime={version.activatedAt ?? undefined}>
                  {formatDateTime(version.activatedAt ?? undefined)}
                </time>
              </p>
              {before ? (
                <ul>
                  {operatingChanges(before, version.values).map((change) => (
                    <li key={change.key}>
                      {change.label}: {change.before} → <strong>{change.after}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                version.versionNo === 1 && <p>Nhập lần đầu</p>
              )}
              {version.reason && <q>{version.reason}</q>}
            </li>
          )
        })}
      </ol>
      {versions.length > shownAtFirst && (
        <button type="button" className="operating-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Thu gọn' : `Xem cả ${versions.length} lần`}
        </button>
      )}
    </section>
  )
}
