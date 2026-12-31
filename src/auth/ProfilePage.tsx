import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from './authContext'
import { apiRequest, errorMessage } from './api'
import { roleLabels, loginPath, type AuthSession, type AuthUser } from './model'
import { LabeledValue, Panel, inputClass, labelClass, Notice, PageIntro } from '@/features/operations/OperationUi'
import Button from '@/components/ui/Button'
import { useConsent } from '@/hooks/useConsent'
import SupportContact from '@/settings/SupportContact'

/** Cùng luật với PhoneNumber bên BE. */
const phonePattern = /^\+?[0-9][0-9 .-]{6,18}[0-9]$/

/** Người dùng tự sửa họ tên; khách hàng sửa thêm tên khách hàng và số điện thoại (AUTH-06). */
function ProfileForm({ session, onClose }: { session: AuthSession; onClose: (message?: string) => void }) {
  const { updateUser } = useAuth()
  const profile = session.user.customerProfile
  const [fullName, setFullName] = useState(session.user.fullName)
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { ask, popup } = useConsent()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!fullName.trim()) return setError('Vui lòng nhập họ và tên.')
    if (profile && !displayName.trim()) return setError('Vui lòng nhập tên khách hàng.')
    if (profile && phone.trim() && !phonePattern.test(phone.trim())) return setError('Số điện thoại chưa đúng.')
    // Chỉ hỏi khách hàng; nhân viên sửa họ tên của mình thì lưu luôn.
    ask(
      profile && {
        items: [
          `Họ và tên: ${fullName.trim()}`,
          `Tên khách hàng: ${displayName.trim()}`,
          ...(phone.trim() ? [`Số điện thoại: ${phone.trim()}`] : []),
        ],
        kinds: ['FULL_NAME', 'DISPLAY_NAME', ...(phone.trim() ? (['PHONE'] as const) : [])],
        purpose: 'Liên hệ với bạn và xử lý các phiếu của bạn',
        viewers: 'Bạn, nhân viên đội vận hành và quản trị viên',
        confirm: 'Đồng ý và lưu',
      },
      () => void save(),
    )
  }
  const save = async () => {
    setBusy(true)
    setError('')
    try {
      updateUser(
        await apiRequest<AuthUser>('/auth/me', session.accessToken, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: fullName.trim(),
            ...(profile ? { customerProfile: { displayName: displayName.trim(), phone: phone.trim() } } : {}),
          }),
        }),
      )
      onClose('Đã lưu hồ sơ.')
    } catch (failure) {
      setError(errorMessage(failure))
      setBusy(false)
    }
  }
  const fields = [
    { id: 'profile-full-name', label: 'Họ và tên', value: fullName, setter: setFullName, max: 120 },
    ...(profile
      ? [
          { id: 'profile-display-name', label: 'Tên khách hàng', value: displayName, setter: setDisplayName, max: 160 },
          { id: 'profile-phone', label: 'Số điện thoại', value: phone, setter: setPhone, max: 20 },
        ]
      : []),
  ]
  return (
    <>
      <form className="space-y-4 p-5" onSubmit={submit}>
        {fields.map((field) => (
          <div key={field.id}>
            <label htmlFor={field.id} className={labelClass}>
              {field.label}
            </label>
            <input
              id={field.id}
              className={inputClass}
              maxLength={field.max}
              disabled={busy}
              value={field.value}
              onChange={(event) => field.setter(event.target.value)}
            />
          </div>
        ))}
        <p className="text-xs text-on-surface-variant">Muốn đổi email hoặc vai trò, vui lòng liên hệ quản trị viên.</p>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => onClose()}>
            Hủy
          </Button>
        </div>
      </form>
      {popup}
    </>
  )
}

export default function ProfilePage() {
  const { session, expire } = useAuth()
  const navigate = useNavigate()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState('')
  if (!session) return null
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || session.mode !== 'api') return
    if (newPassword !== confirmation) return setError('Xác nhận mật khẩu chưa khớp.')
    if (newPassword.length < 8 || new TextEncoder().encode(newPassword).length > 72)
      return setError('Mật khẩu mới cần ít nhất 8 ký tự và tối đa 72 byte UTF-8.')
    setBusy(true)
    setError('')
    try {
      await apiRequest('/auth/password', session.accessToken, {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      expire('Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.')
      navigate(loginPath(session.portal), { replace: true })
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageIntro
        title="Hồ sơ của tôi"
        description="Thông tin tài khoản và bảo mật đăng nhập."
        scene={session.portal === 'customer' ? 'profile' : undefined}
      />
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Thông tin cá nhân">
          {editing ? (
            <ProfileForm
              session={session}
              onClose={(message = '') => {
                setEditing(false)
                setSaved(message)
              }}
            />
          ) : (
            <>
              <dl className="grid gap-6 p-5 sm:grid-cols-2">
                <LabeledValue label="Họ và tên" value={session.user.fullName} />
                <LabeledValue label="Email" value={session.user.email} />
                <LabeledValue
                  label="Vai trò"
                  value={session.user.roles.map((role) => roleLabels[role] ?? role).join(', ')}
                />
                <LabeledValue label="Trạng thái" value="Đang hoạt động" />
                {session.user.customerProfile && (
                  <>
                    <LabeledValue label="Tên khách hàng" value={session.user.customerProfile.displayName} />
                    <LabeledValue label="Số điện thoại" value={session.user.customerProfile.phone || 'Chưa có'} />
                  </>
                )}
              </dl>
              <div className="flex items-center gap-3 px-5 pb-5">
                <Button
                  variant="outline"
                  disabled={session.mode === 'demo'}
                  onClick={() => {
                    setSaved('')
                    setEditing(true)
                  }}
                >
                  Sửa hồ sơ
                </Button>
                {saved && (
                  <span role="status" className="text-sm text-on-surface-variant">
                    {saved}
                  </span>
                )}
              </div>
            </>
          )}
        </Panel>
        <Panel title="Đổi mật khẩu">
          <form className="space-y-4 p-5" onSubmit={submit}>
            {session.mode === 'demo' && (
              <Notice>
                Đổi mật khẩu khả dụng khi kết nối API. Tài khoản demo dùng mật khẩu mẫu trên trang đăng nhập.
              </Notice>
            )}
            {[
              {
                id: 'current-password',
                label: 'Mật khẩu hiện tại',
                value: currentPassword,
                setter: setCurrentPassword,
                autoComplete: 'current-password',
              },
              {
                id: 'new-password',
                label: 'Mật khẩu mới',
                value: newPassword,
                setter: setNewPassword,
                autoComplete: 'new-password',
              },
              {
                id: 'confirm-password',
                label: 'Xác nhận mật khẩu mới',
                value: confirmation,
                setter: setConfirmation,
                autoComplete: 'new-password',
              },
            ].map((field) => (
              <div key={field.id}>
                <label htmlFor={field.id} className={labelClass}>
                  {field.label}
                </label>
                <input
                  id={field.id}
                  type="password"
                  autoComplete={field.autoComplete}
                  className={inputClass}
                  required
                  disabled={busy || session.mode === 'demo'}
                  value={field.value}
                  onChange={(event) => field.setter(event.target.value)}
                />
              </div>
            ))}
            {error && (
              <p role="alert" className="text-sm text-error">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy || session.mode === 'demo'}>
              {busy ? 'Đang lưu…' : 'Cập nhật mật khẩu'}
            </Button>
            <p className="text-xs text-on-surface-variant">
              Đổi mật khẩu thành công sẽ đăng xuất mọi phiên của tài khoản.
            </p>
          </form>
        </Panel>
      </div>
      <SupportContact className="mt-4 text-sm text-on-surface-variant" />
    </>
  )
}
