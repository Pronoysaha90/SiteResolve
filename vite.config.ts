import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const demoPassword = process.env.SR_DEMO_PASSWORD ?? 'SiteResolve2026'

const demoUsers = [
  { id: 'usr-admin', org: 'org-platform', role: 'super', profile: 'admin', name: 'SiteResolve Admin', email: 'admin@siteresolve.test', organization: 'SiteResolve', phone: '01700-000001' },
  { id: 'usr-manager', org: 'org-platform', role: 'manager', profile: 'manager', name: 'Property Manager', email: 'manager@siteresolve.test', organization: 'SiteResolve', phone: '01700-000002' },
  { id: 'usr-coordinator', org: 'org-platform', role: 'coordinator', profile: 'coordinator', name: 'Service Coordinator', email: 'coordinator@siteresolve.test', organization: 'SiteResolve', phone: '01700-000003' },
  { id: 'usr-tech', org: 'org-platform', role: 'technician', profile: 'tech-1', name: 'Rahim Hasan', email: 'rahim@example.test', organization: 'SiteResolve', phone: '01711-223344' },
  { id: 'usr-resident', org: 'org-platform', role: 'resident', profile: 'resident-1', name: 'Nadia Rahman', email: 'nadia@example.test', organization: 'SiteResolve', phone: '01811-556677' },
] as const

type AnyRecord = { id: string; [key: string]: unknown }

const demoState: Record<string, AnyRecord[]> = {
  tickets: [
    {
      id: 'SR-1001',
      buildingId: 'building-1',
      title: 'Water leakage in bathroom sink',
      description: 'Water is dripping continuously below the master bathroom basin cabinet.',
      resident: 'resident-1',
      unit: 'A-204',
      category: 'Plumbing',
      priority: 'High',
      status: 'In progress',
      tech: 'tech-1',
      preferred: 'Morning (9 AM – 12 PM)',
      entryPermission: true,
      progress: 55,
      createdAt: '28 Dec 2026, 09:15',
      aiTriage: {
        category: 'Plumbing',
        priority: 'High',
        summary: 'Active under-sink pipe leak; risks cabinet damage if left unsealed.',
        safetyFlag: false,
        confidence: 92,
      },
      updates: [
        { at: '28 Dec 2026, 09:15', by: 'Nadia Rahman', role: 'resident', text: 'Submitted request with issue photo.' },
        { at: '28 Dec 2026, 09:30', by: 'Property Manager', role: 'manager', text: 'Reviewed and forwarded to Service Hub.', internal: true },
        { at: '28 Dec 2026, 10:30', by: 'Rahim Hasan', role: 'technician', text: 'Leak inspection started. P-trap gasket needs replacement.' },
      ],
      files: [{ id: 'MED-1', name: 'sink-leak-before.jpg', type: 'image', kind: 'before' }],
    },
    {
      id: 'SR-1002',
      buildingId: 'building-1',
      title: 'Corridor switchboard flickering',
      description: 'The main light switch outside flat B-301 sparks slightly when turned on.',
      resident: 'resident-2',
      unit: 'B-301',
      category: 'Electrical',
      priority: 'Pending AI triage',
      status: 'Submitted',
      tech: '',
      preferred: 'Afternoon (12 PM – 4 PM)',
      entryPermission: true,
      progress: 0,
      createdAt: '28 Dec 2026, 14:10',
      safetyFlag: true,
      updates: [
        { at: '28 Dec 2026, 14:10', by: 'Tanvir Ahmed', role: 'resident', text: 'Submitted urgent switchboard spark report.' },
      ],
      files: [{ id: 'MED-2', name: 'switchboard.jpg', type: 'image', kind: 'issue' }],
    },
    {
      id: 'SR-1003',
      buildingId: 'building-2',
      title: 'Bedroom AC not cooling properly',
      description: 'Split AC runs continuously but room temperature stays above 27°C.',
      resident: 'resident-1',
      unit: 'A-204',
      category: 'AC & Appliance',
      priority: 'Medium',
      status: 'Completed',
      tech: 'tech-3',
      preferred: 'Evening (4 PM – 8 PM)',
      entryPermission: false,
      progress: 90,
      createdAt: '27 Dec 2026, 16:40',
      aiTriage: {
        category: 'AC & Appliance',
        priority: 'Medium',
        summary: 'Likely low refrigerant or clogged indoor filter.',
        safetyFlag: false,
        confidence: 88,
      },
      updates: [
        { at: '27 Dec 2026, 16:40', by: 'Nadia Rahman', role: 'resident', text: 'AC cooling issue reported.' },
        { at: '28 Dec 2026, 11:00', by: 'Kamal Hossain', role: 'technician', text: 'Cleaned filter coil and refilled R32 gas. Ready for verification.' },
      ],
      files: [{ id: 'MED-3', name: 'ac-filter-after.jpg', type: 'image', kind: 'after' }],
    },
    {
      id: 'SR-1004',
      buildingId: 'building-1',
      title: 'Main door lock jammed',
      description: 'Key turns halfway and gets stuck inside the main entry lock.',
      resident: 'resident-2',
      unit: 'B-301',
      category: 'Carpentry',
      priority: 'Medium',
      status: 'Closed',
      tech: 'tech-1',
      preferred: 'Anytime',
      entryPermission: true,
      progress: 100,
      rating: 5,
      createdAt: '24 Dec 2026, 11:20',
      updates: [
        { at: '24 Dec 2026, 15:00', by: 'Rahim Hasan', role: 'technician', text: 'Replaced lock cylinder and tested spare keys.' },
        { at: '24 Dec 2026, 18:10', by: 'Tanvir Ahmed', role: 'resident', text: 'Confirmed fixed and rated 5/5.' },
      ],
      files: [],
    },
  ],
  residents: [
    { id: 'resident-1', name: 'Nadia Rahman', email: 'nadia@example.test', phone: '01811-556677', unit: 'A-204', buildingId: 'building-1', status: 'Approved', idDoc: 'nid-nadia.pdf', agreementDoc: 'lease-a204.pdf', joinedAt: '12 Oct 2026' },
    { id: 'resident-2', name: 'Tanvir Ahmed', email: 'tanvir@example.test', phone: '01722-998877', unit: 'B-301', buildingId: 'building-1', status: 'Approved', idDoc: 'nid-tanvir.pdf', agreementDoc: 'lease-b301.pdf', joinedAt: '05 Nov 2026' },
    { id: 'resident-3', name: 'Farhana Islam', email: 'farhana@example.test', phone: '01911-334455', unit: 'C-102', buildingId: 'building-2', status: 'Pending', idDoc: 'nid-farhana.pdf', agreementDoc: 'lease-c102.pdf', joinedAt: '28 Dec 2026' },
  ],
  techs: [
    { id: 'tech-1', name: 'Rahim Hasan', email: 'rahim@example.test', phone: '01711-223344', unit: 'Plumbing, Carpentry', skills: ['Plumbing', 'Water Supply', 'Carpentry'], status: 'Busy', rating: 4.8, completedJobs: 19, buildingExp: ['building-1', 'building-2'] },
    { id: 'tech-2', name: 'Sajib Mia', email: 'sajib@example.test', phone: '01733-445566', unit: 'Electrical, Gas', skills: ['Electrical', 'Gas', 'Internet & Security'], status: 'Free', rating: 4.9, completedJobs: 14, buildingExp: ['building-1'] },
    { id: 'tech-3', name: 'Kamal Hossain', email: 'kamal@example.test', phone: '01755-667788', unit: 'AC & Appliance', skills: ['AC & Appliance', 'Electrical', 'Lift & Common Area'], status: 'Free', rating: 4.6, completedJobs: 22, buildingExp: ['building-2'] },
  ],
  budgets: [
    {
      id: 'PR-201',
      ticket: 'SR-1001',
      requestedBy: 'Rahim Hasan',
      status: 'Submitted',
      payer: 'Owner',
      items: [
        { name: 'Brass P-Trap Gasket Set', qty: 1, price: 650 },
        { name: 'PTFE Seal Tape', qty: 2, price: 80 },
      ],
      labor: 500,
      memoRef: 'MEMO-4412',
      paid: false,
      at: '28 Dec 2026, 11:05',
    },
    {
      id: 'PR-200',
      ticket: 'SR-1004',
      requestedBy: 'Rahim Hasan',
      status: 'Paid',
      payer: 'Tenant',
      items: [{ name: 'Euro Lock Cylinder 70mm', qty: 1, price: 1450 }],
      labor: 400,
      memoRef: 'MEMO-4398',
      receiptRef: 'RCPT-8821',
      paid: true,
      at: '24 Dec 2026, 14:40',
    },
  ],
  notices: [
    {
      id: 'NTC-101',
      title: 'Overhead water tank cleaning',
      body: 'Water supply in North Tower will pause briefly on Friday from 9:00 AM to 11:30 AM for routine maintenance.',
      at: '28 Dec 2026, 08:30',
      channel: 'Both',
      targets: ['All residents'],
      author: 'Property Manager',
      read: ['resident-1'],
      media: [],
    },
  ],
  buildings: [
    { id: 'building-1', name: 'North Tower', code: 'SR-NORTH-26', address: 'House 14, Road 7, Dhanmondi', floors: 6, units: 24, orgId: 'org-platform' },
    { id: 'building-2', name: 'South Courtyard', code: 'SR-SOUTH-26', address: 'House 28, Road 12, Banani', floors: 4, units: 16, orgId: 'org-platform' },
  ],
  orgs: [
    { id: 'org-platform', name: 'SiteResolve Properties', code: 'ORG-001', manager: 'Property Manager', units: 40, status: 'Active' },
    { id: 'org-green', name: 'Greenview Estates', code: 'ORG-002', manager: 'Arif Chowdhury', units: 32, status: 'Trial' },
  ],
  plans: [
    { id: 'plan-starter', name: 'Starter', price: 1990, maxUnits: 20, status: 'Active' },
    { id: 'plan-business', name: 'Business', price: 4990, maxUnits: 80, status: 'Active' },
    { id: 'plan-enterprise', name: 'Enterprise', price: 9900, maxUnits: 250, status: 'Active' },
  ],
  invoices: [
    { id: 'INV-301', org: 'SiteResolve Properties', plan: 'Business', amount: 4990, period: 'Dec 2026', status: 'Paid' },
    { id: 'INV-302', org: 'Greenview Estates', plan: 'Starter', amount: 1990, period: 'Dec 2026', status: 'Pending' },
  ],
  platformNotices: [],
  audit: [
    { id: 'AUD-1', at: '28 Dec 2026, 09:30', by: 'Property Manager', text: 'Forwarded SR-1001 to Service Hub.', category: 'ticket' },
    { id: 'AUD-2', at: '28 Dec 2026, 10:30', by: 'Rahim Hasan', text: 'Started repair work on SR-1001.', category: 'ticket' },
    { id: 'AUD-3', at: '28 Dec 2026, 11:05', by: 'Rahim Hasan', text: 'Submitted purchase memo PR-201 for SR-1001.', category: 'purchase' },
  ],
}

let revision = 1
const sessions = new Map<string, (typeof demoUsers)[number]>()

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

          if (request.method === 'POST' && url === '/signup') {
            let raw = ''
            request.setEncoding('utf8')
            request.on('data', (chunk) => { raw += chunk })
            request.on('end', () => {
              try {
                const body = JSON.parse(raw) as { buildingCode?: string; name?: string; phone?: string; email?: string; unit?: string; idDoc?: string; agreementDoc?: string }
                const code = body.buildingCode?.trim().toUpperCase()
                const building = demoState.buildings.find((b) => String(b.code ?? '').toUpperCase() === code)
                if (!building) {
                  send(400, { error: 'Invalid Building Code. Try SR-NORTH-26 or SR-SOUTH-26.' })
                  return
                }
                const resident: AnyRecord = {
                  id: `resident-${Date.now().toString(36)}`,
                  name: body.name?.trim() || 'New Resident',
                  email: body.email?.trim() || '',
                  phone: body.phone?.trim() || '',
                  unit: body.unit?.trim() || '',
                  buildingId: building.id,
                  status: 'Pending',
                  idDoc: body.idDoc || 'id-uploaded.pdf',
                  agreementDoc: body.agreementDoc || 'agreement-uploaded.pdf',
                  joinedAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
                }
                demoState.residents.unshift(resident)
                demoState.audit.unshift({
                  id: `AUD-${Date.now().toString(36)}`,
                  at: new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
                  by: String(resident.name),
                  text: `New resident signup (${resident.unit}, ${building.name}) awaiting manager approval.`,
                  category: 'resident',
                })
                revision += 1
                send(201, { ok: true, resident })
              } catch {
                send(400, { error: 'Invalid signup request' })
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
                const update = JSON.parse(raw) as {
                  revision?: number
                  changes?: { collection: string; id: string; value?: AnyRecord; op?: 'upsert' | 'delete' }[]
                }
                if (update.revision !== revision) {
                  send(409, { error: 'Workspace changed. Refresh and try again.' })
                  return
                }
                revision += 1
                for (const change of update.changes ?? []) {
                  const collection = demoState[change.collection]
                  if (!Array.isArray(collection)) continue
                  const index = collection.findIndex((item) => item.id === change.id)
                  if (change.op === 'delete' || change.value === null) {
                    if (index >= 0) collection.splice(index, 1)
                  } else if (change.value) {
                    if (index >= 0) Object.assign(collection[index], change.value)
                    else collection.unshift(change.value)
                  }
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
