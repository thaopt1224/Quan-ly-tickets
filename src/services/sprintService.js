import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'

export async function createSprint(projectId, data) {
  const ref = await addDoc(collection(db, 'sprints'), {
    projectId,
    name: data.name.trim(),
    startDate: data.startDate || null,
    endDate: data.endDate || null,
    status: data.status || 'planning',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return ref.id
}

export async function updateSprint(sprintId, data) {
  await updateDoc(doc(db, 'sprints', sprintId), {
    ...data,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteSprint(sprintId) {
  await deleteDoc(doc(db, 'sprints', sprintId))
}

export async function listSprints(projectId) {
  const snap = await getDocs(
    query(collection(db, 'sprints'), where('projectId', '==', projectId)),
  )
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
}
