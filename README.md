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

## Chạy local

### 1. Cài dependency

```bash
cd web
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
