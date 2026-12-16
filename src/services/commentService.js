import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'

export const COMMENT_MAX_LENGTH = 5000

/** Comment của 1 ticket, cũ → mới (sắp xếp phía client, không cần composite index) */
export async function listComments(ticketId) {
  const snap = await getDocs(
    query(collection(db, 'comments'), where('ticketId', '==', ticketId)),
  )
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.createdAt?.toMillis?.() ?? Infinity) - (b.createdAt?.toMillis?.() ?? Infinity))
}

export async function addComment({ ticketId, projectId, userId, content, mentionIds = [] }) {
  const text = content.trim()
  if (!text) throw new Error('Nội dung bình luận trống')
  if (text.length > COMMENT_MAX_LENGTH) {
    throw new Error(`Bình luận tối đa ${COMMENT_MAX_LENGTH} ký tự`)
  }
  const ref = await addDoc(collection(db, 'comments'), {
    ticketId,
    projectId,
    userId,
    content: text,
    mentionIds: Array.from(new Set(mentionIds)),
    createdAt: serverTimestamp(),
  })
  return ref.id
}

export async function deleteComment(commentId) {
  await deleteDoc(doc(db, 'comments', commentId))
}

/** Gọi SAU khi ticket đã bị xoá (rules cho phép dọn comment của ticket không còn tồn tại) */
export async function deleteCommentsOfTicket(ticketId) {
  const snap = await getDocs(
    query(collection(db, 'comments'), where('ticketId', '==', ticketId)),
  )
  if (snap.empty) return
  const batch = writeBatch(db)
  snap.docs.forEach((d) => batch.delete(d.ref))
  await batch.commit()
}
