# StudyNova — AI Student Assistant
## MVP Development and Deployment with Vibe Coding

**Student:** [Your name]  
**Batch/Roll number:** [Your batch or roll number]  
**GitHub:** [Paste your repository URL]  
**Live deployment:** [Paste your Cloudflare Pages URL after deployment]

### Problem and objective
Students need a single workspace to manage academic deadlines, capture study notes, practice active recall and get academic support. StudyNova addresses that problem using an integrated productivity dashboard and AI tutor.

### Features
- Dashboard with assignment progress, note count, focus time and flashcard count.
- Assignment CRUD, priority, due dates, search and completion filtering.
- Note CRUD and search.
- Flashcard creation, editing, Q&A reveal, review and mastery tracking.
- Pomodoro timer and completed focus-session history.
- Local demonstration mode and cloud authentication/data modes.
- AI tutor via OpenRouter when configured.
- Responsive interface with an animated CSS orbital illustration and navy, pink and white colors.
- JSON export of the student's current workspace.

### Technology stack
| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, JavaScript ES modules |
| Backend | Cloudflare Pages Functions (JavaScript); Node.js local development |
| Authentication | Supabase Auth (email/password) |
| Database | Supabase PostgreSQL with row-level security |
| AI integration | OpenRouter Chat Completions API, server-side |
| Deployment | Cloudflare Pages (manual deployment) |
| Version control | Git/GitHub (manual submission) |

### Architecture and request flow

```
Student browser
   |-- HTML/CSS/JS dashboard
   |-- Supabase Auth -> authenticated session
   |-- Supabase REST -> PostgreSQL student_records (per-user RLS)
   |-- POST /api/chat + bearer token
           |-- Cloudflare Pages Function
           |-- Validate session with Supabase Auth
           |-- OpenRouter Chat Completions API
           |-- Return tutor response to browser
   '-- Local demo: browser localStorage + labeled example responses
```

### Database design
The student_records table contains id (UUID primary key), user_id (foreign key to auth.users), kind (task/note/card/focus), payload (JSONB), and created_at. Row-level security grants authenticated students access only to their own rows. Payload keys correspond to the record type.

### Implementation approach
The application uses modular frontend code, separate data services, and a server-side AI proxy. The local demo allows the workflow to be evaluated before integrating external services. Automated unit tests cover local statistics, mocked provider behavior, and API input/auth validation.

### Deployment and verification
Follow README.md to configure Supabase, select an OpenRouter model, add server-only environment variables, upload the repository to GitHub, and deploy with Cloudflare Pages. Real credentials and public deployment must be supplied manually. Complete the checklist and replace the submission placeholders after testing the live service.

### Security considerations and limitations
Supabase RLS protects user records. The OpenRouter key is not stored in frontend code. Authentication is required for AI requests; the backend validates input size and roles. AI responses may be inaccurate. For production, add distributed rate limiting, usage monitoring, account recovery improvements, and a spending cap. Cloud-mode operations and the live AI provider require credentials before real end-to-end behavior can be verified.
