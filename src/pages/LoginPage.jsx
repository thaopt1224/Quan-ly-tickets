import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { sendResetPasswordEmail } from '../services/authService'

function resetErrorMessage(err) {
  switch (err?.code) {
    case 'auth/invalid-email':
      return 'Email không hợp lệ.'
    case 'auth/missing-email':
      return 'Vui lòng nhập email.'
    case 'auth/user-not-found':
      return 'Không tìm thấy tài khoản với email này.'
    case 'auth/too-many-requests':
      return 'Bạn đã yêu cầu quá nhiều lần. Vui lòng thử lại sau ít phút.'
    case 'auth/network-request-failed':
      return 'Lỗi kết nối mạng. Vui lòng thử lại.'
    default:
      return err?.message || 'Không gửi được email đặt lại mật khẩu.'
  }
}

export default function LoginPage() {
  const { login, user, firebaseReady } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState('login') // 'login' | 'reset'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!firebaseReady) return <Navigate to="/setup" replace />
  if (user) return <Navigate to="/" replace />

  function switchMode(next) {
    setMode(next)
    setError('')
    setInfo('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login(email.trim(), password)
      navigate('/')
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleReset(e) {
    e.preventDefault()
    setError('')
    setInfo('')
    setSubmitting(true)
    try {
      await sendResetPasswordEmail(email)
      setInfo(
        `Nếu ${email.trim()} có tài khoản, một email đặt lại mật khẩu đã được gửi. ` +
          'Hãy kiểm tra hộp thư (cả mục Spam) và làm theo hướng dẫn.',
      )
    } catch (err) {
      setError(resetErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const isReset = mode === 'reset'

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="brand">
          <span className="brand-mark">QT</span>
          <span>Quản lý Tickets</span>
        </div>
        <h1>{isReset ? 'Quên mật khẩu' : 'Đăng nhập'}</h1>
        <p>
          {isReset
            ? 'Nhập email của bạn, chúng tôi sẽ gửi link để đặt lại mật khẩu.'
            : 'Đăng nhập để quản lý project và ticket của team.'}
        </p>
        <form className="form" onSubmit={isReset ? handleReset : handleSubmit}>
          {error && <div className="error-box">{error}</div>}
          {info && <div className="success-box">{info}</div>}
          <div className="form-row">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
          {!isReset && (
            <div className="form-row">
              <div className="label-row">
                <label htmlFor="password">Mật khẩu</label>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => switchMode('reset')}
                >
                  Quên mật khẩu?
                </button>
              </div>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
          )}
          <button className="btn btn-primary" type="submit" disabled={submitting}>
            {isReset
              ? submitting
                ? 'Đang gửi...'
                : 'Gửi email đặt lại mật khẩu'
              : submitting
                ? 'Đang đăng nhập...'
                : 'Đăng nhập'}
          </button>
          {isReset && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => switchMode('login')}
            >
              ← Quay lại đăng nhập
            </button>
          )}
        </form>
        {!isReset && (
          <p className="muted" style={{ marginTop: '1rem' }}>
            Được admin mời? Mở link trong email lời mời để tạo tài khoản.
          </p>
        )}
      </div>
    </div>
  )
}
