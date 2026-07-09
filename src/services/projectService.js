import {
  addDoc,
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
  writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'

export async function createProject({ name, key, createdBy, memberIds = [] }) {
  const normalizedKey = key.trim().toUpperCase()
  const projectRef = await addDoc(collection(db, 'projects'), {
    name: name.trim(),
    key: normalizedKey,
    createdBy,
    ticketCounter: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  const batch = writeBatch(db)
  const uniqueMembers = Array.from(new Set([createdBy, ...memberIds]))
  uniqueMembers.forEach((userId) => {
    const memberRef = doc(db, 'project_members', `${projectRef.id}_${userId}`)
    batch.set(memberRef, {
      projectId: projectRef.id,
      userId,
      role: userId === createdBy ? 'owner' : 'member',
      createdAt: serverTimestamp(),
    })
  })
  await batch.commit()

  return projectRef.id
}

export async function updateProject(projectId, data) {
  await updateDoc(doc(db, 'projects', projectId), {
    ...data,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteProject(projectId) {
  const membersSnap = await getDocs(
    query(collection(db, 'project_members'), where('projectId', '==', projectId)),
  )
  const batch = writeBatch(db)
  membersSnap.docs.forEach((d) => batch.delete(d.ref))
  batch.delete(doc(db, 'projects', projectId))
  await batch.commit()
}

export async function getProject(projectId) {
  const snap = await getDoc(doc(db, 'projects', projectId))
  if (!snap.exists()) return null
  return { id: snap.id, ...snap.data() }
}

export async function listProjectsForUser(userId) {
  const memberSnap = await getDocs(
    query(collection(db, 'project_members'), where('userId', '==', userId)),
  )
  const projectIds = memberSnap.docs.map((d) => d.data().projectId)
  if (projectIds.length === 0) return []

  const projects = await Promise.all(projectIds.map((id) => getProject(id)))
  return projects.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name))
}

export async function listProjectMembers(projectId) {
  const snap = await getDocs(
    query(collection(db, 'project_members'), where('projectId', '==', projectId)),
  )
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export async function addProjectMember(projectId, userId, role = 'member') {
  await setMemberDoc(projectId, userId, role)
}

export async function removeProjectMember(projectId, userId) {
  await deleteDoc(doc(db, 'project_members', `${projectId}_${userId}`))
}

async function setMemberDoc(projectId, userId, role) {
  await setDoc(doc(db, 'project_members', `${projectId}_${userId}`), {
    projectId,
    userId,
    role,
    createdAt: serverTimestamp(),
  })
}
