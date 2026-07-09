import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Timestamp,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { ROLES } from '../lib/constants'

const INVITE_DAYS = 7

function normalizeEmail(email) {
  return email.trim().toLowerCase()
}

function createToken() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, '')
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`
}

export function buildInviteUrl(token) {
  return `${window.location.origin}/register?invite=${token}`
}

export function buildInviteMailto(email, token, inviterName) {
  const url = buildInviteUrl(token)
  const subject = encodeURIComponent('Lời mời tham gia Quản lý Tickets')
  const body = encodeURIComponent(
    `Xin chào,\n\n${inviterName || 'Admin'} đã mời bạn tham gia hệ thống Quản lý Tickets.\n\nNhấn link sau để tạo tài khoản (link có hiệu lực ${INVITE_DAYS} ngày):\n${url}\n\nNếu bạn không mong đợi email này, hãy bỏ qua.`,
  )
  return `mailto:${email}?subject=${subject}&body=${body}`
}

export async function createInvite({ email, role, invitedBy, inviterName }) {
  const normalized = normalizeEmail(email)
  if (!normalized) throw new Error('Email không hợp lệ')

  const allowedRoles = [ROLES.MANAGER, ROLES.MEMBER]
  if (!allowedRoles.includes(role)) {
    throw new Error('Chỉ có thể mời với quyền manager hoặc member')
  }

  const existingUsers = await getDocs(
    query(collection(db, 'users'), where('email', '==', normalized)),
  )
  if (!existingUsers.empty) {
    throw new Error('Email này đã có tài khoản trong hệ thống')
  }

  const pending = await getDocs(
    query(
      collection(db, 'invites'),
      where('email', '==', normalized),
      where('status', '==', 'pending'),
    ),
  )
  if (!pending.empty) {
    throw new Error('Email này đã có lời mời đang chờ')
  }

  const token = createToken()
  const expiresAt = Timestamp.fromDate(
    new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
  )

  await setDoc(doc(db, 'invites', token), {
    email: normalized,
    role,
    status: 'pending',
    invitedBy,
    inviterName: inviterName || '',
    createdAt: serverTimestamp(),
    expiresAt,
    acceptedAt: null,
    acceptedBy: null,
  })

  return {
    token,
    email: normalized,
    role,
    inviteUrl: buildInviteUrl(token),
    mailtoUrl: buildInviteMailto(normalized, token, inviterName),
  }
}

export async function getInviteByToken(token) {
  if (!token) return null
  const snap = await getDoc(doc(db, 'invites', token))
  if (!snap.exists()) return null
  return { id: snap.id, token: snap.id, ...snap.data() }
}

export function isInviteValid(invite) {
  if (!invite || invite.status !== 'pending') return false
  if (invite.expiresAt?.toDate && invite.expiresAt.toDate() < new Date()) {
    return false
  }
  return true
}

export async function listInvites() {
  const snap = await getDocs(collection(db, 'invites'))
  return snap.docs
    .map((d) => ({ id: d.id, token: d.id, ...d.data() }))
    .sort((a, b) => {
      const aTime = a.createdAt?.toMillis?.() || 0
      const bTime = b.createdAt?.toMillis?.() || 0
      return bTime - aTime
    })
}

export async function revokeInvite(token) {
  await updateDoc(doc(db, 'invites', token), {
    status: 'revoked',
    revokedAt: serverTimestamp(),
  })
}

export async function deleteInvite(token) {
  await deleteDoc(doc(db, 'invites', token))
}

export async function markInviteAccepted(token, userId) {
  await updateDoc(doc(db, 'invites', token), {
    status: 'accepted',
    acceptedAt: serverTimestamp(),
    acceptedBy: userId,
  })
}
