import { useState } from 'react'
import { LinkifiedText } from '../lib/linkify'

/**
 * Mô tả ticket: hiển thị dạng xem (link bấm được), bấm vào chữ để sửa.
 * alwaysEdit: luôn là ô nhập (dùng khi tạo ticket mới).
 */
export default function DescriptionField({ value, onChange, alwaysEdit = false }) {
  const [editing, setEditing] = useState(false)
  const showEditor = alwaysEdit || editing || !value?.trim()

  function startEdit(e) {
    // Bấm vào link thì mở link, không chuyển sang sửa
    if (e.target.closest('a')) return
    // Đang bôi đen để copy thì không chuyển sang sửa
    if (window.getSelection()?.toString()) return
    setEditing(true)
  }

  if (showEditor) {
    return (
      <textarea
        id="ticket-description"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // Đang gõ (kể cả khi mô tả ban đầu trống) thì giữ ô nhập, rời ô mới về dạng xem
        onFocus={() => setEditing(true)}
        onBlur={() => setEditing(false)}
        autoFocus={editing}
        placeholder="Mô tả chi tiết, có thể dán link (https://...)"
      />
    )
  }

  return (
    <div
      className="desc-view"
      role="button"
      tabIndex={0}
      onClick={startEdit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) {
          e.preventDefault()
          setEditing(true)
        }
      }}
      title="Bấm để sửa mô tả"
    >
      <LinkifiedText text={value} />
      <span className="desc-edit-hint">Bấm để sửa</span>
    </div>
  )
}
