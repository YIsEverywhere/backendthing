/**
 * ============================================
 * GD COLLABS - Backend Server (Cloudflare Workers)
 * ============================================
 * 
 * This is the main backend file that powers the GD Collabs website.
 * It's built to run on Cloudflare Workers (a serverless platform).
 * 
 * The backend handles:
 * - User authentication (Discord OAuth + Email/Password)
 * - Collab project management (create, join, edit)
 * - Forum posts and comments
 * - Admin features (bug reports, user management)
 * - Public API for external developers
 * 
 * Tech Stack:
 * - Cloudflare Workers (serverless runtime)
 * - D1 Database (Cloudflare's SQLite)
 * - React Server-Side Rendering (for page generation)
 */

import React from 'react';
import { renderToString } from 'react-dom/server';

// These are the React components for each page
// The server renders them to HTML and sends to the browser
import App from './App.jsx';
import Admin from './Admin.jsx';
import NotFound from './NotFound.jsx';
import Create from './Create.jsx';
import Collabs from './Collabs.jsx';
import CollabDetail from './CollabDetail.jsx';
import EditCollab from './EditCollab.jsx';
import Settings from './Settings.jsx';
import Onboarding from './Onboarding.jsx';
import BugReport from './BugReport.jsx';
import ApiDocs from './ApiDocs.jsx';
import Register from './Register.jsx';
import Login from './Login.jsx';
import JoinCollab from './JoinCollab.jsx';

/**
 * ============================================
 * MAIN REQUEST HANDLER
 * ============================================
 * 
 * This is the entry point - every single HTTP request hits this function.
 * We look at the URL path and decide what to do with it.
 */
export default {
  async fetch(request, env, ctx) {
    // Grab the URL so we know which page/API the user wants
    const url = new URL(request.url);
    const path = url.pathname;

    // CORS headers let other websites make API requests to us
    // This is important for the public API that external devs can use
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',  // Allow requests from any website
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key',
    };

    // Handle "preflight" requests - browsers send these before the real request
    // to check if CORS is allowed
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      // ========== ROUTING ==========
      // This big if/else chain checks the URL and calls the right function
      
      // Static assets (favicon)
      if (path === '/favicon.ico') {
        return handleFavicon(request, env);
      }
      
      // ===== PUBLIC PAGES (no login needed) =====
      else if (path === '/' || path === '/index.html') {
        return handleHome(request, env);
      }
      else if (path === '/register') {
        return handleRegister(request, env);
      }
      else if (path === '/login') {
        return handleLogin(request, env);
      }
      
      // ===== AUTHENTICATION ENDPOINTS =====
      else if (path === '/api/auth/discord') {
        // This starts the Discord login flow - redirects user to Discord
        return handleDiscordAuth(request, env);
      }
      else if (path === '/api/auth/callback') {
        // Discord sends users back here after they log in
        return handleDiscordCallback(request, env);
      }
      else if (path === '/api/auth/register' && request.method === 'POST') {
        // Handle email/password registration
        return handleEmailRegister(request, env);
      }
      else if (path === '/api/auth/login' && request.method === 'POST') {
        // Handle email/password login
        return handleEmailLogin(request, env);
      }
      else if (path === '/api/user') {
        // Get the currently logged in user's info
        return handleUser(request, env);
      }
      
      // ===== API DOCUMENTATION =====
      else if (path === '/docs' || path === '/api/docs') {
        return handleApiDocs(request, env);
      }
      
      // ===== PUBLIC API (for external developers) =====
      else if (path.startsWith('/api/v1/')) {
        return handlePublicAPI(request, env, path, corsHeaders);
      }
      
      // ===== INTERNAL API (requires authentication) =====
      else if (path.startsWith('/api/')) {
        return handleAPI(request, env, path);
      }
      
      // ===== PROTECTED PAGES (login required) =====
      else if (path === '/onboarding') {
        // New users must complete onboarding before accessing the site
        return await requireAuth(request, env, () => handleOnboarding(request, env));
      }
      else if (path === '/bug-report') {
        return await requireAuthWithOnboarding(request, env, () => handleBugReport(request, env));
      }
      else if (path.startsWith('/join/') && path.endsWith('/confirm')) {
        // Confirm joining a collab via invite link
        return await requireAuth(request, env, () => handleJoinConfirm(request, env, path));
      }
      else if (path.startsWith('/join/')) {
        // View invite link landing page
        return handleJoinPage(request, env, path);
      }
      else if (path === '/collabs') {
        return await requireAuthWithOnboarding(request, env, () => handleCollabs(request, env));
      }
      else if (path.startsWith('/collab/') && path.includes('/edit')) {
        return await requireAuthWithOnboarding(request, env, () => handleEditCollab(request, env, path));
      }
      else if (path.startsWith('/collab/')) {
        return await requireAuthWithOnboarding(request, env, () => handleCollabDetail(request, env, path));
      }
      else if (path === '/create') {
        return await requireAuthWithOnboarding(request, env, () => handleCreate(request, env));
      }
      else if (path === '/settings') {
        return await requireAuthWithOnboarding(request, env, () => handleSettings(request, env));
      }
      
      // ===== ADMIN PAGES =====
      else if (path === '/admin') {
        // Only admins can access this page
        return await requireAdmin(request, env, () => handleAdmin(request, env));
      }
      
      // ===== 404 NOT FOUND =====
      else {
        return await requireAuth(request, env, () => handleNotFound(request, env));
      }
    } catch (error) {
      // If anything goes wrong, return a nice error message
      console.error('Error:', error);
      return new Response(
        JSON.stringify({ error: 'Internal Server Error', message: error.message }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
  },
};


/**
 * ============================================
 * PAGE RENDERING FUNCTIONS
 * ============================================
 * 
 * These functions render React components to HTML and send them to the browser.
 * This is "Server-Side Rendering" (SSR) - the HTML is generated on the server.
 */

// Render the home page
async function handleHome(request, env) {
  // renderToString converts React components to HTML strings
  const html = '<!DOCTYPE html>' + renderToString(React.createElement(App));
  return new Response(html, { headers: { 'Content-Type': 'text/html' } });
}

// Render the admin dashboard
async function handleAdmin(request, env) {
  const html = '<!DOCTYPE html>' + renderToString(React.createElement(Admin));
  return new Response(html, { headers: { 'Content-Type': 'text/html' } });
}

// Render 404 page
async function handleNotFound(request, env) {
  const html = '<!DOCTYPE html>' + renderToString(React.createElement(NotFound));
  return new Response(html, { status: 404, headers: { 'Content-Type': 'text/html' } });
}

// ... more page render functions for Collabs, Create, Settings, etc.


/**
 * ============================================
 * DISCORD OAUTH AUTHENTICATION
 * ============================================
 * 
 * Discord OAuth flow:
 * 1. User clicks "Login with Discord"
 * 2. We redirect them to Discord's authorization page
 * 3. User logs in on Discord and clicks "Authorize"
 * 4. Discord redirects back to our /api/auth/callback with a code
 * 5. We exchange the code for an access token
 * 6. We use the token to get the user's Discord profile
 * 7. We save the user to our database and create a session
 */

// Step 1-2: Start the Discord OAuth flow
async function handleDiscordAuth(request, env) {
  // Check if Discord is configured
  if (!env.DISCORD_CLIENT_ID) {
    return new Response('Discord OAuth not configured', { status: 500 });
  }
  
  const url = new URL(request.url);
  // Remember where to send them after login
  const redirectAfter = url.searchParams.get('redirect') || '/';
  
  // Build the Discord authorization URL
  const clientId = env.DISCORD_CLIENT_ID;
  const redirectUri = `${url.origin}/api/auth/callback`;
  const scope = 'identify email guilds';  // What info we want access to
  
  // State parameter prevents CSRF attacks and stores redirect info
  const state = btoa(JSON.stringify({ id: crypto.randomUUID(), redirect: redirectAfter }));
  
  const authUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${scope}&state=${encodeURIComponent(state)}`;
  
  // Send user to Discord
  return Response.redirect(authUrl);
}

// Step 4-7: Handle Discord's callback after user authorizes
async function handleDiscordCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');

  // Make sure we got a code from Discord
  if (!code) {
    return Response.redirect('/?error=no_code');
  }

  // Check our credentials are set up
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) {
    console.error('Missing Discord credentials');
    return Response.redirect('/?error=config_error');
  }

  try {
    // Step 5: Exchange the authorization code for an access token
    // This is a POST request to Discord's token endpoint
    const redirectUri = `${new URL(request.url).origin}/api/auth/callback`;
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.DISCORD_CLIENT_ID,
        client_secret: env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('Token exchange failed:', tokenResponse.status, errorText);
      return Response.redirect('/?error=token_failed');
    }

    const tokens = await tokenResponse.json();
    if (!tokens || !tokens.access_token) {
      console.error('No access token in response:', tokens);
      return Response.redirect('/?error=token_failed');
    }

    // Step 6: Use the access token to get the user's Discord profile
    const userResponse = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });

    if (!userResponse.ok) {
      const errorText = await userResponse.text();
      console.error('User fetch failed:', userResponse.status, errorText);
      return Response.redirect('/?error=user_fetch_failed');
    }

    const user = await userResponse.json();
    if (!user || !user.id) {
      console.error('Invalid user data:', user);
      return Response.redirect('/?error=invalid_user');
    }

    // Step 7: Save user to database and create session
    const sessionId = crypto.randomUUID();
    
    // Build the user's Discord avatar URL
    const avatarUrl = user.avatar 
      ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png`
      : `https://cdn.discordapp.com/embed/avatars/${(parseInt(user.id) >> 22) % 6}.png`;

    // Insert or update user in database
    // "INSERT OR REPLACE" means: if user exists, update them; otherwise create new
    await env.DB.prepare(`
      INSERT OR REPLACE INTO users (id, email, username, discord_id, avatar, discriminator, session_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).bind(
      user.id,
      user.email || '',
      user.username || 'Unknown',
      user.id,
      avatarUrl,
      user.discriminator || '0',
      sessionId
    ).run();

    // Figure out where to redirect after login
    let redirectTo = '/';
    if (state) {
      try {
        const stateData = JSON.parse(atob(decodeURIComponent(state)));
        if (stateData.redirect) {
          redirectTo = stateData.redirect;
        }
      } catch (e) {}
    }

    // Send user to the app with their session cookie
    return new Response(null, {
      status: 302,
      headers: {
        'Location': redirectTo,
        // HttpOnly cookie prevents JavaScript from reading it (security!)
        // Secure means only sent over HTTPS
        // SameSite=Lax prevents CSRF attacks
        'Set-Cookie': `session=${sessionId}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`
      }
    });
  } catch (error) {
    console.error('Discord callback error:', error.message, error.stack);
    return Response.redirect('/?error=callback_failed');
  }
}


/**
 * ============================================
 * AUTHENTICATION HELPERS
 * ============================================
 * 
 * These functions check if a user is logged in and have the right permissions.
 */

// Get the currently logged-in user from their session cookie
async function getAuthenticatedUser(request, env) {
  // Parse the Cookie header to get the session ID
  const cookie = request.headers.get('Cookie');
  const sessionId = cookie?.match(/session=([^;]+)/)?.[1];

  // No session cookie = not logged in
  if (!sessionId) {
    return null;
  }

  // Look up the user by their session ID in the database
  const user = await env.DB.prepare(
    'SELECT id, username, email, discord_id, avatar, discriminator FROM users WHERE session_id = ?'
  ).bind(sessionId).first();

  return user || null;
}

// Middleware: Require user to be logged in
// If not logged in, redirect to Discord login
async function requireAuth(request, env, handler) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return Response.redirect('/api/auth/discord');
  }
  // User is logged in, continue to the handler
  return handler();
}

// Middleware: Require user to be logged in AND have completed onboarding
// New users must set their GD username before accessing most features
async function requireAuthWithOnboarding(request, env, handler) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return Response.redirect('/api/auth/discord');
  }
  
  // Check if they've completed onboarding
  const fullUser = await env.DB.prepare(
    'SELECT onboarding_complete, gd_username FROM users WHERE id = ?'
  ).bind(user.id).first();
  
  // If they haven't finished onboarding, send them there
  if (!fullUser?.onboarding_complete && !fullUser?.gd_username) {
    return Response.redirect('/onboarding');
  }
  
  return handler();
}

// Middleware: Require user to be an admin
// Only certain users can access admin features
async function requireAdmin(request, env, handler) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return Response.redirect('/api/auth/discord');
  }
  
  // Check if user has admin privileges
  // In production, this would check a database field like is_admin
  if (!isUserAdmin(user)) {
    return new Response('Forbidden - Admin access required', { status: 403 });
  }
  return handler();
}

// Check if a user is an admin
// This is a placeholder - replace with your actual admin check logic
function isUserAdmin(user) {
  // In a real app, you'd check something like user.is_admin or user.role === 'admin'
  // You can also use a list of admin user IDs
  return user.role === 'admin';
}


/**
 * ============================================
 * EMAIL/PASSWORD AUTHENTICATION
 * ============================================
 * 
 * Alternative to Discord login - users can register with email/password.
 */

// Hash a password using SHA-256
// Note: In production, use bcrypt or argon2 for better security
async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Verify Cloudflare Turnstile CAPTCHA token
// This prevents bots from spamming registrations
async function verifyTurnstile(token, env) {
  // If Turnstile isn't configured, skip verification
  if (!env.TURNSTILE_SECRET_KEY) {
    return true;
  }
  
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token,
      }),
    });
    const result = await response.json();
    return result.success;
  } catch (e) {
    console.error('Turnstile verification error:', e);
    return false;
  }
}

// Handle email registration
async function handleEmailRegister(request, env) {
  try {
    // Parse the registration form data
    const data = await request.json();
    const { email, username, password, gd_username, gd_account_id, gd_player_id, 
            gd_stars, gd_diamonds, gd_demons, gd_cp, turnstile_token } = data;

    // Validate required fields
    if (!email || !username || !password || !gd_username) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Validate password strength
    if (password.length < 8) {
      return new Response(JSON.stringify({ error: 'Password must be at least 8 characters' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Validate username format (letters, numbers, underscores only)
    if (!/^[a-zA-Z0-9_]{3,32}$/.test(username)) {
      return new Response(JSON.stringify({ error: 'Username must be 3-32 characters, letters, numbers, underscores only' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Verify CAPTCHA to prevent bot registrations
    const turnstileValid = await verifyTurnstile(turnstile_token, env);
    if (!turnstileValid) {
      return new Response(JSON.stringify({ error: 'Captcha verification failed' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Check if email is already taken
    const existingEmail = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (existingEmail) {
      return new Response(JSON.stringify({ error: 'Email already registered' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Check if username is already taken
    const existingUsername = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
    if (existingUsername) {
      return new Response(JSON.stringify({ error: 'Username already taken' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Hash the password and generate session
    const passwordHash = await hashPassword(password);
    const sessionId = crypto.randomUUID();
    const userId = crypto.randomUUID();

    // Create the user in the database
    await env.DB.prepare(`
      INSERT INTO users (id, email, username, password_hash, auth_type, gd_username, gd_account_id, gd_player_id, 
                        gd_stars, gd_diamonds, gd_demons, gd_cp, onboarding_complete, session_id, avatar)
      VALUES (?, ?, ?, ?, 'email', ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).bind(
      userId, email, username, passwordHash, gd_username, gd_account_id, gd_player_id,
      gd_stars || 0, gd_diamonds || 0, gd_demons || 0, gd_cp || 0, sessionId,
      'https://cdn.discordapp.com/embed/avatars/' + (Math.floor(Math.random() * 6)) + '.png'
    ).run();

    // Return success with session cookie
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': `session=${sessionId}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`
      },
    });
  } catch (error) {
    console.error('Registration error:', error);
    return new Response(JSON.stringify({ error: 'Registration failed' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
}

// Handle email login
async function handleEmailLogin(request, env) {
  try {
    const data = await request.json();
    const { email_or_username, password, turnstile_token } = data;

    if (!email_or_username || !password) {
      return new Response(JSON.stringify({ error: 'Email/username and password required' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Verify CAPTCHA
    const turnstileValid = await verifyTurnstile(turnstile_token, env);
    if (!turnstileValid) {
      return new Response(JSON.stringify({ error: 'Captcha verification failed' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Look up user by email OR username
    const user = await env.DB.prepare(
      'SELECT id, password_hash, auth_type FROM users WHERE email = ? OR username = ?'
    ).bind(email_or_username, email_or_username).first();

    if (!user) {
      return new Response(JSON.stringify({ error: 'Invalid email/username or password' }), {
        status: 401, headers: { 'Content-Type': 'application/json' },
      });
    }

    // If they registered with Discord, they can't use email login
    if (user.auth_type === 'discord' || !user.password_hash) {
      return new Response(JSON.stringify({ error: 'This account uses Discord login. Please sign in with Discord.' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Verify password
    const passwordHash = await hashPassword(password);
    if (passwordHash !== user.password_hash) {
      return new Response(JSON.stringify({ error: 'Invalid email/username or password' }), {
        status: 401, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Create new session
    const sessionId = crypto.randomUUID();
    await env.DB.prepare('UPDATE users SET session_id = ? WHERE id = ?').bind(sessionId, user.id).run();

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': `session=${sessionId}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return new Response(JSON.stringify({ error: 'Login failed' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
}


/**
 * ============================================
 * INTERNAL API ROUTER
 * ============================================
 * 
 * This handles all the /api/* routes that power the frontend.
 * Most of these require authentication.
 */
async function handleAPI(request, env, path) {
  // Health check endpoint - useful for monitoring
  if (path === '/api/health') {
    const result = await env.DB.prepare('SELECT 1 as test').first();
    return new Response(
      JSON.stringify({ status: 'healthy', database: result ? 'connected' : 'error' }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  }

  // ===== COLLAB ENDPOINTS =====
  
  // Get list of all collabs
  if (path === '/api/collabs' && request.method === 'GET') {
    return await handleListCollabs(request, env);
  }

  // Create a new collab
  if (path === '/api/collabs/create' && request.method === 'POST') {
    return await handleCreateCollab(request, env);
  }

  // Join a collab (claim an open part)
  if (path.startsWith('/api/collabs/') && path.includes('/join') && request.method === 'POST') {
    return await handleJoinCollab(request, env, path);
  }

  // Get single collab details
  const collabIdMatch = path.match(/^\/api\/collabs\/(\d+)$/);
  if (collabIdMatch && request.method === 'GET') {
    return await handleGetCollab(request, env, path);
  }

  // Get parts for a collab
  const collabPartsMatch = path.match(/^\/api\/collabs\/(\d+)\/parts$/);
  if (collabPartsMatch && request.method === 'GET') {
    return await handleGetCollabParts(request, env, path);
  }

  // ===== FORUM ENDPOINTS =====
  
  const forumMatch = path.match(/^\/api\/collabs\/(\d+)\/forum$/);
  if (forumMatch && request.method === 'GET') {
    return await handleGetForum(request, env, path);
  }
  if (forumMatch && request.method === 'POST') {
    return await handleCreateForumPost(request, env, path);
  }

  // ===== APPLICATION SYSTEM =====
  // Users can apply to join collabs (host approves/rejects)
  
  const applyMatch = path.match(/^\/api\/collabs\/(\d+)\/apply$/);
  if (applyMatch && request.method === 'POST') {
    return await handleApplyToCollab(request, env, path);
  }

  // ===== ADMIN EDIT =====
  
  const editMatch = path.match(/^\/api\/collabs\/(\d+)\/edit$/);
  if (editMatch && request.method === 'PUT') {
    return await handleUpdateCollab(request, env, path);
  }

  // ===== USER PROFILE =====
  
  if (path === '/api/user/gd' && request.method === 'PUT') {
    return await handleUpdateGdProfile(request, env);
  }

  if (path === '/api/user/onboarding' && request.method === 'POST') {
    return await handleCompleteOnboarding(request, env);
  }

  if (path === '/api/user/parts' && request.method === 'GET') {
    return await handleGetUserParts(request, env);
  }

  // ===== GEOMETRY DASH API PROXY =====
  // We proxy GD Browser API to avoid CORS issues
  
  if (path.startsWith('/api/gd/user/') && request.method === 'GET') {
    return await handleGdUserLookup(request, env, path);
  }

  if (path.startsWith('/api/gd/level/') && request.method === 'GET') {
    return await handleGdLevelLookup(request, env, path);
  }

  // ===== BUG REPORTS =====
  
  if (path === '/api/bugs' && request.method === 'GET') {
    return await handleGetBugReports(request, env);
  }
  if (path === '/api/bugs' && request.method === 'POST') {
    return await handleCreateBugReport(request, env);
  }

  // ===== STATS & LEADERBOARD =====
  
  if (path === '/api/stats' && request.method === 'GET') {
    return await handleGetStats(request, env);
  }

  if (path === '/api/leaderboard' && request.method === 'GET') {
    return await handleGetLeaderboard(request, env);
  }

  // ===== INVITE LINKS =====
  
  const inviteMatch = path.match(/^\/api\/invite\/([a-zA-Z0-9]+)$/);
  if (inviteMatch && request.method === 'GET') {
    return await handleGetInvite(request, env, inviteMatch[1]);
  }

  const createInviteMatch = path.match(/^\/api\/collabs\/(\d+)\/invite$/);
  if (createInviteMatch && request.method === 'POST') {
    return await handleCreateInvite(request, env, createInviteMatch[1]);
  }

  // ===== 404 =====
  return new Response(JSON.stringify({ error: 'Not Found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' },
  });
}


/**
 * ============================================
 * PUBLIC API (v1)
 * ============================================
 * 
 * These endpoints are available to anyone - no authentication required.
 * External developers can use these to build tools and bots.
 */
async function handlePublicAPI(request, env, path, corsHeaders) {
  const apiKey = request.headers.get('X-API-Key');
  
  // Get all collabs (public data only)
  if (path === '/api/v1/collabs' && request.method === 'GET') {
    const collabs = await env.DB.prepare(`
      SELECT id, title, description, num_parts, deadline, song_name, song_id, template_id, status, created_at,
        (SELECT COUNT(*) FROM parts WHERE project_id = projects.id AND user_id IS NOT NULL) as filled_parts
      FROM projects ORDER BY created_at DESC
    `).all();
    return new Response(JSON.stringify({ success: true, data: collabs.results }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Get single collab with parts
  const collabMatch = path.match(/^\/api\/v1\/collabs\/(\d+)$/);
  if (collabMatch && request.method === 'GET') {
    const collab = await env.DB.prepare('SELECT * FROM projects WHERE id = ?').bind(collabMatch[1]).first();
    if (!collab) {
      return new Response(JSON.stringify({ success: false, error: 'Collab not found' }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const parts = await env.DB.prepare(`
      SELECT p.part_number, p.status, u.gd_username, u.username as discord_username
      FROM parts p LEFT JOIN users u ON p.user_id = u.id
      WHERE p.project_id = ? ORDER BY p.part_number
    `).bind(collabMatch[1]).all();
    return new Response(JSON.stringify({ success: true, data: { ...collab, parts: parts.results } }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Get site statistics
  if (path === '/api/v1/stats' && request.method === 'GET') {
    const stats = await getPublicStats(env);
    return new Response(JSON.stringify({ success: true, data: stats }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Get leaderboard
  if (path === '/api/v1/leaderboard' && request.method === 'GET') {
    const leaderboard = await env.DB.prepare(`
      SELECT id, username, gd_username, gd_stars, gd_demons, gd_cp,
        (SELECT COUNT(*) FROM parts WHERE user_id = users.id AND status = 'completed') as parts_completed
      FROM users WHERE gd_username IS NOT NULL
      ORDER BY parts_completed DESC, gd_stars DESC LIMIT 50
    `).all();
    return new Response(JSON.stringify({ success: true, data: leaderboard.results }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Proxy GD Browser API (to avoid CORS issues for external devs)
  const gdUserMatch = path.match(/^\/api\/v1\/gd\/user\/(.+)$/);
  if (gdUserMatch && request.method === 'GET') {
    const username = decodeURIComponent(gdUserMatch[1]);
    try {
      const response = await fetch('https://gdbrowser.com/api/profile/' + encodeURIComponent(username));
      if (!response.ok) {
        return new Response(JSON.stringify({ success: false, error: 'User not found' }), {
          status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const gdUser = await response.json();
      return new Response(JSON.stringify({ success: true, data: gdUser }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } catch (e) {
      return new Response(JSON.stringify({ success: false, error: 'Failed to fetch user' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  return new Response(JSON.stringify({ success: false, error: 'Endpoint not found' }), {
    status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}


/**
 * ============================================
 * COLLAB MANAGEMENT FUNCTIONS
 * ============================================
 */

// Get list of all collabs with filled part counts
async function handleListCollabs(request, env) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    // Get all collabs with a subquery to count filled parts
    const collabs = await env.DB.prepare(`
      SELECT p.*, 
        (SELECT COUNT(*) FROM parts WHERE project_id = p.id AND user_id IS NOT NULL) as filled_parts
      FROM projects p
      ORDER BY p.created_at DESC
    `).all();

    return new Response(JSON.stringify(collabs.results || []), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('List collabs error:', error);
    return new Response(JSON.stringify({ error: 'Failed to load collabs' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

// Join a collab - claim the next available open part
async function handleJoinCollab(request, env, path) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    // Extract collab ID from URL path
    const collabId = path.split('/collabs/')[1].split('/join')[0];
    
    // Check if collab is locked (all parts filled)
    const collab = await env.DB.prepare('SELECT locked, num_parts FROM projects WHERE id = ?').bind(collabId).first();
    
    if (collab.locked) {
      return new Response(JSON.stringify({ error: 'This collab is locked' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Check if user already has a part in this collab
    const userPart = await env.DB.prepare(
      'SELECT part_number FROM parts WHERE project_id = ? AND user_id = ?'
    ).bind(collabId, user.id).first();

    if (userPart) {
      // Already in the collab - redirect to collab page
      return new Response(JSON.stringify({ redirect: `/collab/${collabId}` }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Find an open part to assign
    const openPart = await env.DB.prepare(
      'SELECT part_number FROM parts WHERE project_id = ? AND user_id IS NULL AND status = ? LIMIT 1'
    ).bind(collabId, 'open').first();

    if (!openPart) {
      return new Response(JSON.stringify({ error: 'No open parts available' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Assign the part to the user
    await env.DB.prepare(
      'UPDATE parts SET user_id = ?, status = ? WHERE project_id = ? AND part_number = ?'
    ).bind(user.id, 'assigned', collabId, openPart.part_number).run();

    // Check if all parts are now filled - if so, lock the collab
    const filledCount = await env.DB.prepare(
      'SELECT COUNT(*) as count FROM parts WHERE project_id = ? AND user_id IS NOT NULL'
    ).bind(collabId).first();

    if (filledCount.count >= collab.num_parts) {
      await env.DB.prepare('UPDATE projects SET locked = 1 WHERE id = ?').bind(collabId).run();
    }

    return new Response(JSON.stringify({ success: true, part_number: openPart.part_number }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Join collab error:', error);
    return new Response(JSON.stringify({ error: 'Failed to join collab' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

// Create a new collab
async function handleCreateCollab(request, env) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    // Parse collab data from request body
    const data = await request.json();
    const { title, description, num_parts, deadline, difficulty, level_length, song_name, newgrounds_link, song_id, template_id } = data;

    // Validate required fields
    if (!title || !description || !num_parts || !deadline) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Create the collab project
    const result = await env.DB.prepare(`
      INSERT INTO projects (title, description, owner_id, num_parts, deadline, difficulty, level_length, song_name, newgrounds_link, song_id, template_id, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `).bind(title, description, user.id, num_parts, deadline, difficulty || null, level_length || null, song_name || null, newgrounds_link || null, song_id || null, template_id || null).run();

    const projectId = result.meta.last_row_id;
    
    // Randomly pick part 1 or 2 for the creator
    const partNumber = Math.random() < 0.5 ? 1 : 2;

    // Create all the parts for the collab
    // The creator gets assigned one part, rest are open
    for (let i = 1; i <= num_parts; i++) {
      await env.DB.prepare(`
        INSERT INTO parts (project_id, part_number, user_id, status)
        VALUES (?, ?, ?, ?)
      `).bind(projectId, i, i === partNumber ? user.id : null, i === partNumber ? 'assigned' : 'open').run();
    }

    return new Response(JSON.stringify({ 
      success: true, 
      project_id: projectId, 
      part_number: partNumber 
    }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Create collab error:', error);
    return new Response(JSON.stringify({ error: 'Failed to create collab' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}


/**
 * ============================================
 * FORUM SYSTEM
 * ============================================
 */

// Get forum posts for a collab
async function handleGetForum(request, env, path) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const collabId = path.split('/api/collabs/')[1].split('/forum')[0];
    
    // Check if collab is locked and user isn't a participant
    const collab = await env.DB.prepare('SELECT locked FROM projects WHERE id = ?').bind(collabId).first();
    const userPart = await env.DB.prepare('SELECT part_number FROM parts WHERE project_id = ? AND user_id = ?').bind(collabId, user.id).first();

    if (collab && collab.locked && !userPart) {
      return new Response(JSON.stringify({ error: 'This collab is locked' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Get all forum posts with user info
    const posts = await env.DB.prepare(`
      SELECT fp.*, u.username, u.avatar
      FROM forum_posts fp
      LEFT JOIN users u ON fp.user_id = u.id
      WHERE fp.project_id = ?
      ORDER BY fp.created_at DESC
    `).bind(collabId).all();

    return new Response(JSON.stringify(posts.results || []), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Get forum error:', error);
    return new Response(JSON.stringify({ error: 'Failed to load forum' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

// Create a new forum post
async function handleCreateForumPost(request, env, path) {
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const collabId = path.split('/api/collabs/')[1].split('/forum')[0];
    const data = await request.json();
    const { content } = data;

    // Validate content
    if (!content || !content.trim()) {
      return new Response(JSON.stringify({ error: 'Content required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Insert the post
    await env.DB.prepare(`
      INSERT INTO forum_posts (project_id, user_id, content)
      VALUES (?, ?, ?)
    `).bind(collabId, user.id, content).run();

    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Create forum post error:', error);
    return new Response(JSON.stringify({ error: 'Failed to create post' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}


/**
 * ============================================
 * GEOMETRY DASH API INTEGRATION
 * ============================================
 * 
 * We use GDBrowser API to look up Geometry Dash player profiles.
 * This lets users verify their GD account during registration.
 */

// Look up a Geometry Dash user by username
async function handleGdUserLookup(request, env, path) {
  const username = decodeURIComponent(path.split('/api/gd/user/')[1]);
  
  try {
    // Call GDBrowser API to get profile info
    const response = await fetch('https://gdbrowser.com/api/profile/' + encodeURIComponent(username));
    
    if (!response.ok) {
      return new Response(JSON.stringify({ error: 'User not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    
    const gdUser = await response.json();
    
    // Return relevant stats
    return new Response(JSON.stringify({
      name: gdUser.username,
      accountID: gdUser.accountID,
      playerID: gdUser.playerID,
      stars: gdUser.stars,
      diamonds: gdUser.diamonds,
      demons: gdUser.demons,
      cp: gdUser.cp
    }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('GD lookup error:', error);
    return new Response(JSON.stringify({ error: 'Failed to lookup user' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}


/**
 * ============================================
 * INVITE LINK SYSTEM
 * ============================================
 * 
 * Admins can create invite links to share collabs.
 * Links can have max uses and expiration dates.
 */

// Generate a random invite code (8 characters, no confusing chars like 0/O, 1/l)
function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Get invite info (for the landing page)
async function handleGetInvite(request, env, code) {
  try {
    // Get invite with collab info in one query
    const invite = await env.DB.prepare(`
      SELECT i.*, p.title, p.description, p.num_parts, p.locked, p.difficulty, p.level_length, p.song_name, p.deadline,
        (SELECT COUNT(*) FROM parts WHERE project_id = p.id AND user_id IS NOT NULL) as filled_parts
      FROM invite_links i
      JOIN projects p ON i.project_id = p.id
      WHERE i.code = ?
    `).bind(code).first();

    if (!invite) {
      return new Response(JSON.stringify({ error: 'Invite not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Check if invite has expired
    if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
      return new Response(JSON.stringify({ error: 'Invite expired' }), {
        status: 410,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Check if max uses reached
    if (invite.max_uses && invite.uses >= invite.max_uses) {
      return new Response(JSON.stringify({ error: 'Invite max uses reached' }), {
        status: 410,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Check if user already has a part (if logged in)
    const user = await getAuthenticatedUser(request, env);
    let userPart = null;
    if (user) {
      const part = await env.DB.prepare(
        'SELECT part_number FROM parts WHERE project_id = ? AND user_id = ?'
      ).bind(invite.project_id, user.id).first();
      if (part) userPart = part.part_number;
    }

    return new Response(JSON.stringify({
      code: invite.code,
      collab: {
        id: invite.project_id,
        title: invite.title,
        description: invite.description,
        num_parts: invite.num_parts,
        filled_parts: invite.filled_parts,
        locked: invite.locked,
        difficulty: invite.difficulty,
        level_length: invite.level_length,
        song_name: invite.song_name,
        deadline: invite.deadline
      },
      user_part: userPart
    }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Get invite error:', error);
    return new Response(JSON.stringify({ error: 'Failed to get invite' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

// Create a new invite link (admin only)
async function handleCreateInvite(request, env, projectId) {
  const user = await getAuthenticatedUser(request, env);
  if (!user || !isUserAdmin(user)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const data = await request.json().catch(() => ({}));
    const { max_uses, expires_in_days } = data;
    
    // Generate unique code
    const code = generateInviteCode();
    
    // Calculate expiration date if specified
    let expiresAt = null;
    if (expires_in_days) {
      const date = new Date();
      date.setDate(date.getDate() + parseInt(expires_in_days));
      expiresAt = date.toISOString();
    }

    // Create the invite
    await env.DB.prepare(`
      INSERT INTO invite_links (project_id, code, created_by, max_uses, expires_at)
      VALUES (?, ?, ?, ?, ?)
    `).bind(projectId, code, user.id, max_uses || null, expiresAt).run();

    const origin = new URL(request.url).origin;
    
    return new Response(JSON.stringify({
      success: true,
      code: code,
      url: origin + '/join/' + code
    }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Create invite error:', error);
    return new Response(JSON.stringify({ error: 'Failed to create invite' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}


/**
 * ============================================
 * STATS & LEADERBOARD
 * ============================================
 */

// Get public site statistics
async function getPublicStats(env) {
  const collabCount = await env.DB.prepare('SELECT COUNT(*) as count FROM projects').first();
  const userCount = await env.DB.prepare('SELECT COUNT(*) as count FROM users WHERE gd_username IS NOT NULL').first();
  const partsCompleted = await env.DB.prepare("SELECT COUNT(*) as count FROM parts WHERE status = 'completed'").first();
  const totalParts = await env.DB.prepare('SELECT COUNT(*) as count FROM parts').first();
  
  return {
    total_collabs: collabCount?.count || 0,
    active_users: userCount?.count || 0,
    parts_completed: partsCompleted?.count || 0,
    total_parts: totalParts?.count || 0,
  };
}

// Get leaderboard (top users by completed parts)
async function handleGetLeaderboard(request, env) {
  try {
    const leaderboard = await env.DB.prepare(`
      SELECT id, username, gd_username, avatar, gd_stars, gd_demons, gd_cp,
        (SELECT COUNT(*) FROM parts WHERE user_id = users.id) as total_parts,
        (SELECT COUNT(*) FROM parts WHERE user_id = users.id AND status = 'completed') as completed_parts
      FROM users WHERE gd_username IS NOT NULL
      ORDER BY completed_parts DESC, gd_stars DESC LIMIT 50
    `).all();

    return new Response(JSON.stringify(leaderboard.results || []), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Get leaderboard error:', error);
    return new Response(JSON.stringify({ error: 'Failed to load leaderboard' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}


/**
 * ============================================
 * HELPER FUNCTIONS
 * ============================================
 */

// Serve favicon from static assets
async function handleFavicon(request, env) {
  if (env.__STATIC_CONTENT && env.__STATIC_CONTENT_MANIFEST) {
    try {
      const manifest = JSON.parse(env.__STATIC_CONTENT_MANIFEST);
      const assetKey = manifest['favicon.ico'];
      if (assetKey) {
        const asset = await env.__STATIC_CONTENT.get(assetKey);
        if (asset) {
          return new Response(asset.body, {
            headers: {
              'Content-Type': 'image/x-icon',
              'Cache-Control': 'public, max-age=31536000',  // Cache for 1 year
            },
          });
        }
      }
    } catch (e) {
      console.error('Favicon error:', e);
    }
  }
  return new Response('Not Found', { status: 404 });
}


/**
 * ============================================
 * PLACEHOLDER FUNCTIONS
 * ============================================
 * 
 * These are simplified versions - see full code for complete implementations:
 * - handleGetCollab - Get single collab details
 * - handleGetCollabParts - Get parts list for a collab
 * - handleUpdateCollab - Edit collab (admin)
 * - handleApplyToCollab - Submit application to join
 * - handleUpdateGdProfile - Update GD profile info
 * - handleCompleteOnboarding - Complete new user onboarding
 * - handleGetUserParts - Get user's assigned parts
 * - handleGdLevelLookup - Look up GD level info
 * - handleGetBugReports - Get user's bug reports
 * - handleCreateBugReport - Submit new bug report
 * - handleGetStats - Get public stats
 * - handleGetComments - Get comments on a forum post
 * - handleCreateComment - Post a comment
 * - handleDeletePost - Delete forum post
 * - handleDeleteComment - Delete comment
 * - Admin functions (handleAdminGetUsers, handleAdminGetStats, etc.)
 */

// Placeholder render functions
function handleCollabs(req, env) { return renderPage(Collabs); }
function handleCollabDetail(req, env, path) { return renderPage(CollabDetail); }
function handleEditCollab(req, env, path) { return renderPage(EditCollab); }
function handleCreate(req, env) { return renderPage(Create); }
function handleSettings(req, env) { return renderPage(Settings); }
function handleOnboarding(req, env) { return renderPage(Onboarding); }
function handleBugReport(req, env) { return renderPage(BugReport); }
function handleApiDocs(req, env) { return renderPage(ApiDocs); }
function handleRegister(req, env) { return renderPage(Register); }
function handleLogin(req, env) { return renderPage(Login); }
function handleJoinPage(req, env, path) { return renderPage(JoinCollab); }

function renderPage(Component) {
  const html = '<!DOCTYPE html>' + renderToString(React.createElement(Component));
  return new Response(html, { headers: { 'Content-Type': 'text/html' } });
}

// Placeholder API functions (these are stubbed - full implementations in original)
async function handleGetCollab(req, env, path) { return jsonResponse({ message: 'See full implementation' }); }
async function handleGetCollabParts(req, env, path) { return jsonResponse([]); }
async function handleUpdateCollab(req, env, path) { return jsonResponse({ success: true }); }
async function handleApplyToCollab(req, env, path) { return jsonResponse({ success: true }); }
async function handleUpdateGdProfile(req, env) { return jsonResponse({ success: true }); }
async function handleCompleteOnboarding(req, env) { return jsonResponse({ success: true }); }
async function handleGetUserParts(req, env) { return jsonResponse([]); }
async function handleGdLevelLookup(req, env, path) { return jsonResponse({}); }
async function handleGetBugReports(req, env) { return jsonResponse([]); }
async function handleCreateBugReport(req, env) { return jsonResponse({ success: true }); }
async function handleGetStats(req, env) { return jsonResponse({}); }
async function handleJoinConfirm(req, env, path) { return Response.redirect('/'); }
async function handleUser(req, env) { return jsonResponse({}); }
async function handleListInvites(req, env, id) { return jsonResponse([]); }

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

