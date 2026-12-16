import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function AppLayout() {
  const { profile, isAdmin, logout, bootstrapError } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/login')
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

      {bootstrapError && (
        <div className="page" style={{ marginBottom: 0 }}>
          <div className="error-box">
            Không tải được hồ sơ tài khoản: {bootstrapError}. Hãy thử tải lại trang
            hoặc liên hệ admin.
          </div>
        </div>
      )}

      <main>
        <Outlet />
      </main>
    </div>
  )
}
