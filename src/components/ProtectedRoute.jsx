import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute() {
  const { user, loading, firebaseReady } = useAuth()

  if (!firebaseReady) {
    return <Navigate to="/setup" replace />
  }

  if (loading) {
    return <div className="loading-screen">Đang tải phiên đăng nhập...</div>
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}
