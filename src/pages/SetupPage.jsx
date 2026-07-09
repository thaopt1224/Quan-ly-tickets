import { Link } from 'react-router-dom'
import { firebaseReady } from '../lib/firebase'

export default function SetupPage() {
  return (
    <div className="auth-page">
      <div className="auth-card" style={{ width: 'min(640px, 100%)' }}>
        <div className="brand">
          <span className="brand-mark">QT</span>
          <span>Quản lý Tickets</span>
        </div>
        <h1>Cấu hình Firebase</h1>
        <p>
          App đã sẵn sàng. Bạn cần tạo project Firebase và điền config vào file{' '}
          <code>.env</code> trong thư mục <code>web/</code>.
        </p>

        {firebaseReady ? (
          <div className="warn-box">Firebase đã được cấu hình. Bạn có thể đăng nhập.</div>
        ) : (
          <div className="warn-box">
            Chưa phát hiện Firebase config hợp lệ. Hãy copy <code>.env.example</code> →{' '}
            <code>.env</code> rồi điền giá trị thật.
          </div>
        )}

        <ol style={{ color: 'var(--muted)', lineHeight: 1.7, paddingLeft: '1.2rem' }}>
          <li>
            Vào{' '}
            <a href="https://console.firebase.google.com/" target="_blank" rel="noreferrer">
              Firebase Console
            </a>{' '}
            → Create project
          </li>
          <li>Bật Authentication → Email/Password</li>
          <li>Tạo Firestore Database (mode test để thử nhanh)</li>
          <li>Project settings → Your apps → Web app → copy config</li>
          <li>
            Tạo file <code>web/.env</code> từ <code>web/.env.example</code>
          </li>
          <li>
            Chạy lại <code>npm run dev</code>
          </li>
        </ol>

        <div className="form-actions" style={{ marginTop: '1rem' }}>
          <Link className="btn btn-primary" to="/login">
            Tới trang đăng nhập
          </Link>
        </div>
      </div>
    </div>
  )
}
