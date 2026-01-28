# ChatTasks

<p align="center">
  <strong>WhatsApp meets Task Management</strong><br>
  A cross-platform mobile app that combines group messaging with integrated task tracking.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React%20Native-Expo-blue" alt="React Native">
  <img src="https://img.shields.io/badge/Backend-Express.js-green" alt="Express.js">
  <img src="https://img.shields.io/badge/Database-PostgreSQL-blue" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Realtime-Socket.IO-black" alt="Socket.IO">
  <img src="https://img.shields.io/badge/Self--Hosted-Docker-blue" alt="Docker">
</p>

---

## Overview

ChatTasks is a messaging application that bridges the gap between team communication and task management. Any message in a group chat can be instantly converted into a trackable task, assigned to team members, and monitored to completion—all without leaving the conversation.

### Why ChatTasks?

- **Context Preservation**: Tasks retain their original message context
- **Seamless Workflow**: No switching between apps to create and track tasks
- **Real-time Collaboration**: Instant updates on messages and task changes
- **Self-Hosted**: Full control over your data with Docker deployment

---

## Features

### Core Functionality

| Feature | Description |
|---------|-------------|
| **Group Messaging** | WhatsApp-style real-time chat with message history |
| **Message → Task** | Long-press any message to convert it to a shared task |
| **Task Assignment** | Assign tasks to any group member |
| **Status Tracking** | Track tasks through Open → In Progress → Completed |
| **Priority Levels** | Low, Medium, High, and Urgent priorities |
| **Due Dates** | Set deadlines with overdue highlighting |

### Real-time Features

- **Instant Messaging**: Messages delivered via WebSocket
- **Typing Indicators**: See when others are typing
- **Presence Status**: Online/offline indicators
- **Live Task Updates**: Task changes sync across all devices

### User Experience

- **Optimistic Updates**: UI responds immediately, syncs in background
- **Offline Caching**: View messages and tasks while offline
- **Push Notifications**: Stay informed about new messages and task assignments
- **Cross-Platform**: Works on iOS and Android

---

## Tech Stack

### Frontend (Mobile App)

| Technology | Purpose |
|------------|---------|
| **React Native** | Cross-platform mobile development |
| **Expo** | Development tooling and build system |
| **Gifted Chat** | Production-ready chat UI components |
| **Zustand** | Lightweight state management |
| **React Query** | Server state management with caching |
| **Socket.IO Client** | Real-time WebSocket communication |

### Backend (API Server)

| Technology | Purpose |
|------------|---------|
| **Express.js** | HTTP server and REST API |
| **Socket.IO** | Real-time bidirectional communication |
| **Prisma** | Type-safe database ORM |
| **PostgreSQL** | Primary data storage |
| **Redis** | Caching, presence, and pub/sub |
| **JWT** | Stateless authentication |

### Infrastructure

| Technology | Purpose |
|------------|---------|
| **Docker** | Containerization |
| **Docker Compose** | Multi-container orchestration |

---

## Project Structure

```
chattasks/
├── apps/
│   ├── mobile/                    # React Native (Expo) app
│   │   ├── src/
│   │   │   ├── screens/           # App screens
│   │   │   │   ├── auth/          # Login, Register
│   │   │   │   ├── groups/        # Group list, Create group
│   │   │   │   ├── chat/          # Chat room
│   │   │   │   └── tasks/         # Task list, Task detail
│   │   │   ├── components/        # Reusable components
│   │   │   ├── stores/            # Zustand state stores
│   │   │   ├── hooks/             # Custom React hooks
│   │   │   ├── services/          # API and Socket clients
│   │   │   └── navigation/        # React Navigation setup
│   │   ├── app.json               # Expo configuration
│   │   └── package.json
│   │
│   └── api/                       # Express.js backend
│       ├── src/
│       │   ├── routes/            # API route handlers
│       │   │   ├── auth.routes.ts
│       │   │   ├── groups.routes.ts
│       │   │   ├── messages.routes.ts
│       │   │   └── tasks.routes.ts
│       │   ├── socket/            # Socket.IO event handlers
│       │   ├── middleware/        # Auth, error handling
│       │   └── config/            # Database, Redis config
│       ├── prisma/
│       │   └── schema.prisma      # Database schema
│       ├── Dockerfile
│       └── package.json
│
├── packages/
│   └── shared/                    # Shared TypeScript types
│       └── src/
│           └── index.ts           # Type definitions
│
├── docker-compose.yml             # PostgreSQL + Redis
├── .env.example                   # Environment template
└── package.json                   # Monorepo workspace config
```

---

## Getting Started

### Prerequisites

- **Node.js** 20 or later
- **Yarn** package manager
- **Docker** and Docker Compose
- **Expo Go** app on your mobile device (for testing)

### Installation

1. **Clone the repository**

```bash
git clone https://github.com/garymeyerca/chattask.git
cd chattask
```

2. **Install dependencies**

```bash
yarn install
```

3. **Start the database services**

```bash
docker-compose up -d db redis
```

4. **Configure the backend**

```bash
# Copy the environment template
cp apps/api/.env.example apps/api/.env

# Generate Prisma client and run migrations
yarn db:migrate
```

5. **Start the API server**

```bash
yarn dev:api
```

6. **Start the mobile app** (in a new terminal)

```bash
yarn dev:mobile
```

7. **Open on your device**

Scan the QR code with the Expo Go app to run on your phone.

---

## Environment Configuration

### Backend Environment Variables

Create `apps/api/.env`:

```env
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/chattasks

# Redis
REDIS_URL=redis://localhost:6379

# JWT Secrets (generate with: openssl rand -hex 32)
JWT_SECRET=your-jwt-secret-here
JWT_REFRESH_SECRET=your-refresh-secret-here

# Server
API_PORT=3000
NODE_ENV=development
```

### Mobile Environment Variables

Create `apps/mobile/.env`:

```env
EXPO_PUBLIC_API_URL=http://localhost:3000
```

> **Note**: For physical devices, replace `localhost` with your machine's IP address.

---

## API Reference

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create a new account |
| POST | `/api/auth/login` | Authenticate and receive tokens |
| GET | `/api/auth/me` | Get current user profile |
| POST | `/api/auth/push-token` | Register device for push notifications |

### Groups

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/groups` | List user's groups |
| POST | `/api/groups` | Create a new group |
| GET | `/api/groups/:id` | Get group details |
| PUT | `/api/groups/:id` | Update group |
| DELETE | `/api/groups/:id` | Delete group (owner only) |
| POST | `/api/groups/:id/members` | Add member to group |
| DELETE | `/api/groups/:id/members/:userId` | Remove member |

### Messages

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/messages/groups/:groupId/messages` | Get paginated messages |
| POST | `/api/messages/groups/:groupId/messages` | Send message (HTTP fallback) |
| POST | `/api/messages/:messageId/convert-to-task` | Convert message to task |

### Tasks

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/tasks/groups/:groupId/tasks` | List tasks in a group |
| POST | `/api/tasks/groups/:groupId/tasks` | Create a new task |
| GET | `/api/tasks/:taskId` | Get task details |
| PATCH | `/api/tasks/:taskId` | Update task |
| DELETE | `/api/tasks/:taskId` | Delete task |

---

## WebSocket Events

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `join-group` | `groupId: string` | Join a group's real-time room |
| `leave-group` | `groupId: string` | Leave a group's room |
| `send-message` | `{ groupId, content, tempId }` | Send a chat message |
| `typing-start` | `groupId: string` | Broadcast typing started |
| `typing-stop` | `groupId: string` | Broadcast typing stopped |
| `task-update` | `{ taskId, updates }` | Update task status |

### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `new-message` | `Message` | New message in group |
| `message-sent` | `{ tempId, message }` | Confirms optimistic message |
| `user-typing` | `{ groupId, userId, userName }` | User started typing |
| `user-stopped-typing` | `{ groupId, userId }` | User stopped typing |
| `task-created` | `Task` | New task created |
| `task-updated` | `Task` | Task was modified |
| `task-deleted` | `{ taskId }` | Task was deleted |
| `user-online` | `{ userId }` | User came online |
| `user-offline` | `{ userId, lastSeenAt }` | User went offline |

---

## Database Schema

### Core Models

```
User
├── id (UUID)
├── email (unique)
├── passwordHash
├── displayName
├── avatarUrl
└── lastSeenAt

Group
├── id (UUID)
├── name
├── avatarUrl
└── members[] → GroupMember

Message
├── id (UUID)
├── content
├── type (text | task_created | task_completed)
├── sender → User
├── group → Group
└── linkedTask → Task (optional)

Task
├── id (UUID)
├── title
├── description
├── status (open | in_progress | completed)
├── priority (low | medium | high | urgent)
├── dueDate
├── creator → User
├── assignee → User (optional)
├── group → Group
└── sourceMessage → Message (optional)
```

---

## Self-Hosting

### Docker Deployment

1. **Set environment variables**

```bash
export JWT_SECRET=$(openssl rand -hex 32)
export JWT_REFRESH_SECRET=$(openssl rand -hex 32)
```

2. **Build and start all services**

```bash
docker-compose up -d
```

3. **Run database migrations**

```bash
docker-compose exec api npx prisma migrate deploy
```

The API will be available at `http://localhost:3000`.

### Production with Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name chattasks.yourdomain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # WebSocket timeout
        proxy_read_timeout 86400;
    }
}
```

---

## Development Commands

### Root Commands

```bash
yarn install          # Install all dependencies
yarn dev:api          # Start API in development mode
yarn dev:mobile       # Start Expo development server
yarn db:migrate       # Run Prisma migrations
yarn db:studio        # Open Prisma Studio GUI
```

### Mobile App

```bash
yarn mobile start     # Start Expo
yarn mobile ios       # Run on iOS simulator
yarn mobile android   # Run on Android emulator
```

### API Server

```bash
yarn api dev          # Start with hot-reload
yarn api build        # Build for production
yarn api start        # Start production server
```

---

## Roadmap

- [ ] Push notifications (Firebase Cloud Messaging)
- [ ] Image and file attachments
- [ ] User search for adding group members
- [ ] Task comments and activity log
- [ ] Due date reminders
- [ ] Read receipts
- [ ] Message reactions
- [ ] Dark mode

---

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## License

This project is licensed under the [O'Saasy License](https://osaasy.dev) - see the [LICENSE](LICENSE) file for details.

The O'Saasy License is similar to MIT but includes a restriction preventing use of the software to directly compete with the original author by offering it as a hosted SaaS product.

---

## Acknowledgments

- [Gifted Chat](https://github.com/FaridSafi/react-native-gifted-chat) for the excellent chat UI
- [Expo](https://expo.dev/) for the amazing development experience
- [Prisma](https://www.prisma.io/) for the type-safe database toolkit
