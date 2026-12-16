# Cấu trúc Database — Quản lý Tickets

Tài liệu cho người mới vào dự án: dữ liệu được lưu ở đâu, gồm những gì, liên kết với nhau ra sao, và cần chú ý gì khi sửa code.

> Cập nhật: 16/12/2026 · Nguồn đối chiếu: code trong `src/services/`, `firestore.rules`, `src/lib/constants.js` và 2 file thiết kế `thiet-ke-database.xlsx`, `quan-ly-tickets_thiet-ke.xlsx`.

---

## 1. Tổng quan trong 1 phút

- App dùng **Firebase**, không có backend riêng. Trình duyệt gọi thẳng tới:
  - **Firebase Authentication**: lưu email + mật khẩu, quản lý đăng nhập.
  - **Cloud Firestore** (NoSQL): lưu toàn bộ dữ liệu nghiệp vụ.
- Firestore không có bảng, không có JOIN, không có khóa ngoại. Dữ liệu nằm trong các **collection**, mỗi collection chứa nhiều **document** (giống object JSON). Liên kết giữa các document chỉ là **một field chứa ID** của document khác; việc giữ cho các ID này đúng là trách nhiệm của code.
- File Excel thiết kế ban đầu theo **SQL** (PostgreSQL/Oracle, 13 bảng). Khi làm MVP, team đã chuyển sang Firestore và **mới triển khai một phần** (xem [mục 6](#6-so-sánh-với-thiết-kế-sql-trong-file-excel)).

Hiện có **9 collection**:

| Collection | Lưu gì | Document ID |
|---|---|---|
| `users` | Hồ sơ người dùng + role hệ thống | UID của Firebase Auth |
| `projects` | Dự án | ID tự sinh |
| `project_members` | Ai thuộc project nào | `{projectId}_{userId}` |
| `tickets` | Công việc / issue | ID tự sinh |
| `comments` | Bình luận trên ticket (có @mention) | ID tự sinh |
| `sprints` | Sprint của project | ID tự sinh |
| `tags` | Nhãn của project | ID tự sinh |
| `invites` | Lời mời đăng ký tài khoản | Token ngẫu nhiên (32 ký tự) |
| `settings` | Cấu hình chung của app | Cố định: `app` |

---

## 2. Sơ đồ quan hệ

Mũi tên đọc là "có nhiều". Ví dụ: một project có nhiều ticket.

```mermaid
erDiagram
    users ||--o{ project_members : "tham gia"
    projects ||--o{ project_members : "có thành viên"
    projects ||--o{ tickets : "chứa"
    projects ||--o{ sprints : "chia thành"
    projects ||--o{ tags : "định nghĩa"
    sprints |o--o{ tickets : "gom (tùy chọn)"
    users ||--o{ tickets : "reporterId"
    users }o--o{ tickets : "assigneeIds[]"
    tags }o--o{ tickets : "tagIds[]"
    tickets ||--o{ comments : "có"
    users ||--o{ comments : "viết"
    users }o--o{ comments : "mentionIds[]"
    users ||--o{ invites : "invitedBy"
    users |o--o| settings : "adminUid"

    users {
        string uid PK
        string email
        string fullName
        string role
        bool isActive
    }
    projects {
        string id PK
        string key
        string name
        string createdBy FK
        number ticketCounter
    }
    project_members {
        string id PK "projectId_userId"
        string projectId FK
        string userId FK
        string role
    }
    tickets {
        string id PK
        string projectId FK
        string sprintId FK
        number ticketNumber
        string reporterId FK
        array assigneeIds
        array tagIds
    }
    comments {
        string id PK
        string ticketId FK
        string userId FK
        string content
        array mentionIds
    }
    sprints {
        string id PK
        string projectId FK
        string name
        string status
    }
    tags {
        string id PK
        string projectId FK
        string name
        string color
    }
    invites {
        string token PK
        string email
        string role
        string status
    }
    settings {
        string id PK "app"
        bool bootstrapped
        string adminUid
    }
```

Hai điểm khác SQL cần nhớ:

- **Nhiều–nhiều không cần bảng trung gian.** Người được giao (assignee) và tag của ticket được lưu thành **mảng ID** ngay trong ticket (`assigneeIds`, `tagIds`). Riêng `project_members` vẫn là một collection riêng, vì cần truy vấn theo cả hai chiều: "project này có ai" và "user này ở project nào".
- **Mật khẩu không nằm trong Firestore.** Firebase Auth giữ mật khẩu. Document `users/{uid}` chỉ là hồ sơ, dùng chung UID với tài khoản Auth.

---

## 3. Chi tiết từng collection

Quy ước:
- Tên field viết **camelCase** (trong Excel là snake_case).
- `Timestamp` là thời gian do server Firebase ghi (`serverTimestamp()`).
- Field ngày tháng do người dùng nhập (`startDate`, `dueDate`, `endDate`) là **chuỗi `"YYYY-MM-DD"`**, không phải Timestamp.

### 3.1 `users/{uid}`

Hồ sơ người dùng. Document ID **chính là UID** trong Firebase Auth.

| Field | Kiểu | Mô tả |
|---|---|---|
| `email` | string | Email, đã chuyển về chữ thường |
| `fullName` | string | Tên hiển thị |
| `avatarUrl` | string | Ảnh đại diện (hiện để `""`) |
| `role` | string | Role hệ thống: `admin` / `manager` / `member` |
| `isActive` | boolean | `false` = admin đã vô hiệu hóa |
| `invitedBy` | string \| null | UID người mời (chỉ có nếu đăng ký qua lời mời) |
| `inviteToken` | string | Token của lời mời đã dùng để đăng ký. Rules dùng nó để xác minh role được cấp đúng theo lời mời |
| `createdAt`, `updatedAt` | Timestamp | |

- Tạo trong `registerBootstrapAdmin`, `registerWithInvite` và `ensureUserProfile` (file `authService.js`).
- `ensureUserProfile` là cơ chế tự sửa: nếu Auth đã có user mà Firestore chưa có hồ sơ, app tạo hồ sơ khi user đăng nhập. Nếu hệ thống chưa có admin, user đó được đặt role `admin`.

### 3.2 `projects/{projectId}`

| Field | Kiểu | Mô tả |
|---|---|---|
| `name` | string | Tên project |
| `key` | string | Mã viết hoa, ví dụ `WEB`. Ghép với số ticket thành `WEB-12` |
| `createdBy` | string | UID người tạo |
| `ticketCounter` | number | Số ticket lớn nhất đã cấp, dùng để sinh `ticketNumber` |
| `createdAt`, `updatedAt` | Timestamp | |

### 3.3 `project_members/{projectId}_{userId}`

| Field | Kiểu | Mô tả |
|---|---|---|
| `projectId` | string | → `projects` |
| `userId` | string | → `users` |
| `role` | string | Role **trong project**: `owner` (người tạo) hoặc `member`. Độc lập với role hệ thống |
| `createdAt` | Timestamp | |

Document ID ghép `projectId_userId` có tác dụng như **khóa chính kép** trong SQL: mỗi user chỉ có một bản ghi trong một project, và thêm hay xóa thành viên không cần truy vấn trước.

### 3.4 `tickets/{ticketId}`

Collection trung tâm.

| Field | Kiểu | Mặc định | Mô tả |
|---|---|---|---|
| `projectId` | string | (bắt buộc) | → `projects` |
| `ticketNumber` | number | tự sinh | Số thứ tự **trong project** (1, 2, 3…) |
| `title` | string | (bắt buộc) | Tiêu đề |
| `description` | string | `""` | Mô tả |
| `status` | string | `todo` | `todo` / `in_progress` / `in_review` / `done` / `closed` |
| `priority` | string | `medium` | `low` / `medium` / `high` / `urgent` |
| `ticketType` | string | `task` | `task` / `bug` / `feature` / `improvement` |
| `reporterId` | string | (bắt buộc) | UID người tạo ticket |
| `assigneeIds` | string[] | `[]` | UID những người được giao |
| `tagIds` | string[] | `[]` | ID các tag |
| `sprintId` | string \| null | `null` | → `sprints` |
| `startDate`, `dueDate` | string \| null | `null` | `"YYYY-MM-DD"` |
| `estimatedHours` | number \| null | `null` | Giờ ước tính |
| `actualHours` | number \| null | `null` | Có trong schema nhưng **UI chưa nhập** |
| `parentTicketId` | string \| null | `null` | Dành cho subtask, **UI chưa dùng** |
| `createdAt`, `updatedAt` | Timestamp | | |

Danh sách giá trị hợp lệ và nhãn hiển thị nằm trong `src/lib/constants.js`. Muốn thêm status hay priority thì sửa file này.

### 3.5 `sprints/{sprintId}`

| Field | Kiểu | Mô tả |
|---|---|---|
| `projectId` | string | → `projects` |
| `name` | string | Ví dụ `Sprint 1` |
| `startDate`, `endDate` | string \| null | `"YYYY-MM-DD"` |
| `status` | string | `planning` / `active` / `completed` |
| `createdAt`, `updatedAt` | Timestamp | |

### 3.6 `tags/{tagId}`

| Field | Kiểu | Mô tả |
|---|---|---|
| `projectId` | string | → `projects`. Tag thuộc riêng từng project |
| `name` | string | Tên tag |
| `color` | string | Mã màu hex, chọn từ `TAG_COLORS` |
| `createdAt` | Timestamp | |

### 3.7 `invites/{token}`

Không có trong thiết kế Excel; được thêm khi làm MVP. Hệ thống không cho đăng ký tự do: chỉ người có lời mời mới tạo được tài khoản (trừ admin đầu tiên).

| Field | Kiểu | Mô tả |
|---|---|---|
| `email` | string | Email được mời (chữ thường) |
| `role` | string | Role sẽ cấp: `manager` hoặc `member` |
| `status` | string | `pending` → `accepted` / `revoked` |
| `invitedBy`, `inviterName` | string | Người mời |
| `expiresAt` | Timestamp | Hết hạn sau **7 ngày** |
| `acceptedAt`, `acceptedBy` | Timestamp / string \| null | Điền khi người được mời đăng ký xong |
| `revokedAt` | Timestamp | Điền khi admin thu hồi |
| `createdAt` | Timestamp | |

Link mời có dạng `/register?invite={token}`. **Token chính là document ID**, nên ai có link là đọc được lời mời.

### 3.8 `settings/app`

Chỉ có đúng một document.

| Field | Kiểu | Mô tả |
|---|---|---|
| `bootstrapped` | boolean | `true` khi admin đầu tiên đã được tạo. Sau đó trang đăng ký sẽ đóng nếu không có lời mời |
| `adminUid` | string | UID admin đầu tiên |
| `createdAt`, `updatedAt` | Timestamp | |

### 3.9 `comments/{commentId}`

Bình luận trên ticket. Xem và viết trong ô "Chi tiết" của ticket (`src/components/TicketComments.jsx`).

| Field | Kiểu | Mô tả |
|---|---|---|
| `ticketId` | string | → `tickets` |
| `projectId` | string | → `projects` (để sau này lọc hoặc phân quyền theo project) |
| `userId` | string | UID người viết. Rules bắt buộc trùng với người đang đăng nhập |
| `content` | string | Nội dung thô, 1–5000 ký tự. Mention được viết dạng `@Họ Tên` ngay trong nội dung |
| `mentionIds` | string[] | UID những người được @mention |
| `createdAt` | Timestamp | |

Cách @mention hoạt động:
- Gõ `@` trong ô bình luận sẽ hiện danh sách **thành viên project** (tìm được cả khi gõ không dấu). Chọn một người thì `@Họ Tên` được chèn vào nội dung.
- Khi gửi, code dò các `@Họ Tên` có trong nội dung để tính ra `mentionIds`.
- Khi hiển thị, tên được mention sẽ được tô màu, và tô màu vàng nếu người được mention chính là bạn.
- Chưa có thông báo cho người được mention (chờ collection `notifications`).

---

## 4. Các luồng dữ liệu quan trọng

### 4.1 Tạo ticket và sinh số `WEB-12`

Firestore không có cột auto-increment, nên `createTicket` (file `ticketService.js`) làm như sau:

1. Mở **transaction** trên `projects/{id}`: đọc `ticketCounter`, cộng 1, ghi lại.
2. Dùng số mới làm `ticketNumber` cho ticket.

Transaction đảm bảo hai người tạo ticket cùng lúc không bị trùng số. Mã hiển thị được ghép ở UI: `` `${project.key}-${ticket.ticketNumber}` ``.

### 4.2 Tạo project

`createProject` tạo document `projects`, sau đó dùng **batch** tạo các `project_members`: người tạo có role `owner`, những người được chọn có role `member`.

### 4.3 Đăng ký tài khoản

```text
Chưa có admin (settings/app.bootstrapped != true)
  └─ /register → tạo user Auth + users/{uid} role=admin → settings/app.bootstrapped = true

Đã có admin
  └─ Admin tạo invites/{token} ở trang "Thành viên"
       └─ Người được mời mở /register?invite=token
            └─ tạo user Auth + users/{uid} (role theo invite) → invite.status = accepted
```

### 4.4 Các truy vấn đang dùng

Mọi truy vấn chỉ lọc **một điều kiện bằng** (`where field == value`), nên không cần tạo composite index.

| Màn hình | Truy vấn |
|---|---|
| Danh sách project của tôi | `project_members` where `userId == uid`, sau đó lấy từng `projects/{id}` |
| Chi tiết project | `tickets`, `sprints`, `tags`, `project_members` where `projectId == id` |
| Bình luận của ticket | `comments` where `ticketId == id`, sắp xếp theo thời gian ở trình duyệt |
| Bộ lọc ticket (status, assignee, tag, search…) | Lọc **ở phía trình duyệt** sau khi đã tải hết ticket của project |

---

## 5. Phân quyền

### 5.1 Theo role (người dùng nhìn thấy)

| Việc | Admin | Manager | Member |
|---|:-:|:-:|:-:|
| Mời người vào hệ thống, đổi role, khóa tài khoản (trang "Thành viên") | ✅ | ❌ | ❌ |
| Tạo / sửa / xóa project | ✅ | ✅ | ❌ |
| Thêm / xóa thành viên trong project | ✅ | ✅ | ❌ |
| Tạo, sửa, xóa ticket · được giao ticket · tạo sprint, tag | ✅ | ✅ | ✅ |
| Bình luận, @mention thành viên project | ✅ | ✅ | ✅ |
| Xóa bình luận | Mọi bình luận | Của mình | Của mình |

Không xóa được người tạo project (Owner) khỏi project. Hàm kiểm tra dùng chung trong code: `canManageProjects(role)` (file `src/lib/constants.js`), có sẵn trong `useAuth()`.

### 5.2 Trong `firestore.rules` (Firebase chặn phía server)

Giao diện chỉ **ẩn nút**. Firebase mới là chỗ **chặn thật**, nên mọi quy tắc ở 5.1 đều phải có trong rules.

| Collection | Ai được đọc | Ai được ghi |
|---|---|---|
| `settings` | Mọi người, kể cả chưa đăng nhập | Tạo lần đầu: user đã đăng nhập. Sửa: admin, hoặc bất kỳ user đã đăng nhập nào, miễn là `bootstrapped` vẫn bằng `true` |
| `users` | User đã đăng nhập | Admin sửa được mọi người. User tự sửa hồ sơ của mình nhưng **không được đổi `role`, `isActive`**. Ngoại lệ: chưa có admin đầu tiên, hoặc đang đăng ký theo lời mời hợp lệ (`inviteToken` khớp email + role của lời mời) |
| `invites` | `get` theo token: mọi người. `list`: admin | Admin. Người được mời chỉ được chuyển `pending → accepted` |
| `projects` | User đã đăng nhập | Tạo, sửa, xóa: admin/manager. Member chỉ được tăng `ticketCounter` (khi tạo ticket) |
| `project_members` | User đã đăng nhập | Admin/manager |
| `comments` | User đã đăng nhập | Tạo: đúng tên mình, nội dung 1–5000 ký tự. Xóa: người viết, admin, hoặc khi ticket đã bị xóa |
| `tickets`, `sprints`, `tags` | User đã đăng nhập | User đã đăng nhập |

Sau khi sửa `firestore.rules`, phải deploy rules riêng: `npx firebase-tools deploy --only firestore:rules`. Lệnh `npm run deploy` **chỉ deploy hosting**.

---

## 6. So sánh với thiết kế SQL trong file Excel

### 6.1 Bảng đã triển khai và cách chuyển đổi

| Bảng SQL (Excel) | Trong Firestore | Ghi chú |
|---|---|---|
| `users` | `users/{uid}` | Bỏ `password_hash` (Firebase Auth giữ mật khẩu) |
| `projects` | `projects/{id}` | Thêm `ticketCounter`. **Chưa có** `description`, `archived` |
| `project_members` | `project_members/{projectId_userId}` | Khóa kép → document ID ghép |
| `sprints` | `sprints/{id}` | Giống thiết kế |
| `tags` | `tags/{id}` | Ràng buộc UNIQUE `(project_id, name)` **chưa được kiểm tra** |
| `tickets` | `tickets/{id}` | `ticket_number` SERIAL → transaction trên `ticketCounter` |
| `ticket_assignees` | `tickets.assigneeIds[]` | Mảng thay cho bảng trung gian |
| `ticket_tags` | `tickets.tagIds[]` | Mảng thay cho bảng trung gian |
| `comments` | `comments/{id}` | Chưa có `updated_at` (chưa cho sửa bình luận) |
| `comment_mentions` | `comments.mentionIds[]` | Mảng thay cho bảng trung gian |
| — | `invites`, `settings` | Thêm mới cho luồng mời và khởi tạo admin |

### 6.2 Chưa triển khai (giai đoạn sau)

| Bảng trong thiết kế | Tính năng |
|---|---|
| `attachments` | File đính kèm. Đã khởi tạo `storage` trong `src/lib/firebase.js` nhưng chưa dùng |
| `notifications` | Thông báo (kể cả báo cho người được @mention) |
| `activity_logs` | Lịch sử thay đổi ticket |

Gợi ý khi làm các tính năng này, theo cùng phong cách với `comments`: tạo collection cấp gốc có field `ticketId`, và lưu quan hệ nhiều–nhiều dưới dạng mảng thay vì tạo bảng trung gian.

---

## 7. Những điểm cần biết (hạn chế hiện tại)

1. **Xóa không tự dọn dữ liệu liên quan.** Firestore không có `ON DELETE CASCADE`:
   - `deleteTicket` có dọn bình luận của ticket. Các chỗ khác thì chưa.
   - `deleteProject` chỉ xóa project và `project_members`. Ticket, sprint, tag của project vẫn còn (hiện UI chưa gọi hàm này).
   - `deleteTag` / `deleteSprint` không gỡ ID khỏi `tickets.tagIds` / `tickets.sprintId` (UI cũng chưa gọi). Khi hiển thị cần chịu được ID không còn tồn tại.
   - Xóa thành viên khỏi project **không** gỡ họ khỏi `assigneeIds` của ticket.
2. **Ticket chưa giới hạn theo project.** Mọi user đã đăng nhập đều đọc và sửa được ticket, bình luận của **mọi** project. Rules chưa kiểm tra user có phải thành viên của project đó hay không.
3. **`project.key` chưa được kiểm tra trùng.** Hai project có thể cùng key.
4. **Lọc và tìm kiếm ticket chạy ở trình duyệt.** Ổn với quy mô hiện tại (một team nội bộ, vài chục user). Khi số ticket một project lên vài nghìn, nên chuyển sang query Firestore có điều kiện, kèm composite index.
5. **Danh sách project của user** tốn 1 + N lần đọc (N = số project). Ở quy mô hiện tại thì chấp nhận được.

---

## 8. Checklist khi thêm hoặc sửa dữ liệu

- [ ] Ghi vào Firestore **chỉ qua `src/services/*`**, không gọi Firestore trực tiếp từ component.
- [ ] Thêm field mới: đặt giá trị mặc định trong hàm `create…`, và nhớ rằng document cũ **không có** field đó (đọc bằng `?? default`).
- [ ] Thêm giá trị enum (status, priority…): sửa `src/lib/constants.js`.
- [ ] Thêm collection mới: thêm `match` trong `firestore.rules`, sau đó deploy rules.
- [ ] Query có từ hai điều kiện trở lên, hoặc có `orderBy` khác field lọc: Firestore sẽ báo lỗi kèm link tạo index. Bấm link đó để tạo index.
- [ ] Cập nhật tài liệu này.
