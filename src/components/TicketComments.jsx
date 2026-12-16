import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { LinkifiedText } from '../lib/linkify'
import {
  COMMENT_MAX_LENGTH,
  addComment,
  deleteComment,
  listComments,
} from '../services/commentService'

// Bỏ dấu tiếng Việt để tìm "@an" ra "Ân", "@duc" ra "Đức"
function fold(text) {
  return (text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Regex khớp "@Tên Đầy Đủ" của các user, tên dài trước để "@An Nguyễn" không bị cắt thành "@An"
function mentionRegex(users) {
  const names = users
    .map((u) => u.fullName)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
  if (names.length === 0) return null
  // "@" không đứng sau chữ/số (tránh nhận nhầm email a@b.com), tên không bị nối tiếp bởi chữ/số
  return new RegExp(`(?<![\\p{L}\\p{N}])@(${names.join('|')})(?![\\p{L}\\p{N}])`, 'gu')
}

/** Những user được @mention trong nội dung */
function findMentionIds(content, users) {
  const re = mentionRegex(users)
  if (!re) return []
  const byName = new Map(users.map((u) => [u.fullName, u.id]))
  return Array.from(new Set([...content.matchAll(re)].map((m) => byName.get(m[1]))))
}

function formatTime(ts) {
  const date = ts?.toDate?.()
  if (!date) return 'vừa xong'
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Tô @mention trong một đoạn chữ thường (không chứa link)
function renderMentions(text, re, idByName, currentUserId, keyPrefix) {
  if (!re) return text
  const parts = []
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    const isMe = idByName.get(m[1]) === currentUserId
    parts.push(
      <span key={`${keyPrefix}-${m.index}`} className={isMe ? 'mention mention-me' : 'mention'}>
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <Fragment key={keyPrefix}>{parts}</Fragment>
}

function CommentBody({ content, mentionedUsers, currentUserId }) {
  const re = mentionRegex(mentionedUsers)
  const idByName = new Map(mentionedUsers.map((u) => [u.fullName, u.id]))
  // Tách link trước để "@" nằm trong URL không bị hiểu nhầm là mention
  return (
    <div className="comment-body">
      <LinkifiedText
        text={content}
        renderText={(seg, i) => renderMentions(seg, re, idByName, currentUserId, `t${i}`)}
      />
    </div>
  )
}

/**
 * Bình luận + @mention của một ticket.
 * members: user thuộc project (được gợi ý khi gõ @)
 * usersById: toàn bộ user, để hiển thị tên tác giả kể cả khi đã rời project
 */
export default function TicketComments({
  ticketId,
  projectId,
  currentUser,
  isAdmin,
  members,
  usersById,
}) {
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [mention, setMention] = useState(null) // { start, query } khi đang gõ @
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef(null)
  const scrollRef = useRef(null)

  // Luôn hiện trao đổi mới nhất (cuối danh sách), giống khung chat
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [comments, loading])

  const mentionable = useMemo(
    () => members.filter((u) => u.id !== currentUser.uid),
    [members, currentUser.uid],
  )

  const suggestions = useMemo(() => {
    if (!mention) return []
    const q = fold(mention.query)
    return mentionable
      .filter((u) => fold(u.fullName).includes(q) || fold(u.email).includes(q))
      .slice(0, 6)
  }, [mention, mentionable])

  async function load() {
    setError('')
    try {
      setComments(await listComments(ticketId))
    } catch (err) {
      setError(err.message || 'Không tải được bình luận')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setLoading(true)
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketId])

  function detectMention(value, caret) {
    const before = value.slice(0, caret)
    const m = before.match(/(^|\s)@([^@\n]{0,30})$/)
    if (!m) {
      setMention(null)
      return
    }
    setMention({ start: caret - m[2].length - 1, query: m[2] })
    setActiveIndex(0)
  }

  function handleChange(e) {
    setText(e.target.value)
    detectMention(e.target.value, e.target.selectionStart)
  }

  function pickMention(user) {
    const el = inputRef.current
    const caret = el?.selectionStart ?? text.length
    const insert = `@${user.fullName} `
    const next = text.slice(0, mention.start) + insert + text.slice(caret)
    setText(next)
    setMention(null)
    const pos = mention.start + insert.length
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(pos, pos)
    })
  }

  function handleKeyDown(e) {
    if (mention && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((i) => (i + 1) % suggestions.length)
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((i) => (i - 1 + suggestions.length) % suggestions.length)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        pickMention(suggestions[activeIndex])
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setMention(null)
        return
      }
    }
    // Ctrl/Cmd + Enter để gửi nhanh
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      handleSend()
    }
  }

  async function handleSend() {
    if (!text.trim() || sending) return
    setSending(true)
    setError('')
    try {
      await addComment({
        ticketId,
        projectId,
        userId: currentUser.uid,
        content: text,
        mentionIds: findMentionIds(text, mentionable),
      })
      setText('')
      setMention(null)
      await load()
    } catch (err) {
      setError(err.message || 'Gửi bình luận thất bại')
    } finally {
      setSending(false)
    }
  }

  async function handleDelete(comment) {
    if (!window.confirm('Xoá bình luận này?')) return
    try {
      await deleteComment(comment.id)
      setComments((list) => list.filter((c) => c.id !== comment.id))
    } catch (err) {
      setError(err.message || 'Xoá bình luận thất bại')
    }
  }

  return (
    <section className="comments">
      <div className="comments-head">
        <h3>
          Trao đổi {comments.length > 0 && <span className="muted">({comments.length})</span>}
        </h3>
        <p className="muted">Thảo luận, cập nhật tiến độ, gõ @ để nhắc thành viên.</p>
      </div>

      {error && <div className="error-box">{error}</div>}

      <div className="comment-scroll" ref={scrollRef}>
      {loading ? (
        <p className="muted comment-empty">Đang tải bình luận...</p>
      ) : comments.length === 0 ? (
        <p className="muted comment-empty">Chưa có trao đổi nào. Hãy bắt đầu bằng một bình luận.</p>
      ) : (
        <ul className="comment-list">
          {comments.map((c) => {
            const author = usersById[c.userId]
            const mentionedUsers = (c.mentionIds || []).map((id) => usersById[id]).filter(Boolean)
            const mine = c.userId === currentUser.uid
            const canDelete = mine || isAdmin
            return (
              <li key={c.id} className={mine ? 'comment mine' : 'comment'}>
                <div className="comment-head">
                  <strong>{author?.fullName || 'Người dùng đã rời'}</strong>
                  <span className="muted">{formatTime(c.createdAt)}</span>
                  {canDelete && (
                    <button
                      type="button"
                      className="link-btn comment-delete"
                      onClick={() => handleDelete(c)}
                    >
                      Xoá
                    </button>
                  )}
                </div>
                <CommentBody
                  content={c.content}
                  mentionedUsers={mentionedUsers}
                  currentUserId={currentUser.uid}
                />
              </li>
            )
          })}
        </ul>
      )}
      </div>

      <div className="comment-compose">
        <div className="mention-box">
          <textarea
            ref={inputRef}
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onClick={(e) => detectMention(text, e.target.selectionStart)}
            onBlur={() => setTimeout(() => setMention(null), 150)}
            placeholder="Viết bình luận... Gõ @ để nhắc tên thành viên"
            maxLength={COMMENT_MAX_LENGTH}
            rows={2}
          />
          {mention && suggestions.length > 0 && (
            <ul className="mention-menu" role="listbox">
              {suggestions.map((u, i) => (
                <li key={u.id} role="option" aria-selected={i === activeIndex}>
                  <button
                    type="button"
                    className={i === activeIndex ? 'mention-option active' : 'mention-option'}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      pickMention(u)
                    }}
                    onMouseEnter={() => setActiveIndex(i)}
                  >
                    <strong>{u.fullName}</strong>
                    <span className="muted">{u.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="form-actions">
          <span className="muted comment-hint">Ctrl + Enter để gửi</span>
          <button
            type="button"
            className="btn btn-primary"
            disabled={sending || !text.trim()}
            onClick={handleSend}
          >
            {sending ? 'Đang gửi...' : 'Gửi bình luận'}
          </button>
        </div>
      </div>
    </section>
  )
}
