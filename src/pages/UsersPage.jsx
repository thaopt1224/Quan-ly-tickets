import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ROLES, labelOf } from '../lib/constants'
import {
  listAllUsers,
  setUserActive,
  updateUserRole,
} from '../services/authService'
import {
  buildInviteMailto,
  buildInviteUrl,
  createInvite,
  listInvites,
  revokeInvite,
} from '../services/inviteService'

const INVITE_ROLES = [
  { value: ROLES.MEMBER, label: 'Member' },
  { value: ROLES.MANAGER, label: 'Manager' },
]

const ALL_ROLES = [
  { value: ROLES.ADMIN, label: 'Admin' },
  { value: ROLES.MANAGER, label: 'Manager' },
  { value: ROLES.MEMBER, label: 'Member' },
]

function formatDate(value) {
  if (!value?.toDate) return '—'
  return value.toDate().toLocaleString('vi-VN')
}

export default function UsersPage() {
  const { user, profile, isAdmin } = useAuth()
  const [users, setUsers] = useState([])
  const [invites, setInvites] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({ email: '', role: ROLES.MEMBER })
  const [lastInvite, setLastInvite] = useState(null)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [userList, inviteList] = await Promise.all([listAllUsers(), listInvites()])
      setUsers(userList)
      setInvites(inviteList)
    } catch (err) {
      setError(err.message || 'Không tải được danh sách user')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isAdmin) load()
  }, [isAdmin])

  if (!isAdmin) {
    return <Navigate to="/" replace />
  }

  async function handleInvite(e) {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    setSuccess('')
    setLastInvite(null)
    try {
      const invite = await createInvite({
        email: form.email,
        role: form.role,
        invitedBy: user.uid,
        inviterName: profile?.fullName || profile?.email || 'Admin',
      })
      setLastInvite(invite)
      setSuccess(`Đã tạo lời mời cho ${invite.email}`)
      setForm({ email: '', role: ROLES.MEMBER })
      await load()
    } catch (err) {
      setError(err.message || 'Mời thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCopy(url) {
    try {
      await navigator.clipboard.writeText(url)
      setSuccess('Đã copy link mời')
    } catch {
      setError('Không copy được. Hãy copy thủ công từ ô link.')
    }
  }

  async function handleRevoke(token) {
    if (!window.confirm('Thu hồi lời mời này?')) return
    try {
      await revokeInvite(token)
      setSuccess('Đã thu hồi lời mời')
      await load()
    } catch (err) {
      setError(err.message || 'Thu hồi thất bại')
    }
  }

  async function handleRoleChange(userId, role) {
    if (userId === user.uid && role !== ROLES.ADMIN) {
      setError('Không thể tự hạ quyền admin của chính bạn')
      return
    }
    try {
      await updateUserRole(userId, role)
      setSuccess('Đã cập nhật quyền')
      await load()
    } catch (err) {
      setError(err.message || 'Cập nhật quyền thất bại')
    }
  }

  async function handleToggleActive(target) {
    if (target.id === user.uid) {
      setError('Không thể vô hiệu hoá chính bạn')
      return
    }
    try {
      await setUserActive(target.id, !target.isActive)
      setSuccess(target.isActive ? 'Đã vô hiệu hoá user' : 'Đã kích hoạt lại user')
      await load()
    } catch (err) {
      setError(err.message || 'Cập nhật trạng thái thất bại')
    }
  }

  const pendingInvites = invites.filter((i) => i.status === 'pending')

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Quản lý thành viên</h1>
          <p>Mời user mới qua email. Chỉ admin mới truy cập trang này.</p>
        </div>
      </div>

      {error && <div className="error-box" style={{ marginBottom: '1rem' }}>{error}</div>}
      {success && <div className="success-box" style={{ marginBottom: '1rem' }}>{success}</div>}

      <div className="split">
        <div className="stack">
          <div className="panel panel-body">
            <h3 style={{ marginTop: 0 }}>Mời thành viên mới</h3>
            <p className="muted" style={{ marginTop: 0 }}>
              Hệ thống tạo link mời. Bạn gửi link đó qua email (mailto) hoặc copy gửi tay.
              Firebase free không gửi email tự động — dùng nút “Mở email” để soạn sẵn.
            </p>
            <form className="form" onSubmit={handleInvite}>
              <div className="meta-grid">
                <div className="form-row">
                  <label htmlFor="inviteEmail">Email</label>
                  <input
                    id="inviteEmail"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    required
                    placeholder="name@company.com"
                  />
                </div>
                <div className="form-row">
                  <label htmlFor="inviteRole">Quyền</label>
                  <select
                    id="inviteRole"
                    value={form.role}
                    onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                  >
                    {INVITE_ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button className="btn btn-primary" type="submit" disabled={submitting}>
                {submitting ? 'Đang tạo...' : 'Tạo lời mời'}
              </button>
            </form>

            {lastInvite && (
              <div className="invite-result">
                <strong>Link mời cho {lastInvite.email}</strong>
                <input readOnly value={lastInvite.inviteUrl} onFocus={(e) => e.target.select()} />
                <div className="form-actions">
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => handleCopy(lastInvite.inviteUrl)}
                  >
                    Copy link
                  </button>
                  <a className="btn btn-ghost" href={lastInvite.mailtoUrl}>
                    Mở email
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-body" style={{ paddingBottom: 0 }}>
              <h3 style={{ margin: 0 }}>Lời mời đang chờ ({pendingInvites.length})</h3>
            </div>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Quyền</th>
                    <th>Hết hạn</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={4}><div className="empty">Đang tải...</div></td>
                    </tr>
                  ) : pendingInvites.length === 0 ? (
                    <tr>
                      <td colSpan={4}><div className="empty">Không có lời mời pending.</div></td>
                    </tr>
                  ) : (
                    pendingInvites.map((invite) => {
                      const url = buildInviteUrl(invite.token)
                      const mailto = buildInviteMailto(
                        invite.email,
                        invite.token,
                        profile?.fullName,
                      )
                      return (
                        <tr key={invite.id}>
                          <td>{invite.email}</td>
                          <td>{labelOf(ALL_ROLES, invite.role)}</td>
                          <td>{formatDate(invite.expiresAt)}</td>
                          <td>
                            <div className="form-actions">
                              <button
                                className="btn btn-ghost"
                                type="button"
                                onClick={() => handleCopy(url)}
                              >
                                Copy
                              </button>
                              <a className="btn btn-ghost" href={mailto}>
                                Email
                              </a>
                              <button
                                className="btn btn-danger"
                                type="button"
                                onClick={() => handleRevoke(invite.token)}
                              >
                                Thu hồi
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-body" style={{ paddingBottom: 0 }}>
            <h3 style={{ margin: 0 }}>Thành viên ({users.length})</h3>
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Quyền</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={3}><div className="empty">Đang tải...</div></td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.fullName}</strong>
                        <div className="muted" style={{ fontSize: '0.82rem' }}>
                          {u.email}
                          {u.id === user.uid ? ' · bạn' : ''}
                        </div>
                      </td>
                      <td>
                        <select
                          value={u.role}
                          disabled={u.id === user.uid}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        >
                          {ALL_ROLES.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <div className="form-actions">
                          <span className={`badge ${u.isActive ? 'status-done' : 'status-closed'}`}>
                            {u.isActive ? 'Active' : 'Disabled'}
                          </span>
                          {u.id !== user.uid && (
                            <button
                              className="btn btn-ghost"
                              type="button"
                              onClick={() => handleToggleActive(u)}
                            >
                              {u.isActive ? 'Vô hiệu' : 'Kích hoạt'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
