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
import { TAG_COLORS } from '../lib/constants'

export async function createTag(projectId, { name, color }) {
  const ref = await addDoc(collection(db, 'tags'), {
    projectId,
    name: name.trim(),
    color: color || TAG_COLORS[0],
    createdAt: serverTimestamp(),
  })
  return ref.id
}

export async function updateTag(tagId, data) {
  await updateDoc(doc(db, 'tags', tagId), data)
}

export async function deleteTag(tagId) {
  await deleteDoc(doc(db, 'tags', tagId))
}

export async function listTags(projectId) {
  const snap = await getDocs(
    query(collection(db, 'tags'), where('projectId', '==', projectId)),
  )
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
}
