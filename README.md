# DevLink

A GitHub-powered developer discovery network. Connect your GitHub account and DevLink automatically analyzes your repositories, calculates a developer score, and makes your profile discoverable to other developers by stack, language, and project type.

**Live Demo:** https://your-devlink-vercel-url.vercel.app

---

## Features

- **GitHub OAuth** — one-click login with GitHub. No passwords, no forms.
- **Auto profile generation** — DevLink reads your GitHub profile and builds your page automatically.
- **Async repo analysis** — after login, a background job fetches and analyzes all your repositories without blocking the user experience.
- **Developer score** — each repo is scored by stars, forks, size, topics, and originality. Scores aggregate into a single dev score on your profile.
- **Top languages** — automatically detected from your repos and displayed on your profile.
- **Developer search** — search other DevLink users by username or language stack.
- **Follow system** — follow developers you find interesting.
- **Real-time notifications** — get notified instantly when someone follows you via WebSocket.

---

## Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| Next.js 15 + TypeScript | Framework and routing |
| Tailwind CSS v4 | Styling |
| React Context | Auth state management |
| next/image | Optimized image loading |

### Backend
| Technology | Purpose |
|---|---|
| Node.js + Express | REST API and WebSocket server |
| Socket.io | Real-time notifications |
| BullMQ | Background job queue for repo analysis |
| Redis (Upstash) | Job queue storage |
| Prisma ORM v7 | Database access layer |
| PostgreSQL (Supabase) | Persistent storage |
| JSON Web Tokens | Stateless authentication |
| GitHub REST API | Fetch user profile and repositories |

---

## Architecture

```
┌─────────────────────────────────┐
│        Next.js Frontend          │
│   Dashboard + Search + Profile   │
└──────────────┬──────────────────┘
               │ HTTP + WebSocket
┌──────────────▼──────────────────┐
│      Node.js / Express           │
│  Auth + Users + Search + Follow  │
│         Socket.io server         │
└──────┬───────────────┬──────────┘
       │               │
┌──────▼──────┐  ┌─────▼──────┐
│ PostgreSQL   │  │   Redis     │
│  (Supabase)  │  │  (Upstash)  │
└─────────────┘  └─────┬───────┘
                        │
                 ┌──────▼──────┐
                 │   BullMQ    │
                 │   Worker    │
                 └─────────────┘
```

---

## How It Works

### GitHub OAuth Flow

```
User clicks "Continue with GitHub"
        ↓
Redirect to GitHub authorization page
        ↓
User approves → GitHub redirects to /auth/github/callback with code
        ↓
Backend exchanges code for GitHub access token
        ↓
Backend fetches GitHub profile + primary email
        ↓
User created or updated in PostgreSQL (upsert)
        ↓
Repo analysis job added to BullMQ queue
        ↓
Our JWT generated and sent to frontend
        ↓
User lands on dashboard instantly
        ↓ (background)
Worker analyzes repos and updates profile silently
```

### Background Job Processing

The repo analysis is deliberately kept out of the login flow. Users should never wait for their repos to be analyzed — it happens asynchronously:

```
BullMQ Queue receives job: { userId, githubUsername, accessToken }
        ↓
Worker fetches all repos from GitHub API (up to 100)
        ↓
For each repo, calculates complexity score:
  - Stars × 2 (capped at 20)
  - Forks × 3 (capped at 15)
  - Repository size bonus (up to 15)
  - Topics count bonus (up to 10)
  - Has description bonus (5)
  - Original work bonus (10, not a fork)
        ↓
Aggregates top languages by frequency
        ↓
Calculates overall dev score from repo count + avg complexity
        ↓
Updates user record in PostgreSQL
        ↓
Clears GitHub access token (no longer needed)
```

### Real-time Notifications

```
User A follows User B
        ↓
Backend creates Follow record in database
        ↓
Backend creates Notification record for User B
        ↓
Backend checks onlineUsers map for User B's socket ID
        ↓
If online → emit 'notification' event to that socket
        ↓
User B's browser receives event → notification bell updates instantly
```

---

## Local Development

### Prerequisites

- Node.js 18+
- Docker Desktop
- Git
- GitHub OAuth App credentials

### 1. Clone the repo

```bash
git clone https://github.com/VeerRaj-007/devlink.git
cd devlink
```

### 2. Create GitHub OAuth App

Go to **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**

```
Application name:           DevLink Local
Homepage URL:               http://localhost:3000
Authorization callback URL: http://localhost:5002/auth/github/callback
```

Copy the Client ID and generate a Client Secret.

### 3. Start Redis

```bash
docker run --name devlink-redis -p 6379:6379 -d redis
```

### 4. Start PostgreSQL

```bash
docker run --name devlink-db \
  -e POSTGRES_USER=devlink \
  -e POSTGRES_PASSWORD=devlink123 \
  -e POSTGRES_DB=devlink \
  -p 5432:5432 \
  -d postgres
```

### 5. Setup backend

```bash
cd backend
npm install
```

Create `.env`:
```
PORT=5002
DATABASE_URL="postgresql://devlink:devlink123@localhost:5432/devlink"
JWT_SECRET="your_secret_key"
GITHUB_CLIENT_ID="your_github_client_id"
GITHUB_CLIENT_SECRET="your_github_client_secret"
GITHUB_CALLBACK_URL="http://localhost:5002/auth/github/callback"
FRONTEND_URL="http://localhost:3000"
REDIS_HOST="localhost"
REDIS_PORT="6379"
```

Run migrations and start:
```bash
npx prisma migrate dev
npm run dev
```

### 6. Setup frontend

```bash
cd frontend
npm install
```

Create `.env.local`:
```
NEXT_PUBLIC_BACKEND_URL=http://localhost:5002
```

Start:
```bash
npm run dev
```

### 7. Open the app

Go to `http://localhost:3000` and login with GitHub.

---

## Database Schema

```prisma
model User {
  id                String         @id @default(cuid())
  githubId          String         @unique
  username          String         @unique
  name              String?
  email             String?
  avatar            String?
  bio               String?
  location          String?
  githubUrl         String?
  githubAccessToken String?
  score             Int            @default(0)
  languages         String[]
  createdAt         DateTime       @default(now())
  updatedAt         DateTime       @updatedAt
  repos             Repo[]
  followers         Follow[]       @relation("following")
  following         Follow[]       @relation("follower")
  notifications     Notification[]
}

model Repo {
  id          String   @id @default(cuid())
  githubId    Int      @unique
  name        String
  description String?
  url         String
  stars       Int      @default(0)
  forks       Int      @default(0)
  language    String?
  topics      String[]
  complexity  Int      @default(0)
  userId      String
  user        User     @relation(fields: [userId], references: [id])
}

model Follow {
  id          String   @id @default(cuid())
  followerId  String
  followingId String
  follower    User     @relation("follower", fields: [followerId], references: [id])
  following   User     @relation("following", fields: [followingId], references: [id])

  @@unique([followerId, followingId])
}

model Notification {
  id        String   @id @default(cuid())
  type      String
  message   String
  read      Boolean  @default(false)
  createdAt DateTime @default(now())
  userId    String
  user      User     @relation(fields: [userId], references: [id])
}
```

---

## API Routes

```
GET  /auth/github                  Redirect to GitHub OAuth
GET  /auth/github/callback         Handle GitHub OAuth callback

GET  /users/:id                    Get user profile by ID

GET  /repos/user/:userId           Get repos for a user

GET  /search?q=query               Search developers by username or name

POST   /follows/:userId            Follow a user
DELETE /follows/:userId            Unfollow a user
GET    /follows/check/:userId      Check if following a user

GET    /notifications              Get notifications for current user
PATCH  /notifications/read         Mark all notifications as read
```

---

## Deployment

| Service | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | Supabase PostgreSQL |
| Redis | Upstash |

---

## Project Structure

```
devlink/
├── frontend/
│   └── src/
│       ├── app/
│       │   ├── auth/callback/page.tsx   # OAuth callback handler
│       │   ├── dashboard/page.tsx       # Main app — profile, repos, search
│       │   ├── login/page.tsx           # GitHub login page
│       │   └── page.tsx                 # Redirect to dashboard/login
│       └── context/
│           └── AuthContext.tsx          # JWT auth state
└── backend/
    ├── src/
    │   ├── index.ts                     # Express + Socket.io server
    │   ├── prisma.ts                    # Prisma client
    │   ├── routes/
    │   │   ├── auth.ts                 # GitHub OAuth flow
    │   │   ├── users.ts                # User profile endpoints
    │   │   ├── repos.ts                # Repo endpoints
    │   │   ├── search.ts               # Developer search
    │   │   ├── follows.ts              # Follow/unfollow system
    │   │   └── notifications.ts        # Notification endpoints
    │   ├── middleware/
    │   │   └── auth.ts                 # JWT verification middleware
    │   ├── queues/
    │   │   └── repoQueue.ts            # BullMQ queue definition
    │   └── workers/
    │       └── repoWorker.ts           # Repo analysis worker
    └── prisma/
        └── schema.prisma
```

---

## Key Engineering Decisions

**Why background jobs for repo analysis?**
Analyzing 50-100 repos involves many sequential GitHub API calls which can take 5-10 seconds. Doing this synchronously during login would make the app feel slow. BullMQ lets us return the user to the dashboard immediately while analysis happens in the background — the same pattern used by tools like GitHub Actions and Vercel's deployment pipeline.

**Why store GitHub access tokens temporarily?**
We only need the GitHub token during repo analysis. After the worker finishes, the token is cleared from the database. This minimizes the window of exposure if the database were ever compromised.

**Why Socket.io for notifications instead of polling?**
Polling (checking for new notifications every N seconds) wastes bandwidth and adds latency. Socket.io maintains a persistent connection and pushes notifications instantly. For a follow notification, the difference between polling every 30 seconds and a WebSocket push is the difference between a 30-second delay and instant feedback.

**Why JWT over sessions?**
JWTs are stateless — the server doesn't need to look anything up to verify identity. This keeps the auth middleware fast (just a signature verification) and makes the backend horizontally scalable without shared session storage.

---

## Author

Veer Raj — [GitHub](https://github.com/VeerRaj-007)
