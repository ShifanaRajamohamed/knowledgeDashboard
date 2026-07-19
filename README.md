# API Cortex — AI Knowledge Base & Automation Dashboard

> A full-stack enterprise platform that unifies document search, AI-powered Q&A, and no-code workflow automation in one premium dashboard.

---

## 🏗 Architecture

```
Employee Browser
      │
  React + Vite (Port 3000)
      │
  Node.js + Express API (Port 5000)
      │
  ┌───┴─────────────────────────────┐
  │                                 │
Python FastAPI AI Service         n8n Automation
(LangChain + ChromaDB, Port 8000) (Port 5678)
  │
ChromaDB Vector Store (Port 8001)
  │
MongoDB + Redis
```

## 📦 Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React + Vite + TypeScript |
| Styling | Vanilla CSS (glassmorphism dark theme) |
| Backend | Node.js + Express.js |
| Database | MongoDB 7 |
| Cache | Redis 7 |
| AI / RAG | LangChain + OpenAI/Ollama |
| Vector Store | ChromaDB |
| Automation | n8n |
| Auth | JWT + RBAC (admin/manager/developer/employee) |
| Deployment | Docker Compose |

---

## 🚀 Quick Start

### 1. Clone & Configure

```bash
git clone <repo>
cd knowledge-dashboard
cp .env.example .env
# Edit .env — add your OPENAI_API_KEY or set LLM_PROVIDER=ollama
```

### 2. Run with Docker

```bash
docker compose up --build
```

Services start at:
| Service | URL |
|---|---|
| Dashboard | http://localhost:3000 |
| Backend API | http://localhost:5000 |
| AI Service | http://localhost:8000 |
| n8n Editor | http://localhost:5678 |
| ChromaDB | http://localhost:8001 |

### 3. Local Development

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

**Backend:**
```bash
cd backend
npm install
npm run dev
```

**AI Service:**
```bash
cd ai-service
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

---

## 🔑 First Login

1. Open http://localhost:3000
2. Click **Register** — the first user becomes **Admin**
3. Upload documents via Knowledge Base
4. Ask questions in AI Assistant
5. Import and trigger workflow templates

---

## 📁 Project Structure

```
knowledge-dashboard/
├── docker-compose.yml        # All 7 services
├── .env.example              # Environment template
├── frontend/                 # React + Vite + TypeScript
│   ├── src/
│   │   ├── pages/            # 8 pages
│   │   ├── components/       # Sidebar, TopBar
│   │   ├── context/          # AuthContext
│   │   └── services/         # API client
│   └── Dockerfile
├── backend/                  # Node.js + Express
│   ├── src/
│   │   ├── routes/           # 6 route files
│   │   ├── models/           # 4 Mongoose models
│   │   ├── middleware/       # JWT + RBAC
│   │   └── services/         # AI, n8n, Redis clients
│   └── Dockerfile
├── ai-service/               # Python FastAPI
│   ├── main.py
│   ├── routes/               # ingest, query
│   ├── services/             # embeddings, llm
│   └── Dockerfile
└── n8n/
    └── workflows/            # 4 pre-built templates
```

---

## 🤖 AI Features

- **RAG Q&A**: Ask any question → ChromaDB semantic search → LLM answers with source citations
- **Auto-ingestion**: Upload PDF/DOCX/TXT → auto summary, tags, department classification, embeddings
- **Workflow suggestions**: AI detects keywords in questions and suggests relevant automations
- **Related documents**: Vector similarity finds related docs automatically

## ⚡ Workflow Templates

| Template | Trigger | Description |
|---|---|---|
| Weekly Report | Every Monday 8AM | Compile stats → Email team |
| Redis Reset | Webhook | Restart Redis → Slack notify |
| API Key Generator | Webhook | Generate key → Log → Notify |
| Slack Notifier | Webhook | Post any message to Slack |

---

## 🔐 RBAC Roles

| Role | Permissions |
|---|---|
| **Admin** | Full access + user management |
| **Manager** | Create/trigger workflows |
| **Developer** | Upload docs, ask AI, trigger existing workflows |
| **Employee** | Ask AI, view docs |

---

## 🌍 Environment Variables

See `.env.example` for full list. Key variables:

```env
OPENAI_API_KEY=sk-...          # Or use Ollama
LLM_PROVIDER=openai            # openai | ollama
JWT_SECRET=your-secret-key
MONGO_URI=mongodb://...
REDIS_URL=redis://...
```
