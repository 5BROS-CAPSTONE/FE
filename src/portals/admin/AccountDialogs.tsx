import { useState } from 'react'
import Button from '@/components/ui/Button'
import Icon from '@/components/ui/Icon'
import Modal, { InfoNote, ModalSectionLabel } from '@/components/ui/Modal'
import { Notice, inputClass, labelClass, textareaClass } from '@/features/operations/OperationUi'
import { roleLabels, type AppRole, type AuthUser } from '@/auth/model'
import {
  activationUrl,
  backendRoles,
  customerNameMaxLength,
  customerProfileProblem,
  isCustomer,
  newAccountProblem,
  passwordMinLength,
  passwordProblem,
  type AccountEdit,
  type ActivationLink,
  type CustomerProfileInput,
  type NewAccount,
} from './accountsApi'
import { roleDescriptions, roleIcons } from './roleInfo'

// Mỗi tài khoản đúng một vai trò, theo BPMN "S5 - Người dùng & Phân quyền / Phân quyền"
// (bước "Chọn 1 role"). Dùng radio để người dùng thấy ngay là chỉ chọn được một.
function RolePicker({
  name,
  selected,
  onChange,
  roles = backendRoles,
}: {
  name: string
  selected: AppRole | null
  onChange: (role: AppRole) => void
  roles?: AppRole[]
}) {
  return (
    <fieldset className="mt-4">
      <legend className={labelClass}>Vai trò</legend>
      <div className="role-picker">
        {roles.map((role) => (
          <label key={role}>
            <input
              type="radio"
              className="sr-only"
              name={name}
              aria-label={roleLabels[role]}
              checked={selected === role}
              onChange={() => onChange(role)}
            />
            <Icon name={roleIcons[role]} />
            <span>
              <strong>{roleLabels[role]}</strong>
              <small>{roleDescriptions[role]}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// Tên khách hàng hiện trên phiếu và trang trại; họ và tên là người đăng nhập (AUTH-02).
function CustomerProfileFields({
  value,
  onChange,
  nameHint,
}: {
  value: CustomerProfileInput
  onChange: (value: CustomerProfileInput) => void
  nameHint?: string
}) {
  return (
    <fieldset className="mt-4">
      <legend className={labelClass}>Hồ sơ khách hàng</legend>
      <label className="block">
        <span className={labelClass}>Tên khách hàng</span>
        <input
          className={inputClass}
          maxLength={customerNameMaxLength}
          placeholder={nameHint}
          value={value.displayName}
          onChange={(event) => onChange({ ...value, displayName: event.target.value })}
        />
      </label>
      <label className="mt-3 block">
        <span className={labelClass}>Số điện thoại</span>
        <input
          className={inputClass}
          type="tel"
          inputMode="tel"
          maxLength={20}
          placeholder="Không bắt buộc"
          value={value.phone}
          onChange={(event) => onChange({ ...value, phone: event.target.value })}
        />
      </label>
    </fieldset>
  )
}

const emptyProfile: CustomerProfileInput = { displayName: '', phone: '' }

export function CreateAccountDialog({
  busy,
  error,
  onClose,
  onSubmit,
}: {
  busy: boolean
  /** Lỗi máy chủ trả về cho lần gửi vừa rồi. */
  error?: string
  onClose: () => void
  onSubmit: (account: NewAccount) => void
}) {
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<AppRole | null>(null)
  const [profile, setProfile] = useState<CustomerProfileInput>(emptyProfile)
  const [problem, setProblem] = useState('')

  const submit = () => {
    const account: NewAccount = {
      email,
      fullName,
      password,
      roles: role ? [role] : [],
      ...(role === 'CUSTOMER' ? { password: '', customerProfile: profile } : {}),
    }
    const found = newAccountProblem(account)
    if (found) {
      setProblem(found)
      return
    }
    setProblem('')
    onSubmit(account)
  }

  return (
    <Modal
      tone="info"
      title="Cấp tài khoản"
      description={
        role === 'CUSTOMER'
          ? 'Khách nhận link kích hoạt để tự đặt mật khẩu.'
          : 'Người được cấp dùng ngay email và mật khẩu này để đăng nhập.'
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? 'Đang tạo…' : 'Cấp tài khoản'}
          </Button>
        </>
      }
    >
      {(problem || error) && <Notice tone="error">{problem || error}</Notice>}
      <label className="mt-3 block">
        <span className={labelClass}>Email</span>
        <input
          className={inputClass}
          type="email"
          autoComplete="off"
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label className="mt-3 block">
        <span className={labelClass}>Họ và tên</span>
        <input
          className={inputClass}
          maxLength={120}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
        />
      </label>
      {role !== 'CUSTOMER' && (
        <label className="mt-3 block">
          <span className={labelClass}>Mật khẩu</span>
          <input
            className={inputClass}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
      )}
      <RolePicker name="vai-tro-moi" selected={role} onChange={setRole} />
      {role === 'CUSTOMER' && (
        <CustomerProfileFields
          value={profile}
          onChange={setProfile}
          nameHint="Để trống thì dùng họ và tên, ví dụ HTX Nông nghiệp Phú Thạnh"
        />
      )}
      <div className="mt-4">
        {role === 'CUSTOMER' ? (
          <InfoNote icon="link">
            Khách hàng tự đặt mật khẩu. Tạo xong, hệ thống sinh một link kích hoạt dùng một lần để bạn gửi cho khách.
          </InfoNote>
        ) : (
          <InfoNote>
            Mật khẩu cần ít nhất {passwordMinLength} ký tự. Hãy gửi cho người dùng qua kênh riêng và nhắc họ đổi lại
            trong mục Hồ sơ.
          </InfoNote>
        )}
      </div>
    </Modal>
  )
}

export function EditAccountDialog({
  user,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  user: AuthUser
  busy: boolean
  /** Lỗi máy chủ trả về cho lần gửi vừa rồi. */
  error?: string
  onClose: () => void
  onSubmit: (edit: AccountEdit) => void
}) {
  const [email, setEmail] = useState(user.email)
  const [fullName, setFullName] = useState(user.fullName)
  const customer = isCustomer(user)
  const [profile, setProfile] = useState<CustomerProfileInput>({
    displayName: user.customerProfile?.displayName ?? '',
    phone: user.customerProfile?.phone ?? '',
  })
  const [problem, setProblem] = useState('')

  const submit = () => {
    if (customer) {
      const found = customerProfileProblem(profile, true)
      if (found) {
        setProblem(found)
        return
      }
    }
    setProblem('')
    onSubmit({ email, fullName, status: user.status, ...(customer ? { customerProfile: profile } : {}) })
  }

  return (
    <Modal
      tone="info"
      title="Sửa tài khoản"
      description={user.email}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </>
      }
    >
      {(problem || error) && <Notice tone="error">{problem || error}</Notice>}
      <label className="mt-3 block">
        <span className={labelClass}>Email</span>
        <input
          className={inputClass}
          type="email"
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label className="mt-3 block">
        <span className={labelClass}>Họ và tên</span>
        <input
          className={inputClass}
          maxLength={120}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
        />
      </label>
      {customer && <CustomerProfileFields value={profile} onChange={setProfile} />}
      <div className="mt-4">
        <InfoNote icon="lock">Muốn khóa hoặc mở khóa tài khoản, dùng nút Khóa bên ngoài và ghi lý do.</InfoNote>
      </div>
    </Modal>
  )
}

export function RolesDialog({
  user,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  user: AuthUser
  busy: boolean
  /** Lỗi máy chủ trả về cho lần gửi vừa rồi. */
  error?: string
  onClose: () => void
  onSubmit: (roles: AppRole[]) => void
}) {
  const customer = isCustomer(user)
  const [role, setRole] = useState<AppRole | null>(user.roles[0] ?? null)
  const [problem, setProblem] = useState('')

  const submit = () => {
    if (!role) {
      setProblem('Chọn một vai trò.')
      return
    }
    setProblem('')
    onSubmit([role])
  }

  return (
    <Modal
      tone="info"
      title="Vai trò"
      description={user.fullName}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          {!customer && (
            <Button onClick={submit} disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu vai trò'}
            </Button>
          )}
        </>
      }
    >
      {(problem || error) && <Notice tone="error">{problem || error}</Notice>}
      {customer ? (
        <InfoNote icon="lock">
          Tài khoản khách hàng không đổi sang vai trò nhân viên được, vì phiếu và trang trại của khách gắn với tài khoản
          này. Cần tài khoản nhân viên thì cấp tài khoản mới.
        </InfoNote>
      ) : (
        <>
          <ModalSectionLabel>Thay vai trò hiện tại</ModalSectionLabel>
          <RolePicker
            name="vai-tro-thay-the"
            selected={role}
            onChange={setRole}
            roles={backendRoles.filter((item) => item !== 'CUSTOMER')}
          />
        </>
      )}
    </Modal>
  )
}

// AUTH-02: link dùng một lần để khách tự đặt mật khẩu. Admin gửi link, không biết mật khẩu khách đặt.
export function ActivationLinkDialog({
  user,
  link,
  onClose,
}: {
  user: AuthUser
  link: ActivationLink
  onClose: () => void
}) {
  const url = activationUrl(link.token)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <Modal
      tone="info"
      title="Link kích hoạt cho khách hàng"
      description={user.customerProfile?.displayName ?? user.fullName}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Đóng
          </Button>
          <Button onClick={copy}>{copied ? 'Đã sao chép' : 'Sao chép link'}</Button>
        </>
      }
    >
      <label className="block">
        <span className={labelClass}>Link gửi cho {user.email}</span>
        <input className={inputClass} readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
      </label>
      <div className="mt-4">
        <InfoNote icon="schedule">
          Gửi link này cho khách qua Zalo, SMS hoặc email. Link chỉ dùng một lần và hết hạn lúc{' '}
          {new Date(link.expiresAt).toLocaleString('vi-VN')}. Đóng hộp thoại này thì không xem lại được; cần thì tạo
          link mới, link cũ sẽ hết hiệu lực.
        </InfoNote>
      </div>
    </Modal>
  )
}

export function PasswordDialog({
  user,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  user: AuthUser
  busy: boolean
  /** Lỗi máy chủ trả về cho lần gửi vừa rồi. */
  error?: string
  onClose: () => void
  onSubmit: (password: string) => void
}) {
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState('')

  const submit = () => {
    const found = passwordProblem(password)
    if (found) {
      setProblem(found)
      return
    }
    setProblem('')
    onSubmit(password)
  }

  return (
    <Modal
      tone="warning"
      title="Đặt lại mật khẩu"
      description={user.email}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button variant="danger" onClick={submit} disabled={busy}>
            {busy ? 'Đang đặt lại…' : 'Đặt lại'}
          </Button>
        </>
      }
    >
      {(problem || error) && <Notice tone="error">{problem || error}</Notice>}
      <label className="mt-3 block">
        <span className={labelClass}>Mật khẩu mới</span>
        <input
          className={inputClass}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <div className="mt-4">
        <InfoNote icon="warning">
          Mọi phiên đăng nhập của tài khoản này sẽ bị thu hồi. Người dùng phải đăng nhập lại bằng mật khẩu mới.
        </InfoNote>
      </div>
    </Modal>
  )
}

export function LockAccountDialog({
  user,
  busy,
  error,
  onClose,
  onConfirm,
}: {
  user: AuthUser
  busy: boolean
  /** Lỗi máy chủ trả về cho lần gửi vừa rồi. */
  error?: string
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const locking = user.status === 'ACTIVE'
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState('')
  const submit = () => {
    if (locking && !reason.trim()) return setProblem('Nhập lý do khóa tài khoản.')
    onConfirm(reason)
  }
  return (
    <Modal
      tone={locking ? 'warning' : 'info'}
      title={locking ? `Khóa ${user.email}?` : `Mở khóa ${user.email}?`}
      description={
        locking
          ? 'Người này bị đăng xuất và không đăng nhập được nữa. Dữ liệu của tài khoản vẫn giữ nguyên.'
          : 'Người này đăng nhập lại được bằng mật khẩu hiện có.'
      }
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Huỷ
          </Button>
          <Button variant={locking ? 'danger' : 'primary'} disabled={busy} onClick={submit}>
            {locking ? 'Khóa tài khoản' : 'Mở khóa'}
          </Button>
        </>
      }
    >
      {(problem || error) && <Notice tone="error">{problem || error}</Notice>}
      <label className="block">
        <span className={labelClass}>{locking ? 'Lý do khóa' : 'Lý do mở khóa (không bắt buộc)'}</span>
        <textarea
          className={textareaClass}
          maxLength={500}
          required={locking}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
    </Modal>
  )
}
