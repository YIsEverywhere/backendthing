# GD Collabs Backend - Showcase Version

> **Note**: This is a display only version of the backend code, created for you and provides no functionality.
> Even with the frontend it will not function properly due to the lack of sensitive info being removed from the code.
> Sensitive information has been removed and code has been commented for readability.

## What is this?

This folder contains a cleaned-up, well commented version of the GD Collabs backend server. It's meant to help people understand how the backend works without being used in production.

## Tech Stack

- **Runtime**: [Cloudflare Workers](https://workers.cloudflare.com/) (serverless JavaScript)
- **Database**: [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite at the edge)
- **Authentication**: Discord OAuth + Email/Password
- **Frontend**: React Server-Side Rendering (SSR)
- **CAPTCHA**: Cloudflare Turnstile

## Architecture Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                         User Request                             │
└─────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│                    Cloudflare Workers                            │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │                    Main Router (fetch)                       │ │
│  │  - Parses URL path                                           │ │
│  │  - Routes to appropriate handler                             │ │
│  │  - Handles CORS                                              │ │
│  └─────────────────────────────────────────────────────────────┘ │
│              │                    │                    │         │
│              ▼                    ▼                    ▼         │
│  ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐ │
│  │   Page Handlers  │ │   API Handlers   │ │ Auth Middleware  │ │
│  │  - SSR React     │ │  - CRUD ops      │ │  - Discord OAuth │ │
│  │  - Return HTML   │ │  - Return JSON   │ │  - Session mgmt  │ │
│  └──────────────────┘ └──────────────────┘ └──────────────────┘ │
│              │                    │                    │         │
│              └────────────────────┼────────────────────┘         │
│                                   ▼                              │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │                    Cloudflare D1 (SQLite)                    │ │
│  │  Tables: users, projects, parts, forum_posts, etc.          │ │
│  └─────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

## Main Features

### 1. Authentication System

**Discord OAuth Flow**:
1. User clicks "Login with Discord"
2. Redirect to Discord's authorization page
3. Discord redirects back with authorization code
4. Exchange code for access token
5. Fetch user profile from Discord
6. Create/update user in database
7. Set session cookie

**Email/Password Auth**:
- SHA-256 password hashing
- Cloudflare Turnstile CAPTCHA protection
- Session management via cookies

### 2. Collab Management

- **Create Collab**: Set title, description, part count, deadline, song info
- **Join Collab**: Automatically assign next available part
- **Invite Links**: Shareable links with optional expiration and max uses
- **Auto-Lock**: Collab locks when all parts are filled

### 3. Forum System

Each collab has its own forum for participants to communicate:
- Create posts
- Add comments/replies
- Delete your own posts (or any post if admin)

### 4. Public API (v1)

External developers can access:
- `GET /api/v1/collabs` - List all collabs
- `GET /api/v1/collabs/:id` - Get collab with parts
- `GET /api/v1/stats` - Site statistics
- `GET /api/v1/leaderboard` - Top users
- `GET /api/v1/gd/user/:name` - Lookup GD player

### 5. Admin Features

- View/manage all users
- Manage bug reports
- Handle account recovery requests
- Edit any collab
- Create invite links

## Database Schema (Simplified)

```sql
-- Users table
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT,
  username TEXT,
  password_hash TEXT,        -- for email auth
  auth_type TEXT,            -- 'discord' or 'email'
  discord_id TEXT,
  avatar TEXT,
  gd_username TEXT,          -- Geometry Dash username
  gd_account_id TEXT,
  gd_stars INTEGER,
  gd_demons INTEGER,
  session_id TEXT,
  onboarding_complete INTEGER
);

-- Projects (Collabs)
CREATE TABLE projects (
  id INTEGER PRIMARY KEY,
  title TEXT,
  description TEXT,
  owner_id TEXT,
  num_parts INTEGER,
  deadline TEXT,
  song_name TEXT,
  song_id TEXT,
  status TEXT,               -- 'active', 'completed', etc.
  locked INTEGER             -- 1 if all parts filled
);

-- Parts
CREATE TABLE parts (
  id INTEGER PRIMARY KEY,
  project_id INTEGER,
  part_number INTEGER,
  user_id TEXT,              -- NULL if open
  status TEXT                -- 'open', 'assigned', 'completed'
);

-- Forum Posts
CREATE TABLE forum_posts (
  id INTEGER PRIMARY KEY,
  project_id INTEGER,
  user_id TEXT,
  content TEXT,
  created_at DATETIME
);

-- Invite Links
CREATE TABLE invite_links (
  id INTEGER PRIMARY KEY,
  project_id INTEGER,
  code TEXT UNIQUE,
  created_by TEXT,
  max_uses INTEGER,
  uses INTEGER DEFAULT 0,
  expires_at DATETIME
);
```

## Key Code Patterns

### 1. Request Routing
```javascript
// All requests go through the main fetch handler
export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    
    if (path === '/api/something') {
      return handleSomething(request, env);
    }
    // ... more routes
  }
};
```

### 2. Authentication Middleware
```javascript
// Wrap handlers that need auth
async function requireAuth(request, env, handler) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return Response.redirect('/api/auth/discord');
  }
  return handler();
}

// Usage:
if (path === '/protected') {
  return await requireAuth(request, env, () => handleProtected(request, env));
}
```

### 3. Database Queries (D1)
```javascript
// Single row
const user = await env.DB.prepare(
  'SELECT * FROM users WHERE id = ?'
).bind(userId).first();

// Multiple rows
const { results } = await env.DB.prepare(
  'SELECT * FROM projects WHERE status = ?'
).bind('active').all();

// Insert/Update
await env.DB.prepare(
  'INSERT INTO projects (title, owner_id) VALUES (?, ?)'
).bind(title, userId).run();
```

### 4. JSON API Responses
```javascript
// Success
return new Response(JSON.stringify({ success: true, data: result }), {
  headers: { 'Content-Type': 'application/json' }
});

// Error
return new Response(JSON.stringify({ error: 'Not found' }), {
  status: 404,
  headers: { 'Content-Type': 'application/json' }
});
```

### 5. React SSR
```javascript
import { renderToString } from 'react-dom/server';
import MyPage from './MyPage.jsx';

function handleMyPage() {
  const html = '<!DOCTYPE html>' + renderToString(React.createElement(MyPage));
  return new Response(html, { headers: { 'Content-Type': 'text/html' } });
}
```

## Environment Variables Required

The real backend needs these secrets configured:
- `DISCORD_CLIENT_ID` - Discord OAuth app ID
- `DISCORD_CLIENT_SECRET` - Discord OAuth app secret
- `TURNSTILE_SECRET_KEY` - Cloudflare Turnstile secret
- `DB` - D1 database binding

## Questions?

If you have questions about how something works, feel free to ask!

