import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const demoPassword = process.env.SR_DEMO_PASSWORD ?? 'SiteResolve2026'

const demoUsers = [
  { id: 'usr-admin', org: 'org-platform', role: 'super', profile: 'admin', name: 'SiteResolve Admin', email: 'admin@siteresolve.test', organization: 'SiteResolve' },
  { id: 'usr-manager', org: 'org-platform', role: 'manager', profile: 'manager', name: 'Property Manager', email: 'manager@siteresolve.test', organization: 'SiteResolve' },
  { id: 'usr-coordinator', org: 'org-platform', role: 'coordinator', profile: 'coordinator', name: 'Service Coordinator', email: 'coordinator@siteresolve.test', organization: 'SiteResolve' },
  { id: 'usr-tech', org: 'org-platform', role: 'technician', profile: 'tech-1', name: 'Rahim Hasan', email: 'rahim@example.test', organization: 'SiteResolve' },
  { id: 'usr-resident', org: 'org-platform', role: 'resident', profile: 'resident-1', name: 'Nadia Rahman', email: 'nadia@example.test', organization: 'SiteResolve' },
] as const

const demoState = {
  tickets: [
    { id: 'SR-1001', title: 'Water leakage in bathroom', description: 'Water is leaking below the sink.', resident: 'resident-1', unit: 'A-204', category: 'Plumbing', priority: 'High', status: 'In progress', tech: 'tech-1', preferred: 'Morning', progress: 45, updates: [{ at: '28 Dec 2026, 10:30', by: 'Rahim Hasan', text: 'Leak inspection started' }], files: [] },
  ],
  residents: [{ id: 'resident-1', name: 'Nadia Rahman', unit: 'A-204', status: 'Active' }],
  techs: [{ id: 'tech-1', name: 'Rahim Hasan', status: 'Available' }],
  budgets: [],
  notices: [],
  buildings: [{ id: 'building-1', name: 'North Tower' }],
  orgs: [{ id: 'org-platform', name: 'SiteResolve', units: 24, status: 'Active' }],
  plans: [{ id: 'plan-business', name: 'Business', price: 49, status: 'Active' }],
  platformNotices: [],
  audit: [],
}

let revision = 1
let sessions = new Map<string, (typeof demoUsers)[number]>()

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'siteresolve-demo-api',
      configureServer(server) {
        server.middlewares.use('/api', (request, response, next) => {
          const send = (status: number, body: object) => {
            response.statusCode = status
            response.setHeader('Content-Type', 'application/json')
            response.end(JSON.stringify(body))
          }
          const url = request.url?.split('?')[0] ?? ''
          const cookie = request.headers.cookie ?? ''
          const sessionId = cookie.split(';').map((item) => item.trim()).find((item) => item.startsWith('siteresolve_session='))?.slice('siteresolve_session='.length)
          const currentUser = sessionId ? sessions.get(sessionId) : undefined

          if (request.method === 'POST' && url === '/login') {
            let raw = ''
            request.setEncoding('utf8')
            request.on('data', (chunk) => { raw += chunk })
            request.on('end', () => {
              try {
                const credentials = JSON.parse(raw) as { email?: string; password?: string }
                const email = credentials.email?.trim().toLowerCase()
                const user = demoUsers.find((item) => item.email.toLowerCase() === email)
                if (!user || credentials.password !== demoPassword) {
                  send(401, { error: 'Invalid email or password' })
                  return
                }
                const newSessionId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
                sessions.set(newSessionId, user)
                response.setHeader('Set-Cookie', `siteresolve_session=${newSessionId}; Path=/; HttpOnly; SameSite=Lax`)
                send(200, { ok: true })
              } catch {
                send(400, { error: 'Invalid login request' })
              }
            })
            return
          }

          if (request.method === 'POST' && url === '/logout') {
            if (sessionId) sessions.delete(sessionId)
            response.setHeader('Set-Cookie', 'siteresolve_session=; Path=/; Max-Age=0')
            send(200, { ok: true })
            return
          }

          if (!currentUser) {
            send(401, { error: 'Sign in required' })
            return
          }

          if (request.method === 'GET' && url === '/state') {
            send(200, { revision, user: currentUser, state: demoState })
            return
          }

          if (request.method === 'POST' && url === '/state') {
            let raw = ''
            request.setEncoding('utf8')
            request.on('data', (chunk) => { raw += chunk })
            request.on('end', () => {
              try {
                const update = JSON.parse(raw) as { revision?: number; changes?: { collection: keyof typeof demoState; id: string; value: unknown }[] }
                if (update.revision !== revision) {
                  send(409, { error: 'Workspace changed. Refresh and try again.' })
                  return
                }
                revision += 1
                for (const change of update.changes ?? []) {
                  const collection = demoState[change.collection]
                  if (!Array.isArray(collection)) continue
                  const index = collection.findIndex((item) => 'id' in item && item.id === change.id)
                  if (index >= 0) Object.assign(collection[index], change.value)
                  else (collection as unknown[]).push(change.value)
                }
                send(200, { revision, user: currentUser, state: demoState })
              } catch {
                send(400, { error: 'Invalid workspace update' })
              }
            })
            return
          }

          next()
        })
      },
    },
  ],
})