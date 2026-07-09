import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, firebaseReady } from '../lib/firebase'
import { ROLES } from '../lib/constants'
import {
  claimAdmin,
  ensureBootstrapAdmin,
  ensureUserProfile,
  loginUser,
  logoutUser,
  registerBootstrapAdmin,
  registerWithInvite,
} from '../services/authService'
import { markAppBootstrapped } from '../services/settingsService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [bootstrapError, setBootstrapError] = useState('')

  useEffect(() => {
    if (!firebaseReady || !auth) {
      setLoading(false)
      return undefined
    }

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser)
      setBootstrapError('')
      if (firebaseUser) {
        try {
          // Tạo document users/{uid} nếu Auth có user nhưng Firestore chưa có
          let userProfile = await ensureUserProfile(firebaseUser)

          if (userProfile && userProfile.role !== ROLES.ADMIN) {
            try {
              const promoted = await ensureBootstrapAdmin(firebaseUser.uid)
              if (promoted) userProfile = promoted
            } catch (err) {
              setBootstrapError(err.message || 'Không tự nâng quyền admin được')
            }
          }

          if (userProfile?.role === ROLES.ADMIN) {
            try {
              await markAppBootstrapped(firebaseUser.uid)
            } catch {
              // ignore
            }
          }

          setProfile(userProfile)
        } catch (err) {
          setBootstrapError(
            err.message ||
              'Không tạo/tải được hồ sơ user. Kiểm tra Firestore Rules cho phép ghi.',
          )
          setProfile(null)
        }
      } else {
        setProfile(null)
      }
      setLoading(false)
    })

    return unsub
  }, [])

  const value = useMemo(
    () => ({
      user,
      profile,
      loading,
      firebaseReady,
      bootstrapError,
      isAdmin: profile?.role === ROLES.ADMIN,
      login: loginUser,
      registerBootstrap: registerBootstrapAdmin,
      registerWithInvite,
      logout: logoutUser,
      claimAdminRole: async () => {
        if (!user) throw new Error('Chưa đăng nhập')
        const updated = await claimAdmin(user.uid, user)
        setProfile(updated)
        setBootstrapError('')
        return updated
      },
      refreshProfile: async () => {
        if (!user) return
        const userProfile = await ensureUserProfile(user)
        setProfile(userProfile)
      },
    }),
    [user, profile, loading, bootstrapError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
