import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function AppLayout() {
  const { profile, isAdmin, logout, claimAdminRole, bootstrapError } = useAuth()
  const navigate = useNavigate()
  const [claiming, setClaiming] = useState(false)
  const [claimMsg, setClaimMsg] = useState('')

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  async function handleClaimAdmin() {
    setClaiming(true)
    setClaimMsg('')
    try {
      await claimAdminRole()
      setClaimMsg('Đã nâng quyền Admin. Menu Thành viên sẽ hiện ngay.')
    } catch (err) {
      setClaimMsg(err.message || 'Không nhận được quyền admin')
    } finally {
      setClaiming(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <Link to="/" className="brand">
            <span className="brand-mark">QT</span>
            <span>Quản lý Tickets</span>
          </Link>
          <nav className="topnav">
            <NavLink to="/" end>
              Projects
            </NavLink>
            {isAdmin && <NavLink to="/users">Thành viên</NavLink>}
          </nav>
        </div>
        <div className="topbar-actions">
          <div className="user-chip">
            <strong>{profile?.fullName || 'User'}</strong>
            <span>{profile?.role || 'member'}</span>
          </div>
          <button className="btn btn-ghost" type="button" onClick={handleLogout}>
            Đăng xuất
          </button>
        </div>
      </header>

      {!isAdmin && (
        <div className="page" style={{ marginBottom: 0 }}>
          <div className="warn-box">
            Tài khoản hiện tại chưa phải <strong>admin</strong> nên không thấy menu Thành viên.
            {bootstrapError ? ` (${bootstrapError})` : ''}
            <div className="form-actions" style={{ marginTop: '0.75rem' }}>
              <button
                className="btn btn-primary"
                type="button"
                disabled={claiming}
                onClick={handleClaimAdmin}
              >
                {claiming ? 'Đang nâng quyền...' : 'Nhận quyền Admin (user đầu tiên)'}
              </button>
            </div>
            {claimMsg && <p style={{ marginBottom: 0 }}>{claimMsg}</p>}
            <p className="muted" style={{ marginBottom: 0, marginTop: '0.5rem' }}>
              Nếu nút lỗi do permissions: vào Firebase Console → Firestore →{' '}
              <code>users</code> → document của bạn → sửa field <code>role</code> thành{' '}
              <code>admin</code> → reload trang.
            </p>
          </div>
        </div>
      )}

      <main>
        <Outlet />
      </main>
    </div>
  )
}
