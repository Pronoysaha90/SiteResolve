# SiteResolve Entity Relationship Diagram (ERD)

Rendered natively by GitHub, VS Code, and Antigravity Markdown preview.

```mermaid
erDiagram
  Organization ||--o{ Building : owns
  Organization ||--o{ User : contains
  Organization ||--o{ Invoice : billed
  SubscriptionPlan ||--o{ Invoice : defines

  Building ||--o{ Flat : has
  Building ||--o{ User : scopes
  Building ||--o{ Ticket : scopes
  Building ||--o{ Notice : broadcasts
  Building ||--o{ Notification : scopes
  Building ||--o{ InventoryItem : stocks
  Building ||--o{ Vendor : contracts
  Building ||--o{ MaintenanceSchedule : schedules
  Building ||--o{ AuditLog : logs

  Flat ||--o{ Occupancy : tracks
  User ||--o{ Occupancy : occupies
  User ||--o{ Document : uploads_private
  User ||--o{ RefreshSession : holds
  User ||--o| TechnicianProfile : has_profile

  User ||--o{ Ticket : reports
  User ||--o{ Ticket : assigned_to
  Vendor ||--o{ Ticket : external_fix

  Ticket ||--o{ TicketMedia : attaches_cloudinary
  Ticket ||--o{ TicketUpdate : logs_comments
  Ticket ||--o{ Assignment : tracks_scores
  Ticket ||--o{ Appointment : schedules
  Ticket ||--o{ PurchaseRequest : costs
  Ticket ||--o{ ChatMessage : links

  TechnicianProfile ||--o{ Assignment : receives
  TechnicianProfile ||--o{ Appointment : attends

  PurchaseRequest ||--o{ PurchaseItem : itemizes
  Notice ||--o{ NoticeMedia : attaches_cloudinary
  Notice ||--o{ NoticeRead : read_by
  User ||--o{ NoticeRead : reads
  User ||--o{ Notification : receives
  User ||--o{ ChatMessage : chats
```

## Key Architectural Rules
- **Tenant Isolation**: Every building-scoped table carries `buildingId`. Backend always derives `buildingId` from the authenticated user's token, never from request bodies.
- **Zero Binary Files in DB**: All images/videos live in **Cloudinary**; PostgreSQL stores only `url`, `publicId`, `resourceType`, `deliveryType`, `mimeType`, and `sizeBytes`.
- **Private Docs**: `Document` rows (NID / Rental Agreement) use `deliveryType = AUTHENTICATED` and are served only via short-lived signed URLs.
- **AI Priority Rule**: Residents never choose priority; new tickets default to `PENDING_AI_TRIAGE`.
