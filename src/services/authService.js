import {
  createUserWithEmailAndPassword,
  deleteUser,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import { ROLES } from '../lib/constants'
import {
  getInviteByToken,
  isInviteValid,
  markInviteAccepted,
} from './inviteService'
import { getAppSettings, markAppBootstrapped } from './settingsService'

function normalizeEmail(email) {
  return email.trim().toLowerCase()
}

export async function countUsers() {
  const snap = await getDocs(collection(db, 'users'))
  return snap.size
}

export async function hasAnyAdmin() {
  const snap = await getDocs(
    query(collection(db, 'users'), where('role', '==', ROLES.ADMIN)),
  )
  return !snap.empty
}

export async function canBootstrapRegister() {
  const settings = await getAppSettings()
  if (settings.bootstrapped) return false
  try {
    const total = await countUsers()
    return total === 0
  } catch {
    // Chưa đăng nhập có thể không list được users → dựa vào settings
    return !settings.bootstrapped
  }
}

/** User đầu tiên / khi chưa có admin → nâng lên admin */
export async function ensureBootstrapAdmin(uid) {
  if (!uid) return null

  const profile = await getUserProfile(uid)
  if (!profile) return null
  if (profile.role === ROLES.ADMIN) {
    await markAppBootstrapped(uid)
    return profile
  }

  let adminExists = false
  try {
    adminExists = await hasAnyAdmin()
  } catch {
    // Query có thể bị rules chặn — vẫn thử promote nếu chỉ có 1 user
    adminExists = false
  }

  if (adminExists) return null

  await updateDoc(doc(db, 'users', uid), {
    role: ROLES.ADMIN,
    updatedAt: serverTimestamp(),
  })
  await markAppBootstrapped(uid)

  return getUserProfile(uid)
}

export async function registerBootstrapAdmin({ email, password, fullName }) {
  const allowed = await canBootstrapRegister()
  if (!allowed) {
    throw new Error('Hệ thống đã khởi tạo. Bạn cần lời mời từ admin để đăng ký.')
  }

  const normalized = normalizeEmail(email)
  const cred = await createUserWithEmailAndPassword(auth, normalized, password)
  await updateProfile(cred.user, { displayName: fullName })

  await setDoc(doc(db, 'users', cred.user.uid), {
    email: normalized,
    fullName: fullName.trim(),
    avatarUrl: '',
    role: ROLES.ADMIN,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  await markAppBootstrapped(cred.user.uid)

  return cred.user
}

export async function registerWithInvite({ email, password, fullName, inviteToken }) {
  const invite = await getInviteByToken(inviteToken)
  if (!isInviteValid(invite)) {
    throw new Error('Lời mời không hợp lệ hoặc đã hết hạn')
  }

  const normalized = normalizeEmail(email)
  if (normalizeEmail(invite.email) !== normalized) {
    throw new Error('Email phải trùng với email được mời')
  }

  let cred
  try {
    cred = await createUserWithEmailAndPassword(auth, normalized, password)
  } catch (err) {
    throw err
  }

  try {
    await updateProfile(cred.user, { displayName: fullName })
    await setDoc(doc(db, 'users', cred.user.uid), {
      email: normalized,
      fullName: fullName.trim(),
      avatarUrl: '',
      role: invite.role || ROLES.MEMBER,
      isActive: true,
      invitedBy: invite.invitedBy || null,
      // Firestore rules dùng token này để xác minh role được cấp đúng theo lời mời
      inviteToken,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    await markInviteAccepted(inviteToken, cred.user.uid)
  } catch (err) {
    try {
      await deleteUser(cred.user)
    } catch {
      // ignore cleanup failure
    }
    throw err
  }

  return cred.user
}

/** @deprecated dùng registerBootstrapAdmin hoặc registerWithInvite */
export async function registerUser({ email, password, fullName, inviteToken }) {
  if (inviteToken) {
    return registerWithInvite({ email, password, fullName, inviteToken })
  }
  return registerBootstrapAdmin({ email, password, fullName })
}

export async function loginUser(email, password) {
  const cred = await signInWithEmailAndPassword(auth, normalizeEmail(email), password)
  return cred.user
}

/** Gửi email đặt lại mật khẩu (link do Firebase Auth xử lý) */
export async function sendResetPasswordEmail(email) {
  auth.languageCode = 'vi'
  const normalized = normalizeEmail(email)
  try {
    // Sau khi đổi mật khẩu, trang của Firebase có nút "Tiếp tục" quay về /login
    await sendPasswordResetEmail(auth, normalized, {
      url: `${window.location.origin}/login`,
    })
  } catch (err) {
    // Domain hiện tại chưa nằm trong Authorized domains → gửi không kèm link quay lại
    if (err?.code === 'auth/unauthorized-continue-uri') {
      await sendPasswordResetEmail(auth, normalized)
      return
    }
    throw err
  }
}

export async function logoutUser() {
  await signOut(auth)
}

export async function getUserProfile(uid) {
  const snap = await getDoc(doc(db, 'users', uid))
  if (!snap.exists()) return null
  return { id: snap.id, ...snap.data() }
}

/**
 * Nếu Auth đã có user nhưng Firestore chưa có document (thường do rules chặn lúc đăng ký),
 * tạo hồ sơ. User đầu tiên → admin.
 */
export async function ensureUserProfile(firebaseUser) {
  if (!firebaseUser?.uid) return null

  const existing = await getUserProfile(firebaseUser.uid)
  if (existing) return existing

  let shouldBeAdmin = true
  try {
    shouldBeAdmin = !(await hasAnyAdmin())
  } catch {
    shouldBeAdmin = true
  }

  const email = normalizeEmail(firebaseUser.email || '')
  const fullName = firebaseUser.displayName || email.split('@')[0] || 'Admin'

  await setDoc(doc(db, 'users', firebaseUser.uid), {
    email,
    fullName,
    avatarUrl: firebaseUser.photoURL || '',
    role: shouldBeAdmin ? ROLES.ADMIN : ROLES.MEMBER,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  if (shouldBeAdmin) {
    try {
      await markAppBootstrapped(firebaseUser.uid)
    } catch {
      // ignore
    }
  }

  return getUserProfile(firebaseUser.uid)
}

export async function listActiveUsers() {
  const q = query(collection(db, 'users'), where('isActive', '==', true))
  const snap = await getDocs(q)
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
}

export async function listAllUsers() {
  const snap = await getDocs(collection(db, 'users'))
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
}

export async function updateUserRole(userId, role) {
  if (![ROLES.ADMIN, ROLES.MANAGER, ROLES.MEMBER].includes(role)) {
    throw new Error('Role không hợp lệ')
  }
  await updateDoc(doc(db, 'users', userId), {
    role,
    updatedAt: serverTimestamp(),
  })
}

export async function setUserActive(userId, isActive) {
  await updateDoc(doc(db, 'users', userId), {
    isActive,
    updatedAt: serverTimestamp(),
  })
}
