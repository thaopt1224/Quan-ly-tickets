import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Modal from '../components/Modal'
import { useAuth } from '../context/AuthContext'
import { listActiveUsers } from '../services/authService'
import { createProject, listProjectsForUser } from '../services/projectService'

export default function ProjectsPage() {
  const { user, canManageProjects } = useAuth()
  const [projects, setProjects] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({
    name: '',
    key: '',
    memberIds: [],
  })

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [projectList, userList] = await Promise.all([
        listProjectsForUser(user.uid),
        listActiveUsers(),
      ])
      setProjects(projectList)
      setUsers(userList.filter((u) => u.id !== user.uid))
    } catch (err) {
      setError(err.message || 'Không tải được danh sách project')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [user.uid])

  function toggleMember(id) {
    setForm((prev) => ({
      ...prev,
      memberIds: prev.memberIds.includes(id)
        ? prev.memberIds.filter((x) => x !== id)
        : [...prev.memberIds, id],
    }))
  }

  async function handleCreate(e) {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await createProject({
        name: form.name,
        key: form.key,
        createdBy: user.uid,
        memberIds: form.memberIds,
      })
      setOpen(false)
      setForm({ name: '', key: '', memberIds: [] })
      await load()
    } catch (err) {
      setError(err.message || 'Tạo project thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Projects</h1>
          <p>Danh sách dự án bạn đang tham gia.</p>
        </div>
        {canManageProjects && (
          <button className="btn btn-primary" type="button" onClick={() => setOpen(true)}>
            + Tạo project
          </button>
        )}
      </div>

      {error && <div className="error-box" style={{ marginBottom: '1rem' }}>{error}</div>}

      {loading ? (
        <div className="empty">Đang tải projects...</div>
      ) : projects.length === 0 ? (
        <div className="panel">
          <div className="empty">
            {canManageProjects
              ? 'Chưa có project nào. Hãy tạo project đầu tiên.'
              : 'Bạn chưa được thêm vào project nào. Hãy liên hệ admin hoặc manager.'}
          </div>
        </div>
      ) : (
        <div className="grid-cards">
          {projects.map((project) => (
            <Link key={project.id} to={`/projects/${project.id}`} className="project-card">
              <span className="project-key">{project.key}</span>
              <h3>{project.name}</h3>
              <span className="muted">Ticket counter: {project.ticketCounter || 0}</span>
            </Link>
          ))}
        </div>
      )}

      {open && canManageProjects && (
        <Modal title="Tạo project mới" onClose={() => setOpen(false)}>
          <form className="form" onSubmit={handleCreate}>
            <div className="form-row">
              <label htmlFor="name">Tên project</label>
              <input
                id="name"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>
            <div className="form-row">
              <label htmlFor="key">Mã project (vd: PROJ)</label>
              <input
                id="key"
                value={form.key}
                onChange={(e) => setForm((p) => ({ ...p, key: e.target.value.toUpperCase() }))}
                maxLength={10}
                required
              />
            </div>
            <div className="form-row">
              <label>Thêm thành viên</label>
              <div className="checkbox-list">
                {users.length === 0 ? (
                  <span className="muted">Chưa có user khác trong hệ thống.</span>
                ) : (
                  users.map((u) => (
                    <label key={u.id}>
                      <input
                        type="checkbox"
                        checked={form.memberIds.includes(u.id)}
                        onChange={() => toggleMember(u.id)}
                      />
                      {u.fullName} ({u.email})
                    </label>
                  ))
                )}
              </div>
            </div>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit" disabled={submitting}>
                {submitting ? 'Đang tạo...' : 'Tạo project'}
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => setOpen(false)}>
                Huỷ
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
