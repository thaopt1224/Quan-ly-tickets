import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { deleteCommentsOfTicket } from './commentService'

export async function createTicket(projectId, payload) {
  const projectRef = doc(db, 'projects', projectId)

  const ticketNumber = await runTransaction(db, async (tx) => {
    const projectSnap = await tx.get(projectRef)
    if (!projectSnap.exists()) throw new Error('Project không tồn tại')
    const next = (projectSnap.data().ticketCounter || 0) + 1
    tx.update(projectRef, { ticketCounter: next, updatedAt: serverTimestamp() })
    return next
  })

  const ref = await addDoc(collection(db, 'tickets'), {
    projectId,
    sprintId: payload.sprintId || null,
    ticketNumber,
    title: payload.title.trim(),
    description: payload.description || '',
    status: payload.status || 'todo',
    priority: payload.priority || 'medium',
    ticketType: payload.ticketType || 'task',
    reporterId: payload.reporterId,
    assigneeIds: payload.assigneeIds || [],
    tagIds: payload.tagIds || [],
    startDate: payload.startDate || null,
    dueDate: payload.dueDate || null,
    estimatedHours: payload.estimatedHours ?? null,
    actualHours: payload.actualHours ?? null,
    parentTicketId: payload.parentTicketId || null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  return { id: ref.id, ticketNumber }
}

export async function updateTicket(ticketId, data) {
  await updateDoc(doc(db, 'tickets', ticketId), {
    ...data,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteTicket(ticketId) {
  await deleteDoc(doc(db, 'tickets', ticketId))
  try {
    await deleteCommentsOfTicket(ticketId)
  } catch (err) {
    // Ticket đã xoá; comment sót lại không hiển thị ở đâu nên chỉ ghi log
    console.warn('Không dọn được comment của ticket', ticketId, err)
  }
}

export async function getTicket(ticketId) {
  const snap = await getDoc(doc(db, 'tickets', ticketId))
  if (!snap.exists()) return null
  return { id: snap.id, ...snap.data() }
}

export async function listTickets(projectId, filters = {}) {
  const snap = await getDocs(
    query(collection(db, 'tickets'), where('projectId', '==', projectId)),
  )
  let tickets = snap.docs.map((d) => ({ id: d.id, ...d.data() }))

  if (filters.status) {
    tickets = tickets.filter((t) => t.status === filters.status)
  }
  if (filters.priority) {
    tickets = tickets.filter((t) => t.priority === filters.priority)
  }
  if (filters.assigneeId) {
    tickets = tickets.filter((t) => (t.assigneeIds || []).includes(filters.assigneeId))
  }
  if (filters.tagId) {
    tickets = tickets.filter((t) => (t.tagIds || []).includes(filters.tagId))
  }
  if (filters.sprintId) {
    tickets = tickets.filter((t) => t.sprintId === filters.sprintId)
  }
  if (filters.q) {
    const q = filters.q.toLowerCase()
    tickets = tickets.filter(
      (t) =>
        t.title?.toLowerCase().includes(q) ||
        String(t.ticketNumber).includes(q) ||
        t.description?.toLowerCase().includes(q),
    )
  }

  return tickets.sort((a, b) => (b.ticketNumber || 0) - (a.ticketNumber || 0))
}

export async function bumpTicketCounter(projectId) {
  await updateDoc(doc(db, 'projects', projectId), {
    ticketCounter: increment(1),
  })
}
