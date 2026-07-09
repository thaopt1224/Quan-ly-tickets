import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../lib/firebase'

const SETTINGS_REF = () => doc(db, 'settings', 'app')

export async function getAppSettings() {
  const snap = await getDoc(SETTINGS_REF())
  if (!snap.exists()) return { bootstrapped: false }
  return { id: snap.id, ...snap.data() }
}

export async function markAppBootstrapped(adminUid) {
  const current = await getAppSettings()
  if (current.bootstrapped) return current

  await setDoc(
    SETTINGS_REF(),
    {
      bootstrapped: true,
      adminUid: adminUid || current.adminUid || null,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    },
    { merge: true },
  )

  return { bootstrapped: true, adminUid }
}
