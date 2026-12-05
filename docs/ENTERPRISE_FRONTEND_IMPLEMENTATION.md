# OmniClaim Enterprise — Frontend Implementation Guide (39 Next.js Routes)

All 11 new enterprise modules are implemented in `apps/web/app/` using **Next.js 15.1.6**, **React 19**, **DevExtreme DataGrid 26.1.7**, `RequirePageAccess`, `useToast()`, and all **6 white-surface enterprise themes** (`Default`, `Royal Azure`, `Ocean Breeze`, `Royal Amethyst`, `Emerald Grove`, `Sunset Amber`):

- `/analytics` — Executive KPIs, CSV/XLSX/PDF export triggers, Export Job audit history
- `/workflows` — Workflow definitions, multi-stage triggers, Approve/Reject/Escalate actions
- `/communications` — Multilingual templates (`en`/`gu`/`hi`), delivery logs, manual retry
- `/documents` — Versioned Managed Documents, Verify/Reject workflow
- `/fraud-investigations` — SIU investigation cases, human decision overrides
- `/security` — Active user sessions (`RefreshToken`), session revocation, `SecurityAuditLog` events
- `/integrations` — Hashed API keys (plaintext shown once), SSRF-safe outbound webhooks & deliveries
- `/feature-flags` — Feature flags with rollout %, `SystemConfigHistory` & rollback
- `/observability` — Live PostgreSQL latency, Redis mode, Node heap, AI dead-letter queue
- `/imports` — Bulk JSON/CSV validation & transactional commit for Garages/Parts
- `/backups` — Backup & DR verification snapshots (`RPO 15m / RTO 60m`)
