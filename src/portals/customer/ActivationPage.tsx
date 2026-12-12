import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Icon from '@/components/ui/Icon'
import AuthScreen from '@/auth/AuthScreen'
import { errorMessage } from '@/auth/api'
import { activateAccount } from '@/auth/activationApi'
import { passwordProblem } from '@/portals/admin/accountsApi'

/** Lấy token từ phần sau dấu # rồi xoá khỏi thanh địa chỉ, để link không nằm lại trong lịch sử trình duyệt. */
function takeToken() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? ''
  if (token) window.history.replaceState(window.history.state, '', window.location.pathname)
  return token
}

// AUTH-02: khách mở link Admin gửi và tự đặt mật khẩu; Admin không biết mật khẩu này.
export default function ActivationPage() {
  const [token] = useState(takeToken)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const found = passwordProblem(password) ?? (password !== confirm ? 'Hai mật khẩu chưa khớp nhau.' : null)
    if (found) {
      setError(found)
      return
    }
    setBusy(true)
    setError('')
    try {
      await activateAccount(token, password)
      setDone(true)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  const body = done ? (
    <div className="auth-form-content">
      <p role="status" className="auth-notice">
        Đã đặt mật khẩu. Bạn có thể đăng nhập bằng email và mật khẩu vừa tạo.
      </p>
      <Link to="/dang-nhap" className="site-button auth-submit">
        <span>Đến trang đăng nhập</span>
        <Icon name="arrow_forward" size={20} />
      </Link>
    </div>
  ) : !token ? (
    <div className="auth-form-content">
      <p role="alert" className="auth-error">
        Link thiếu mã kích hoạt. Hãy mở đúng link quản trị viên gửi, hoặc nhờ họ gửi link mới.
      </p>
      <Link to="/dang-nhap" className="auth-help">
        Về trang đăng nhập
      </Link>
    </div>
  ) : (
    <div className="auth-form-content">
      <form onSubmit={submit} className="auth-form">
        <div className="auth-field">
          <label htmlFor="activation-password">Mật khẩu mới</label>
          <div className="auth-input-wrap">
            <Icon name="lock" size={19} />
            <input
              id="activation-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              disabled={busy}
              placeholder="Ít nhất 8 ký tự"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((value) => !value)}
            >
              <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={19} />
            </button>
          </div>
        </div>
        <div className="auth-field">
          <label htmlFor="activation-confirm">Nhập lại mật khẩu</label>
          <div className="auth-input-wrap">
            <Icon name="lock" size={19} />
            <input
              id="activation-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              disabled={busy}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </div>
        </div>
        <p className="auth-help">Link chỉ dùng được một lần. Đặt xong, mọi phiên đăng nhập cũ sẽ bị đăng xuất.</p>
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
        <button type="submit" className="site-button auth-submit" disabled={busy}>
          <span>{busy ? 'Đang lưu…' : 'Đặt mật khẩu'}</span>
          <Icon name={busy ? 'hourglass_top' : 'arrow_forward'} size={20} />
        </button>
      </form>
    </div>
  )

  return (
    <AuthScreen
      portal="customer"
      form={{
        pageTitle: 'Kích hoạt tài khoản',
        title: 'Đặt mật khẩu của bạn.',
        description: 'Tạo mật khẩu riêng để đăng nhập không gian khách hàng. Quản trị viên không biết mật khẩu này.',
        body,
      }}
    />
  )
}
