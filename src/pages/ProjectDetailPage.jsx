import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Modal from '../components/Modal'
import DescriptionField from '../components/DescriptionField'
import TicketComments from '../components/TicketComments'
import {
  TICKET_PRIORITY,
  TICKET_STATUS,
  TICKET_TYPES,
  SPRINT_STATUS,
  TAG_COLORS,
  labelOf,
} from '../lib/constants'
import { useAuth } from '../context/AuthContext'
import { listActiveUsers } from '../services/authService'
import {
  addProjectMember,
  getProject,
  listProjectMembers,
  removeProjectMember,
} from '../services/projectService'
import { createSprint, listSprints } from '../services/sprintService'
import { createTag, listTags } from '../services/tagService'
import { createTicket, deleteTicket, listTickets, updateTicket } from '../services/ticketService'

const emptyTicketForm = {
  title: '',
  description: '',
  status: 'todo',
  priority: 'medium',
  ticketType: 'task',
  sprintId: '',
  assigneeIds: [],
  tagIds: [],
  startDate: '',
  dueDate: '',
  estimatedHours: '',
}

// Cột có thể sắp xếp; firstDir = chiều khi bấm lần đầu (chiều hữu ích nhất của cột đó)
const SORT_COLUMNS = {
  ticket: { label: 'Ticket', firstDir: 'desc' }, // mới nhất trước
  status: { label: 'Status', firstDir: 'asc' }, // theo quy trình To Do → Closed
  priority: { label: 'Priority', firstDir: 'desc' }, // Khẩn cấp trước
  tags: { label: 'Tags', firstDir: 'asc' }, // A → Z
}

const STATUS_ORDER = Object.fromEntries(TICKET_STATUS.map((s, i) => [s.value, i]))
const PRIORITY_ORDER = Object.fromEntries(TICKET_PRIORITY.map((p, i) => [p.value, i]))

function sortTickets(list, { key, dir }, tagsById) {
  const sign = dir === 'asc' ? 1 : -1
  const byNumberDesc = (a, b) => (b.ticketNumber || 0) - (a.ticketNumber || 0)
  const tagLabel = (t) =>
    (t.tagIds || [])
      .map((id) => tagsById[id]?.name)
      .filter(Boolean)
      .sort((x, y) => x.localeCompare(y, 'vi'))
      .join(', ')

  return [...list].sort((a, b) => {
    let diff = 0
    if (key === 'ticket') {
      diff = (a.ticketNumber || 0) - (b.ticketNumber || 0)
    } else if (key === 'status') {
      diff = (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99)
    } else if (key === 'priority') {
      diff = (PRIORITY_ORDER[a.priority] ?? -1) - (PRIORITY_ORDER[b.priority] ?? -1)
    } else if (key === 'tags') {
      const ta = tagLabel(a)
      const tb = tagLabel(b)
      // Ticket không có tag luôn nằm cuối, bất kể chiều sắp xếp
      if (!ta || !tb) return ta === tb ? byNumberDesc(a, b) : ta ? -1 : 1
      diff = ta.localeCompare(tb, 'vi')
    }
    return diff * sign || byNumberDesc(a, b)
  })
}

function SortHeader({ column, sort, onSort }) {
  const active = sort.key === column
  const arrow = active ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'
  return (
    <th aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        className={active ? 'sort-btn active' : 'sort-btn'}
        onClick={() => onSort(column)}
        title="Bấm để sắp xếp"
      >
        {SORT_COLUMNS[column].label}
        <span className="sort-arrow" aria-hidden="true">
          {arrow}
        </span>
      </button>
    </th>
  )
}

export default function ProjectDetailPage() {
  const { projectId } = useParams()
  const { user, isAdmin, canManageProjects } = useAuth()

  const [project, setProject] = useState(null)
  const [tickets, setTickets] = useState([])
  const [sprints, setSprints] = useState([])
  const [tags, setTags] = useState([])
  const [members, setMembers] = useState([])
  const [usersById, setUsersById] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filters, setFilters] = useState({
    q: '',
    status: '',
    priority: '',
    assigneeId: '',
    tagId: '',
    sprintId: '',
  })

  const [ticketModal, setTicketModal] = useState(null)
  const [ticketForm, setTicketForm] = useState(emptyTicketForm)
  const [ticketError, setTicketError] = useState('')
  const isCreatingTicket = ticketModal === 'create'
  const [sprintModal, setSprintModal] = useState(false)
  const [tagModal, setTagModal] = useState(false)
  const [sprintForm, setSprintForm] = useState({
    name: '',
    startDate: '',
    endDate: '',
    status: 'planning',
  })
  const [tagForm, setTagForm] = useState({ name: '', color: TAG_COLORS[0] })
  const [submitting, setSubmitting] = useState(false)
  const [addMemberId, setAddMemberId] = useState('')
  const [memberBusy, setMemberBusy] = useState(false)

  const memberUsers = useMemo(
    () => members.map((m) => usersById[m.userId]).filter(Boolean),
    [members, usersById],
  )

  // Thành viên kèm role trong project; owner lên đầu
  const memberRows = useMemo(
    () =>
      members
        .map((m) => ({ ...m, user: usersById[m.userId] }))
        .filter((m) => m.user)
        .sort((a, b) =>
          a.role === 'owner'
            ? -1
            : b.role === 'owner'
              ? 1
              : (a.user.fullName || '').localeCompare(b.user.fullName || ''),
        ),
    [members, usersById],
  )

  // User đang hoạt động nhưng chưa thuộc project → có thể thêm
  const addableUsers = useMemo(() => {
    const inProject = new Set(members.map((m) => m.userId))
    return Object.values(usersById)
      .filter((u) => !inProject.has(u.id))
      .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
  }, [members, usersById])

  const tagsById = useMemo(() => Object.fromEntries(tags.map((t) => [t.id, t])), [tags])
  const sprintsById = useMemo(() => Object.fromEntries(sprints.map((s) => [s.id, s])), [sprints])

  const [sort, setSort] = useState({ key: 'ticket', dir: 'desc' })
  const sortedTickets = useMemo(
    () => sortTickets(tickets, sort, tagsById),
    [tickets, sort, tagsById],
  )

  function handleSort(column) {
    setSort((prev) =>
      prev.key === column
        ? { key: column, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key: column, dir: SORT_COLUMNS[column].firstDir },
    )
  }

  async function loadAll() {
    setLoading(true)
    setError('')
    try {
      const [projectData, memberList, userList, sprintList, tagList, ticketList] =
        await Promise.all([
          getProject(projectId),
          listProjectMembers(projectId),
          listActiveUsers(),
          listSprints(projectId),
          listTags(projectId),
          listTickets(projectId, filters),
        ])

      if (!projectData) {
        setError('Không tìm thấy project')
        setProject(null)
        return
      }

      setProject(projectData)
      setMembers(memberList)
      setUsersById(Object.fromEntries(userList.map((u) => [u.id, u])))
      setSprints(sprintList)
      setTags(tagList)
      setTickets(ticketList)
    } catch (err) {
      setError(err.message || 'Không tải được dữ liệu project')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId])

  useEffect(() => {
    if (!project) return
    listTickets(projectId, filters)
      .then(setTickets)
      .catch((err) => setError(err.message || 'Lọc ticket thất bại'))
  }, [filters, projectId, project])

  function openCreateTicket() {
    setTicketForm(emptyTicketForm)
    setTicketError('')
    setTicketModal('create')
  }

  function openEditTicket(ticket) {
    setTicketForm({
      title: ticket.title || '',
      description: ticket.description || '',
      status: ticket.status || 'todo',
      priority: ticket.priority || 'medium',
      ticketType: ticket.ticketType || 'task',
      sprintId: ticket.sprintId || '',
      assigneeIds: ticket.assigneeIds || [],
      tagIds: ticket.tagIds || [],
      startDate: ticket.startDate || '',
      dueDate: ticket.dueDate || '',
      estimatedHours: ticket.estimatedHours ?? '',
    })
    setTicketError('')
    setTicketModal(ticket)
  }

  function toggleArrayValue(field, id) {
    setTicketForm((prev) => ({
      ...prev,
      [field]: prev[field].includes(id)
        ? prev[field].filter((x) => x !== id)
        : [...prev[field], id],
    }))
  }

  async function handleSaveTicket(e) {
    e.preventDefault()
    setSubmitting(true)
    setTicketError('')
    try {
      const payload = {
        title: ticketForm.title,
        description: ticketForm.description,
        status: ticketForm.status,
        priority: ticketForm.priority,
        ticketType: ticketForm.ticketType,
        sprintId: ticketForm.sprintId || null,
        assigneeIds: ticketForm.assigneeIds,
        tagIds: ticketForm.tagIds,
        startDate: ticketForm.startDate || null,
        dueDate: ticketForm.dueDate || null,
        estimatedHours:
          ticketForm.estimatedHours === '' ? null : Number(ticketForm.estimatedHours),
      }

      if (ticketModal === 'create') {
        await createTicket(projectId, {
          ...payload,
          reporterId: user.uid,
        })
      } else {
        await updateTicket(ticketModal.id, payload)
      }

      setTicketModal(null)
      await loadAll()
    } catch (err) {
      setTicketError(err.message || 'Lưu ticket thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDeleteTicket(ticket) {
    if (!window.confirm(`Xoá ticket ${project.key}-${ticket.ticketNumber}?`)) return
    try {
      await deleteTicket(ticket.id)
      await loadAll()
    } catch (err) {
      setError(err.message || 'Xoá ticket thất bại')
    }
  }

  async function reloadMembers() {
    setMembers(await listProjectMembers(projectId))
  }

  async function handleAddMember(e) {
    e.preventDefault()
    if (!addMemberId) return
    setMemberBusy(true)
    setError('')
    try {
      await addProjectMember(projectId, addMemberId)
      setAddMemberId('')
      await reloadMembers()
    } catch (err) {
      setError(err.message || 'Thêm thành viên thất bại')
    } finally {
      setMemberBusy(false)
    }
  }

  async function handleRemoveMember(member) {
    const name = member.user?.fullName || 'thành viên này'
    if (
      !window.confirm(
        `Xoá ${name} khỏi project?\nCác ticket đang giao cho người này vẫn giữ nguyên.`,
      )
    ) {
      return
    }
    setMemberBusy(true)
    setError('')
    try {
      await removeProjectMember(projectId, member.userId)
      await reloadMembers()
    } catch (err) {
      setError(err.message || 'Xoá thành viên thất bại')
    } finally {
      setMemberBusy(false)
    }
  }

  async function handleCreateSprint(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      await createSprint(projectId, sprintForm)
      setSprintModal(false)
      setSprintForm({ name: '', startDate: '', endDate: '', status: 'planning' })
      await loadAll()
    } catch (err) {
      setError(err.message || 'Tạo sprint thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCreateTag(e) {
    e.preventDefault()
    setSubmitting(true)
    try {
      await createTag(projectId, tagForm)
      setTagModal(false)
      setTagForm({ name: '', color: TAG_COLORS[0] })
      await loadAll()
    } catch (err) {
      setError(err.message || 'Tạo tag thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <div className="page"><div className="empty">Đang tải project...</div></div>
  }

  if (!project) {
    return (
      <div className="page">
        <div className="error-box">{error || 'Project không tồn tại'}</div>
        <Link className="btn btn-ghost" to="/" style={{ marginTop: '1rem' }}>
          ← Về danh sách
        </Link>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <Link to="/" className="muted">
            ← Projects
          </Link>
          <h1>
            <span className="project-key" style={{ marginRight: '0.5rem' }}>
              {project.key}
            </span>
            {project.name}
          </h1>
          <p>Quản lý ticket, sprint và tag trong project.</p>
        </div>
        <div className="form-actions">
          <button className="btn btn-ghost" type="button" onClick={() => setSprintModal(true)}>
            + Sprint
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => setTagModal(true)}>
            + Tag
          </button>
          <button className="btn btn-primary" type="button" onClick={openCreateTicket}>
            + Ticket
          </button>
        </div>
      </div>

      {error && <div className="error-box" style={{ marginBottom: '1rem' }}>{error}</div>}

      <div className="split">
        <div className="stack">
          <div className="filters">
            <input
              placeholder="Tìm theo title / số ticket..."
              value={filters.q}
              onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
            />
            <select
              value={filters.status}
              onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
            >
              <option value="">Mọi status</option>
              {TICKET_STATUS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <select
              value={filters.priority}
              onChange={(e) => setFilters((p) => ({ ...p, priority: e.target.value }))}
            >
              <option value="">Mọi priority</option>
              {TICKET_PRIORITY.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <select
              value={filters.assigneeId}
              onChange={(e) => setFilters((p) => ({ ...p, assigneeId: e.target.value }))}
            >
              <option value="">Mọi assignee</option>
              {memberUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
            <select
              value={filters.tagId}
              onChange={(e) => setFilters((p) => ({ ...p, tagId: e.target.value }))}
            >
              <option value="">Mọi tag</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() =>
                setFilters({
                  q: '',
                  status: '',
                  priority: '',
                  assigneeId: '',
                  tagId: '',
                  sprintId: '',
                })
              }
            >
              Reset
            </button>
          </div>

          <div className="panel">
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <SortHeader column="ticket" sort={sort} onSort={handleSort} />
                    <SortHeader column="status" sort={sort} onSort={handleSort} />
                    <SortHeader column="priority" sort={sort} onSort={handleSort} />
                    <th>Assignees</th>
                    <SortHeader column="tags" sort={sort} onSort={handleSort} />
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="empty">Chưa có ticket phù hợp bộ lọc.</div>
                      </td>
                    </tr>
                  ) : (
                    sortedTickets.map((ticket) => (
                      <tr key={ticket.id}>
                        <td>
                          <div className="ticket-code">
                            {project.key}-{ticket.ticketNumber}
                          </div>
                          <div className="ticket-title">{ticket.title}</div>
                          <div className="muted" style={{ fontSize: '0.8rem' }}>
                            {labelOf(TICKET_TYPES, ticket.ticketType)}
                            {ticket.sprintId
                              ? ` · ${sprintsById[ticket.sprintId]?.name || 'Sprint'}`
                              : ''}
                          </div>
                        </td>
                        <td>
                          <span className={`badge status-${ticket.status}`}>
                            {labelOf(TICKET_STATUS, ticket.status)}
                          </span>
                        </td>
                        <td>
                          <span className={`badge priority-${ticket.priority}`}>
                            {labelOf(TICKET_PRIORITY, ticket.priority)}
                          </span>
                        </td>
                        <td>
                          {(ticket.assigneeIds || [])
                            .map((id) => usersById[id]?.fullName || 'Unknown')
                            .join(', ') || <span className="muted">—</span>}
                        </td>
                        <td>
                          <div className="tag-list">
                            {(ticket.tagIds || []).map((id) => {
                              const tag = tagsById[id]
                              if (!tag) return null
                              return (
                                <span
                                  key={id}
                                  className="tag-pill"
                                  style={{ background: tag.color }}
                                >
                                  {tag.name}
                                </span>
                              )
                            })}
                          </div>
                        </td>
                        <td>
                          <div className="form-actions">
                            <button
                              className="btn btn-ghost"
                              type="button"
                              onClick={() => openEditTicket(ticket)}
                            >
                              Chi tiết
                            </button>
                            <button
                              className="btn btn-danger"
                              type="button"
                              onClick={() => handleDeleteTicket(ticket)}
                            >
                              Xoá
                            </button>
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

        <div className="stack">
          <div className="panel panel-body">
            <h3 style={{ marginTop: 0 }}>Thành viên ({memberRows.length})</h3>
            {memberRows.length === 0 ? (
              <p className="muted">Chưa có thành viên.</p>
            ) : (
              <div className="stack" style={{ gap: '0.45rem' }}>
                {memberRows.map((m) => (
                  <div key={m.userId} className="member-row">
                    <div>
                      <strong>{m.user.fullName}</strong>
                      {m.role === 'owner' && <span className="member-role">Owner</span>}
                      <div className="muted" style={{ fontSize: '0.82rem' }}>
                        {m.user.email}
                      </div>
                    </div>
                    {canManageProjects && m.role !== 'owner' && (
                      <button
                        type="button"
                        className="link-btn danger"
                        disabled={memberBusy}
                        onClick={() => handleRemoveMember(m)}
                        title="Xoá khỏi project"
                      >
                        Xoá
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {canManageProjects && (
              <form className="member-add" onSubmit={handleAddMember}>
                <select
                  value={addMemberId}
                  onChange={(e) => setAddMemberId(e.target.value)}
                  aria-label="Chọn người để thêm vào project"
                >
                  <option value="">
                    {addableUsers.length === 0 ? 'Không còn ai để thêm' : 'Thêm thành viên...'}
                  </option>
                  {addableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.email})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!addMemberId || memberBusy}
                >
                  Thêm
                </button>
              </form>
            )}
          </div>

          <div className="panel panel-body">
            <h3 style={{ marginTop: 0 }}>Sprints</h3>
            {sprints.length === 0 ? (
              <p className="muted">Chưa có sprint.</p>
            ) : (
              <div className="stack" style={{ gap: '0.55rem' }}>
                {sprints.map((s) => (
                  <div key={s.id} className="meta-item">
                    <strong>{s.name}</strong>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>
                      {labelOf(SPRINT_STATUS, s.status)}
                      {s.startDate || s.endDate
                        ? ` · ${s.startDate || '?'} → ${s.endDate || '?'}`
                        : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel panel-body">
            <h3 style={{ marginTop: 0 }}>Tags</h3>
            {tags.length === 0 ? (
              <p className="muted">Chưa có tag.</p>
            ) : (
              <div className="tag-list">
                {tags.map((t) => (
                  <span key={t.id} className="tag-pill" style={{ background: t.color }}>
                    {t.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {ticketModal && (
        <Modal
          title={
            isCreatingTicket
              ? 'Tạo ticket'
              : `${project.key}-${ticketModal.ticketNumber} · ${ticketModal.title}`
          }
          onClose={() => setTicketModal(null)}
          size={isCreatingTicket ? 'lg' : 'wide'}
          bodyClassName={isCreatingTicket ? '' : 'ticket-detail'}
          footer={
            <>
              {ticketError ? (
                <div className="error-box">{ticketError}</div>
              ) : (
                <span className="muted spacer" style={{ fontSize: '0.85rem' }}>
                  {!isCreatingTicket &&
                    `Người tạo: ${usersById[ticketModal.reporterId]?.fullName || '—'}`}
                </span>
              )}
              <button className="btn btn-ghost" type="button" onClick={() => setTicketModal(null)}>
                Huỷ
              </button>
              <button
                className="btn btn-primary"
                type="submit"
                form="ticket-form"
                disabled={submitting}
              >
                {submitting ? 'Đang lưu...' : isCreatingTicket ? 'Tạo ticket' : 'Lưu ticket'}
              </button>
            </>
          }
        >
          <div className={isCreatingTicket ? '' : 'ticket-pane'}>
          <form id="ticket-form" className="form" onSubmit={handleSaveTicket}>
            <div className="form-row">
              <label>Title</label>
              <input
                value={ticketForm.title}
                onChange={(e) => setTicketForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
            </div>
            <div className="form-row">
              <label htmlFor="ticket-description">Mô tả</label>
              <DescriptionField
                value={ticketForm.description}
                onChange={(description) => setTicketForm((p) => ({ ...p, description }))}
                alwaysEdit={isCreatingTicket}
              />
            </div>
            <div className="meta-grid cols-3">
              <div className="form-row">
                <label>Status</label>
                <select
                  value={ticketForm.status}
                  onChange={(e) => setTicketForm((p) => ({ ...p, status: e.target.value }))}
                >
                  {TICKET_STATUS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <label>Priority</label>
                <select
                  value={ticketForm.priority}
                  onChange={(e) => setTicketForm((p) => ({ ...p, priority: e.target.value }))}
                >
                  {TICKET_PRIORITY.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <label>Type</label>
                <select
                  value={ticketForm.ticketType}
                  onChange={(e) => setTicketForm((p) => ({ ...p, ticketType: e.target.value }))}
                >
                  {TICKET_TYPES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <label>Sprint</label>
                <select
                  value={ticketForm.sprintId}
                  onChange={(e) => setTicketForm((p) => ({ ...p, sprintId: e.target.value }))}
                >
                  <option value="">Không gán</option>
                  {sprints.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <label>Start date</label>
                <input
                  type="date"
                  value={ticketForm.startDate}
                  onChange={(e) => setTicketForm((p) => ({ ...p, startDate: e.target.value }))}
                />
              </div>
              <div className="form-row">
                <label>Due date</label>
                <input
                  type="date"
                  value={ticketForm.dueDate}
                  onChange={(e) => setTicketForm((p) => ({ ...p, dueDate: e.target.value }))}
                />
              </div>
              <div className="form-row">
                <label>Estimate (hours)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={ticketForm.estimatedHours}
                  onChange={(e) =>
                    setTicketForm((p) => ({ ...p, estimatedHours: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="pick-grid">
            <div className="form-row">
              <label>Assignees</label>
              <div className="checkbox-list">
                {memberUsers.map((u) => (
                  <label key={u.id}>
                    <input
                      type="checkbox"
                      checked={ticketForm.assigneeIds.includes(u.id)}
                      onChange={() => toggleArrayValue('assigneeIds', u.id)}
                    />
                    {u.fullName}
                  </label>
                ))}
              </div>
            </div>
            <div className="form-row">
              <label>Tags</label>
              <div className="checkbox-list">
                {tags.length === 0 ? (
                  <span className="muted">Chưa có tag. Hãy tạo tag trước.</span>
                ) : (
                  tags.map((t) => (
                    <label key={t.id}>
                      <input
                        type="checkbox"
                        checked={ticketForm.tagIds.includes(t.id)}
                        onChange={() => toggleArrayValue('tagIds', t.id)}
                      />
                      {t.name}
                    </label>
                  ))
                )}
              </div>
            </div>
            </div>
          </form>
          </div>
          {!isCreatingTicket && (
            <div className="ticket-pane ticket-pane-talk">
              <TicketComments
                ticketId={ticketModal.id}
                projectId={projectId}
                currentUser={user}
                isAdmin={isAdmin}
                members={memberUsers}
                usersById={usersById}
              />
            </div>
          )}
        </Modal>
      )}

      {sprintModal && (
        <Modal title="Tạo sprint" onClose={() => setSprintModal(false)}>
          <form className="form" onSubmit={handleCreateSprint}>
            <div className="form-row">
              <label>Tên sprint</label>
              <input
                value={sprintForm.name}
                onChange={(e) => setSprintForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>
            <div className="meta-grid">
              <div className="form-row">
                <label>Start</label>
                <input
                  type="date"
                  value={sprintForm.startDate}
                  onChange={(e) => setSprintForm((p) => ({ ...p, startDate: e.target.value }))}
                />
              </div>
              <div className="form-row">
                <label>End</label>
                <input
                  type="date"
                  value={sprintForm.endDate}
                  onChange={(e) => setSprintForm((p) => ({ ...p, endDate: e.target.value }))}
                />
              </div>
            </div>
            <div className="form-row">
              <label>Status</label>
              <select
                value={sprintForm.status}
                onChange={(e) => setSprintForm((p) => ({ ...p, status: e.target.value }))}
              >
                {SPRINT_STATUS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit" disabled={submitting}>
                Tạo sprint
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => setSprintModal(false)}>
                Huỷ
              </button>
            </div>
          </form>
        </Modal>
      )}

      {tagModal && (
        <Modal title="Tạo tag" onClose={() => setTagModal(false)}>
          <form className="form" onSubmit={handleCreateTag}>
            <div className="form-row">
              <label>Tên tag</label>
              <input
                value={tagForm.name}
                onChange={(e) => setTagForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>
            <div className="form-row">
              <label>Màu</label>
              <div className="tag-list">
                {TAG_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className="tag-pill"
                    style={{
                      background: color,
                      outline: tagForm.color === color ? '2px solid #152033' : 'none',
                      outlineOffset: 2,
                    }}
                    onClick={() => setTagForm((p) => ({ ...p, color }))}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit" disabled={submitting}>
                Tạo tag
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => setTagModal(false)}>
                Huỷ
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
