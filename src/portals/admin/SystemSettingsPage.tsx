import { useEffect, useState, type ReactNode } from 'react'
import Loading from '@/components/ui/Loading'
import { ApiError, errorMessage } from '@/auth/api'
import { useAuth } from '@/auth/authContext'
import Button from '@/components/ui/Button'
import { Field, FormActionBar } from '@/components/ui/FormFields'
import Icon from '@/components/ui/Icon'
import PageHeading from '@/components/ui/PageHeading'
import { inputClass } from '@/components/ui/inputClass'
import { Notice } from '@/features/operations/OperationUi'
import { usePublicSettings } from '@/settings/publicSettings'
import { formatDateTime } from './adminHelpers'
import ConfirmChangesDialog from './ConfirmChangesDialog'
import { LoginPreview, SettingGroup, SettingRow, SettingSlider, type NumberKey } from './SettingsControls'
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
    <PageHeading
      title="Cấu hình hệ thống"
      subtitle="Quy định chung cho mọi người dùng. Bấm Lưu là áp dụng ngay."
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
          <Loading>Đang tải cấu hình</Loading>
        )}
      </>
    )

  const change = (next: Partial<SettingsDraft>) => {
    setDone('')
    setDraft((current) => current && { ...current, ...next })
  }
  const problems = draftErrors(draft)
  const errors = showErrors ? problems : {}
  const missing = (['contactPhone', 'contactEmail'] as const).filter((key) => !draft[key].trim())
  const changes = settingChanges(saved, fromDraft(draft))

  const review = () => {
    setError('')
    setShowErrors(true)
    const first = Object.keys(problems)[0]
    if (first) document.getElementById(first)?.focus()
    else setConfirming(true)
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

  /** Ô số gõ sai thì báo ngay, và chưa hiện câu ví dụ. */
  const numberRow = (name: NumberKey, title: string, example: ReactNode) => (
    <SettingRow title={title} changed={Number(draft[name]) !== saved[name]} example={!problems[name] && example}>
      <SettingSlider name={name} draft={draft} saved={saved} error={problems[name]} onChange={change} />
    </SettingRow>
  )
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
      {missing.length > 0 && (
        <div className="settings-missing">
          <Icon name="contact_support" />
          <p>
            <strong>Chưa nhập {missing.map((key) => settingLabels[key].toLowerCase()).join(' và ')}.</strong> Khách quên
            mật khẩu sẽ không biết liên hệ ai.
          </p>
          <Button variant="outline" onClick={() => document.getElementById(missing[0])?.focus()}>
            Nhập ngay
          </Button>
        </div>
      )}
      <div className="settings-layout">
        <div>
          <SettingGroup icon="storefront" title="Thông tin đơn vị" note="Hiện ở trang đăng nhập và các cổng.">
            <div className="settings-fields">
              {textField('organizationName', 160)}
              {textField('contactPhone', 20, 'tel')}
              {textField('contactEmail', 254, 'email')}
            </div>
          </SettingGroup>

          <SettingGroup icon="lock" title="Đăng nhập và bảo mật">
            {numberRow(
              'sessionHours',
              'Đăng nhập một lần dùng được',
              <>
                Đăng nhập bây giờ thì <strong>{timeAfter(openedAt, hours)}</strong> phải đăng nhập lại.
              </>,
            )}
            {numberRow(
              'loginMaxFailures',
              'Được gõ sai mật khẩu',
              <>
                Sai <strong>{draft.loginMaxFailures} lần</strong> trong {draft.loginBlockMinutes} phút thì email đó bị
                chặn.
              </>,
            )}
            {numberRow(
              'loginBlockMinutes',
              'Chặn đăng nhập trong',
              <>
                Bị chặn lâu nhất <strong>{draft.loginBlockMinutes} phút</strong>, sau đó thử lại được.
              </>,
            )}
            {numberRow(
              'activationLinkHours',
              'Link đặt mật khẩu có hạn',
              <>
                Gửi khách bây giờ thì link hết hạn lúc <strong>{timeAfter(openedAt, linkHours)}</strong>.
              </>,
            )}
          </SettingGroup>

          <SettingGroup icon="upload_file" title="Tài liệu khách gửi">
            {numberRow(
              'pdfMaxMb',
              'File PDF tối đa',
              <>
                File PDF từ <strong>{draft.pdfMaxMb} MB</strong> trở lên sẽ bị từ chối.
              </>,
            )}
          </SettingGroup>

          <SettingGroup icon="campaign" title="Thông báo bảo trì">
            <SettingRow
              title={
                !maintenance
                  ? 'Đang tắt'
                  : saved.maintenanceEnabled
                    ? 'Đang báo cho mọi người'
                    : 'Bấm Lưu để báo cho mọi người'
              }
              changed={maintenance !== saved.maintenanceEnabled}
              example="Hiện một dòng thông báo ở mọi cổng. Hệ thống vẫn dùng được bình thường."
            >
              <button
                type="button"
                role="switch"
                aria-checked={maintenance}
                aria-label="Thông báo bảo trì"
                className="settings-switch"
                onClick={() => change({ maintenanceEnabled: !maintenance })}
              />
            </SettingRow>
            {maintenance && (
              <div className="settings-enter settings-message">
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
          </SettingGroup>
        </div>
        <LoginPreview draft={draft} />
      </div>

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
        <ConfirmChangesDialog
          title="Lưu cấu hình hệ thống"
          changes={changes}
          busy={busy}
          onClose={() => !busy && setConfirming(false)}
          onConfirm={save}
        />
      )}
    </div>
  )
}
