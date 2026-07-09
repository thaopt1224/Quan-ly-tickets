import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ROLES, labelOf } from '../lib/constants'
import { canBootstrapRegister } from '../services/authService'
import { getInviteByToken, isInviteValid } from '../services/inviteService'

const ROLE_OPTIONS = [
  { value: ROLES.MANAGER, label: 'Manager' },
  { value: ROLES.MEMBER, label: 'Member' },
  { value: ROLES.ADMIN, label: 'Admin' },
]

export default function RegisterPage() {
  const { registerBootstrap, registerWithInvite, user, firebaseReady } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const inviteToken = searchParams.get('invite') || ''

  const [mode, setMode] = useState(inviteToken ? 'invite' : 'checking')
  const [invite, setInvite] = useState(null)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function init() {
      try {
        if (inviteToken) {
          const data = await getInviteByToken(inviteToken)
          if (cancelled) return
          if (!isInviteValid(data)) {
            setMode('invalid')
            setError('Lời mời không hợp lệ, đã dùng, hoặc đã hết hạn.')
            return
          }
          setInvite(data)
          setEmail(data.email || '')
          setMode('invite')
          return
        }

        const totalAllowed = await canBootstrapRegister()
        if (cancelled) return
        setMode(totalAllowed ? 'bootstrap' : 'closed')
      } catch (err) {
        if (!cancelled) {
          setMode('closed')
          setError(err.message || 'Không kiểm tra được trạng thái đăng ký')
        }
      }
    }

    init()
    return () => {
      cancelled = true
    }
  }, [inviteToken])

  if (!firebaseReady) return <Navigate to="/setup" replace />
  if (user) return <Navigate to="/" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      if (mode === 'bootstrap') {
        await registerBootstrap({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
        })
      } else if (mode === 'invite') {
        await registerWithInvite({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          inviteToken,
        })
      } else {
        throw new Error('Không thể đăng ký')
      }
      navigate('/')
    } catch (err) {
      setError(err.message || 'Đăng ký thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  if (mode === 'checking') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="empty">Đang kiểm tra lời mời...</div>
        </div>
      </div>
    )
  }

  if (mode === 'closed' || mode === 'invalid') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="brand">
            <span className="brand-mark">QT</span>
            <span>Quản lý Tickets</span>
          </div>
          <h1>Đăng ký bị khóa</h1>
          <p>
            {mode === 'invalid'
              ? error
              : 'Hệ thống chỉ nhận thành viên được admin mời qua email.'}
          </p>
          {error && mode === 'closed' && <div className="error-box">{error}</div>}
          <p className="muted">
            Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="brand">
          <span className="brand-mark">QT</span>
          <span>Quản lý Tickets</span>
        </div>
        <h1>{mode === 'bootstrap' ? 'Tạo tài khoản Admin' : 'Nhận lời mời'}</h1>
        <p>
          {mode === 'bootstrap'
            ? 'Bạn là người dùng đầu tiên — tài khoản này sẽ có quyền cao nhất (admin).'
            : `Bạn được mời với quyền ${labelOf(ROLE_OPTIONS, invite?.role || ROLES.MEMBER)}.`}
        </p>
        <form className="form" onSubmit={handleSubmit}>
          {error && <div className="error-box">{error}</div>}
          <div className="form-row">
            <label htmlFor="fullName">Họ tên</label>
            <input
              id="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>
          <div className="form-row">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              readOnly={mode === 'invite'}
            />
          </div>
          <div className="form-row">
            <label htmlFor="password">Mật khẩu</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete="new-password"
            />
          </div>
          <button className="btn btn-primary" type="submit" disabled={submitting}>
            {submitting
              ? 'Đang tạo...'
              : mode === 'bootstrap'
                ? 'Tạo admin'
                : 'Tạo tài khoản'}
          </button>
        </form>
        <p className="muted" style={{ marginTop: '1rem' }}>
          Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
        </p>
      </div>
    </div>
  )
}
