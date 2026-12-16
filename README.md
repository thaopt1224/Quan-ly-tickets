# Quản lý Tickets (React + Firebase)

MVP theo thiết kế trong `quan-ly-tickets_thiet-ke.xlsx` và `thiet-ke-database.xlsx`.

## Đã có trong MVP

- Đăng ký / đăng nhập (Firebase Auth)
- CRUD Project + thêm member khi tạo
- CRUD Ticket (status, priority, type, dates, estimate)
- Gán nhiều assignee + tag
- Filter ticket theo status / priority / assignee / tag / search
- Tạo Sprint và gắn ticket vào sprint
- Tạo Tag theo project

## Chưa làm (giai đoạn sau)

- Comment + @mention
- Upload file đính kèm
- Notification realtime
- Activity log
- Kanban dashboard

## Deploy Firebase Hosting

App đã cấu hình sẵn `firebase.json` (public = `dist`, SPA rewrite).

### 1. Đăng nhập đúng tài khoản sở hữu project `quan-ly-tickets`

```bash
npx firebase-tools logout
npx firebase-tools login
```

Chọn đúng Google account đã tạo Firebase project.

### 2. Bật Hosting trên Console (lần đầu)

Firebase Console → project **quan-ly-tickets** → **Hosting** → **Get started**.

### 3. Build + deploy

```bash
npm run deploy
```

Sau khi xong, URL dạng:

`https://quan-ly-tickets.web.app`

### 4. Cho phép domain trên Auth

Authentication → Settings → **Authorized domains** → thêm:

- `quan-ly-tickets.web.app`
- `quan-ly-tickets.firebaseapp.com`

## Chạy local

### 1. Cài dependency

```bash
npm install
```

### 2. Tạo Firebase project

1. Vào [Firebase Console](https://console.firebase.google.com/)
2. Create a project
3. **Authentication** → Sign-in method → bật **Email/Password**
4. **Firestore Database** → Create database (chọn test mode để thử nhanh, hoặc paste rules từ `firestore.rules`)
5. Project settings → Your apps → thêm **Web app** → copy config

### 3. Tạo file `.env`

```bash
copy .env.example .env
```

Điền các giá trị Firebase vào `.env`:

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

### 4. Chạy app

```bash
npm run dev
```

Mở URL Vite in ra (thường `http://localhost:5173`).

Nếu chưa cấu hình `.env`, app sẽ đưa bạn tới trang `/setup`.

## Cấu trúc chính

```text
web/src
  components/     # Layout, ProtectedRoute, Modal
  context/        # AuthContext
  lib/            # firebase + constants
  pages/          # Login, Register, Projects, ProjectDetail
  services/       # Firestore CRUD
```

## Map schema SQL → Firestore

> Tài liệu đầy đủ về cấu trúc DB (sơ đồ, từng field, phân quyền, hạn chế): [docs/DATABASE.md](docs/DATABASE.md)

| SQL table         | Firestore collection / field      |
|-------------------|-----------------------------------|
| users             | `users/{uid}`                     |
| projects          | `projects/{id}` (+ `ticketCounter`) |
| project_members   | `project_members/{projectId_userId}` |
| tickets           | `tickets/{id}`                    |
| ticket_assignees  | `tickets.assigneeIds[]`           |
| ticket_tags       | `tickets.tagIds[]`                |
| sprints           | `sprints/{id}`                    |
| tags              | `tags/{id}`                       |
