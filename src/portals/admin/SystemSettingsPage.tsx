import { useEffect, useState } from 'react'
import { ApiError, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import { Field, FormActionBar } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import { inputClass } from '@/components/ui/inputClass'
import Modal from '@/components/ui/Modal'
import { Notice, PageIntro, tdClass, thClass } from '@/features/operations/OperationUi'
import { usePublicSettings } from '@/settings/publicSettings'
import { formatDateTime } from './adminHelpers'
import { LockSteps, LoginPreview, SettingCard, SettingSlider, type NumberKey } from './SettingsControls'
import {
  draftErrors,
  fromDraft,
  getSystemSettings,
  settingChanges,
  settingLabels,
  toDraft,
  updateSystemSettings,
  type SettingsDraft,
  type SystemSettings,
} from './systemSettingsApi'

type TextKey = 'organizationName' | 'contactPhone' | 'contactEmail'

/** "21:30 hôm nay", "09:30 ngày mai" hoặc "09:30 ngày 26/12". */
function timeAfter(from: number, hours: number) {
  const at = new Date(from + hours * 3_600_000)
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(from).setHours(0, 0, 0, 0)) / 86_400_000)
  const time = at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  const day =
    days === 0
      ? 'hôm nay'
      : days === 1
        ? 'ngày mai'
        : `ngày ${String(at.getDate()).padStart(2, '0')}/${String(at.getMonth() + 1).padStart(2, '0')}`
  return `${time} ${day}`
}

export default function SystemSettingsPage() {
  const { session, expire } = useAuth()
  const { refresh } = usePublicSettings()
  const [saved, setSaved] = useState<SystemSettings | null>(null)
  const [draft, setDraft] = useState<SettingsDraft | null>(null)
  const [openedAt] = useState(() => Date.now())
  const [reload, setReload] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const mode = session?.mode ?? 'demo'
  const token = session?.accessToken

  useEffect(() => {
    let active = true
    getSystemSettings(mode, token).then(
      (next) => {
        if (!active) return
        setSaved(next)
        setDraft(toDraft(next))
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

  const heading = (
    <PageIntro
      title="Cấu hình hệ thống"
      description="Kéo để chỉnh, xem kết quả ngay bên dưới. Bấm Lưu là áp dụng cho cả hệ thống."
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
  )

  if (!saved || !draft)
    return (
      <>
        {heading}
        {error ? (
          <Notice tone="error" alert>
            {error}
          </Notice>
        ) : (
          <p role="status">Đang tải cấu hình…</p>
        )}
      </>
    )

  const change = (next: Partial<SettingsDraft>) => {
    setDone('')
    setDraft({ ...draft, ...next })
  }
  const errors = showErrors ? draftErrors(draft) : {}
  const changes = settingChanges(saved, fromDraft(draft))

  const review = () => {
    setError('')
    setShowErrors(true)
    if (!Object.keys(draftErrors(draft)).length) setConfirming(true)
  }

  const save = async (reason: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const actor = session?.user.fullName ?? 'Quản trị viên'
      const next = await updateSystemSettings(mode, token, actor, fromDraft(draft), reason, saved.version)
      setSaved(next)
      setDraft(toDraft(next))
      setShowErrors(false)
      setDone('Đã lưu cấu hình. Thay đổi có hiệu lực ngay.')
      refresh()
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) expire()
      else setError(errorMessage(failure))
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  const textField = (key: TextKey, maxLength: number, type = 'text') => (
    <Field label={settingLabels[key]} htmlFor={key} required={key === 'organizationName'} error={errors[key]}>
      <input
        id={key}
        type={type}
        className={inputClass(errors[key])}
        maxLength={maxLength}
        value={draft[key]}
        placeholder={key === 'organizationName' ? undefined : 'Chưa nhập'}
        onChange={(event) => change({ [key]: event.target.value })}
      />
    </Field>
  )

  const number = (name: NumberKey) => <SettingSlider name={name} draft={draft} saved={saved} onChange={change} />
  const hours = Number(draft.sessionHours)
  const linkHours = Number(draft.activationLinkHours)
  const maintenance = draft.maintenanceEnabled

  return (
    <div className="ui-form-layout">
      {heading}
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
      <section
        className={`mb-5 rounded-xl border p-5 transition-colors ${
          maintenance
            ? 'border-warning-outline bg-warning-container text-on-warning-container'
            : 'border-outline-variant bg-success-container text-on-success-container'
        }`}
      >
        <div className="flex items-center gap-4">
          <Icon name={maintenance ? 'construction' : 'check_circle'} size={32} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 className="text-title-lg">
              {!maintenance
                ? 'Hệ thống hoạt động bình thường'
                : saved.maintenanceEnabled
                  ? 'Đang báo bảo trì'
                  : 'Bấm Lưu để báo bảo trì'}
            </h2>
            <p className="text-body-sm">
              {maintenance
                ? 'Mọi người sẽ thấy thông báo bên dưới. Hệ thống vẫn dùng được.'
                : 'Sắp nâng cấp? Bật công tắc để báo trước cho mọi người.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={maintenance}
            aria-label="Thông báo bảo trì"
            className="settings-switch"
            onClick={() => change({ maintenanceEnabled: !maintenance })}
          />
        </div>
        {maintenance && (
          <div className="settings-enter mt-4">
            <Field
              label={settingLabels.maintenanceMessage}
              htmlFor="maintenanceMessage"
              required
              error={errors.maintenanceMessage}
            >
              <input
                id="maintenanceMessage"
                maxLength={300}
                className={inputClass(errors.maintenanceMessage)}
                placeholder="Ví dụ: Hệ thống bảo trì từ 22:00 đến 23:00 tối nay."
                value={draft.maintenanceMessage}
                onChange={(event) => change({ maintenanceMessage: event.target.value })}
              />
            </Field>
          </div>
        )}
      </section>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <SettingCard
          icon="storefront"
          title="Thông tin đơn vị"
          example="Khách quên mật khẩu sẽ gọi hoặc gửi email theo thông tin này."
        >
          <div className="grid gap-4">
            {textField('organizationName', 160)}
            {textField('contactPhone', 20, 'tel')}
            {textField('contactEmail', 254, 'email')}
          </div>
        </SettingCard>
        <LoginPreview draft={draft} />
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <SettingCard
          icon="schedule"
          title="Đăng nhập một lần dùng được"
          example={
            <>
              Đăng nhập bây giờ thì <strong>{timeAfter(openedAt, hours)}</strong> phải đăng nhập lại.
            </>
          }
        >
          {number('sessionHours')}
        </SettingCard>
        <SettingCard
          icon="link"
          title="Link đặt mật khẩu có hạn"
          example={
            <>
              Gửi khách bây giờ thì link hết hạn lúc <strong>{timeAfter(openedAt, linkHours)}</strong>.
            </>
          }
        >
          {number('activationLinkHours')}
        </SettingCard>
        <SettingCard
          icon="picture_as_pdf"
          title="File PDF tối đa"
          example={
            <>
              Khách gửi file từ <strong>{draft.pdfMaxMb} MB</strong> trở lên sẽ bị từ chối.
            </>
          }
        >
          {number('pdfMaxMb')}
        </SettingCard>
      </div>

      <SettingCard
        icon="lock"
        title="Chặn khi gõ sai mật khẩu"
        example={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              Sai <strong>{draft.loginMaxFailures} lần</strong> trong <strong>{draft.loginBlockMinutes} phút</strong>{' '}
              thì email đó bị chặn, lâu nhất {draft.loginBlockMinutes} phút.
            </span>
            <LockSteps failures={Number(draft.loginMaxFailures)} minutes={Number(draft.loginBlockMinutes)} />
          </div>
        }
      >
        <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
          <div>
            <p className="text-label-lg text-on-surface-variant">Được gõ sai</p>
            {number('loginMaxFailures')}
          </div>
          <div>
            <p className="text-label-lg text-on-surface-variant">Chặn trong</p>
            {number('loginBlockMinutes')}
          </div>
        </div>
      </SettingCard>

      <p className="mt-4 text-body-sm text-on-surface-variant">
        {saved.updatedByName
          ? `Sửa lần cuối: ${saved.updatedByName}, ${formatDateTime(saved.updatedAt)}.`
          : 'Chưa ai sửa, đang dùng giá trị ban đầu.'}{' '}
        Người đang đăng nhập và link đã gửi vẫn theo thời hạn cũ.
      </p>

      {changes.length > 0 && (
        <FormActionBar status={`${changes.length} thay đổi chưa lưu`}>
          <Button
            variant="outline"
            onClick={() => {
              setDraft(toDraft(saved))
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
        <ConfirmDialog changes={changes} busy={busy} onClose={() => !busy && setConfirming(false)} onConfirm={save} />
      )}
    </div>
  )
}

function ConfirmDialog({
  changes,
  busy,
  onClose,
  onConfirm,
}: {
  changes: ReturnType<typeof settingChanges>
  busy: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState('')
  return (
    <Modal
      tone="info"
      title="Lưu cấu hình hệ thống"
      description="Có hiệu lực ngay sau khi lưu và được ghi vào nhật ký thao tác."
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Huỷ
          </Button>
          <Button
            disabled={busy}
            onClick={() => (reason.trim() ? onConfirm(reason) : setProblem('Nhập lý do thay đổi.'))}
          >
            {busy ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </>
      }
    >
      <table className="mb-4 w-full text-left text-sm">
        <thead>
          <tr>
            <th className={thClass}>Thiết lập</th>
            <th className={thClass}>Hiện tại</th>
            <th className={thClass}>Đổi thành</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <tr key={change.key}>
              <td className={tdClass}>{change.label}</td>
              <td className={`${tdClass} break-words`}>{change.before}</td>
              <td className={`${tdClass} break-words font-semibold text-primary`}>{change.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Field label="Lý do thay đổi" htmlFor="settings-reason" required error={problem}>
        <input
          id="settings-reason"
          className={inputClass(problem)}
          maxLength={300}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value)
            setProblem('')
          }}
        />
      </Field>
    </Modal>
  )
}
