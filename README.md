# 🪐 Orbit — Money Manager

A modern, full-stack money manager. Log spending, income and loans by **just typing it** ("spent 450 on lunch", "lent 500 to Rahul"), scan receipts, import bank statements, automate recurring bills, split bills with friends, save towards goals, plan budgets and get smart suggestions. **Everything runs on your own computer and is free:** no paid APIs, no cloud.

**Stack:** React 18 + Vite + Tailwind + Framer Motion + Recharts · Node.js + Express · MongoDB (Mongoose) · on-device OCR (Tesseract) and PDF reading (pdf.js). Installable on iPhone.

---

## ✨ Features

| | |
|---|---|
| 🤖 **Chat assistant** | Type naturally: `uber 340, lunch 220 and groceries 1500 at blinkit`, `salary 85000 credited`, `lent 500 to Rahul`, `Rahul paid me back 200`, `who owes me?`, `how much did I spend on food last month?`, `undo`. Built-in, free and offline. |
| 🤝 **Lent & borrowed** | Track money you lend or borrow, partial repayments, due dates and overdue reminders, a balance per person, and one-tap **Settle up**. |
| 🍕 **Split bills** | Equal or custom shares, who paid, tick people off as they pay you back. Your share is counted as an expense automatically, and each person's share shows under their name on Lent & borrowed. |
| 👥 **Friends** | Add friends by email. Once they accept, you both see the loans and split bills between you (yours and theirs, side by side), and can send a "please settle up" nudge. |
| 🔔 **Payment reminders** | In-app reminders for loans coming due, plus an optional daily or weekly email (free, via Brevo or Gmail). See DEPLOY.md. |
| 💼 **Income & savings** | Log salary and other income, see cash flow (in vs out), your savings rate each month and where income comes from. |
| 🔁 **Recurring** | Rent, subscriptions, EMIs and salary are logged automatically on their date (even if Orbit was closed), or just reminded. See what's due in the next 30 days. |
| 🎯 **Savings goals** | Targets with deadlines, how much to save per week, progress rings and a celebration when you hit one. |
| 📥 **Statement import** | Drop a bank / card / UPI statement (CSV or PDF), review every row, set categories, and import. Duplicates are skipped. |
| 📸 **Receipt scanning** | Attach a receipt photo or PDF invoice and the amount, date, shop and category fill themselves in. Read on your device, nothing uploaded anywhere. |
| 📱 **iPhone app** | Add Orbit to your iPhone home screen over Wi-Fi; it opens full screen with a tab bar, just like an app. |
| 📊 **Dashboard** | Animated KPIs, spending-flow chart, category donut, 6-month trend, weekly rhythm, top merchants, payment split, recent activity. |
| 🧾 **Invoices** | Drag & drop images or PDFs (up to 5 per expense, 10 MB each), thumbnails, full-screen viewer with zoom/rotate, PDF preview, download, and an **Invoice vault** gallery. |
| 📄 **Sheet** | Pick any period (e.g. *Last month*), filter, sort columns, group by day/week/category, see a category breakdown bar, then **Export CSV** or **Print / Save as PDF**. |
| 🎯 **Budget planner** | Monthly + per-category budgets, live progress, end-of-month projections, one-click suggestions from your last 3 months, and a **50/30/20 budget maker** from your income. |
| 💡 **Smart suggestions** | Savings rate, bills due this week, repeating payments that should be recurring, who owes you, goal pace, overspend pace warnings, category spikes, habits ("11 Swiggy orders = ₹4,980"), small-purchase "latte factor", weekend splurges, subscription audit, missing invoices, no-spend streaks. |
| 🏷️ **Categories** | 12 defaults plus your own with any emoji, colour and budget. Deleting moves expenses safely. |
| 🔍 **Search & filters** | Full-text search, multi-category, date presets, amount range, payment method, has/missing invoice, tags, bulk select & delete. URL keeps your filters. |
| ⌨️ **Power user** | `Ctrl K` command palette, `N` new expense, `/` assistant, dark / light / system theme, responsive down to phones. |
| 🔐 **Accounts** | Email + password auth (bcrypt + JWT), every user only sees their own data. |

---

## 🚀 Setup on Windows (step by step)

### 1. Install the two prerequisites

1. **Node.js 20 or newer (LTS)** — https://nodejs.org → download the Windows installer and click through it.
2. **MongoDB Community Server** — https://www.mongodb.com/try/download/community → choose *Windows / msi*.
   In the installer pick **Complete**, keep **"Install MongoD as a Service"** ticked (so it starts automatically), and optionally install **MongoDB Compass** to browse your data.

Check both in **PowerShell** (press `Win`, type *PowerShell*, Enter):

```powershell
node -v            # should print v20.x or higher
Get-Service MongoDB   # Status should be "Running"
```

If MongoDB says *Stopped*, run `Start-Service MongoDB` in an **Administrator** PowerShell (or open the *Services* app and start "MongoDB Server").

### 2. Install the project

Open PowerShell in this folder (in File Explorer: open the `orbit` folder, click the address bar, type `powershell`, Enter) and run:

```powershell
npm run setup
```

This installs everything for the server and the client and creates `server\.env` with a random secret.

### 3. Run it

**Easiest:** double-click **`Start-Orbit.bat`**. It checks Node and MongoDB (starts the MongoDB service if it's stopped), installs packages on the first run, starts Orbit and opens your browser. Keep its window open while you use the app; close it to stop.

Or from PowerShell:

```powershell
npm run dev
```

Open **http://localhost:5173**, click **Create an account**, and start logging. The API runs on http://localhost:5000. Stop it with `Ctrl + C`.

> Tip: right-click `Start-Orbit.bat` → *Send to* → *Desktop (create shortcut)* for a one-click launcher.

> **PowerShell says "running scripts is disabled"?** Either type `npm.cmd` instead of `npm` (e.g. `npm.cmd run setup`), run this once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, or use **Command Prompt** (`cmd`) instead.
>
> **`'vite' is not recognized`?** You haven't run `npm run setup` yet. It installs everything the app needs.

---

## 📱 Use it on your iPhone

1. Keep Orbit running on your PC (`Start-Orbit.bat`) and connect your iPhone to the **same Wi-Fi**.
2. In Orbit on the PC, open **Settings**. The *Orbit on your iPhone* card shows a QR code and a link like `http://192.168.1.42:5173`.
3. Scan the code with the iPhone Camera (or type the link) so it opens in **Safari**.
4. Tap **Share → Add to Home Screen**. Orbit now has its own icon and opens full screen.
5. Log in with the same email and password.

The first time, Windows may ask whether **Node.js** can use the network: choose **Allow** for private networks. If the phone can't connect, check that the Wi-Fi is set to *Private* in Windows (Settings → Network → Wi-Fi → your network → Private).

Your data stays on your PC; the phone just shows it. Orbit needs the PC to be on to work from the phone.

## 🍎🐧 Setup on macOS / Linux

```bash
# MongoDB: macOS → brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community
#          Docker → docker run -d -p 27017:27017 --name mongo mongo:7
npm run setup
npm run dev
```

---

## ⚙️ Configuration (`server/.env`)

| Variable | Default | What it does |
|---|---|---|
| `MONGODB_URI` | `mongodb://localhost:27017/orbit` | Your MongoDB. Change the last part to use a different database name, or paste an Atlas URI. |
| `PORT` | `5000` | API port. If you change it, start the client with `VITE_API_URL=http://localhost:<port>`. |
| `JWT_SECRET` | random | Signs login tokens. Changing it logs everyone out. |
| `JWT_EXPIRES_IN` | `7d` | How long a login lasts. |
| `UPLOAD_DIR` | `uploads` | Where invoice files are stored (inside `server/`). |
| `MAX_UPLOAD_MB` | `10` | Max size per invoice. |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed browser origin (CORS). |
| `ANTHROPIC_API_KEY` | *(empty)* | Turns on Claude for the chat assistant. |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Claude model used by the assistant. |

### 🤖 Optional: Claude AI (paid, off by default)

Orbit doesn't need this. Everything works free without it.

1. Create a key at https://console.anthropic.com/ (API usage is billed by Anthropic).
2. Put it in `server\.env`: `ANTHROPIC_API_KEY=sk-ant-...`
3. Restart `npm run dev`. The Assistant page will show **✦ Claude AI**.

Without a key the assistant still works using the built-in parser (amounts like `1.2k` / `2 lakh`, dates like `yesterday` / `last friday` / `3rd nov`, payment methods, merchants after "at"/"from", category keywords, several expenses in one message, spending questions and undo). If the AI call fails for any reason it falls back to the parser automatically.

---

## 🌐 Put it online (free)

Host Orbit on the internet for ₹0 with Render + MongoDB Atlas, and install it on your iPhone from anywhere. Step-by-step guide: **[DEPLOY.md](DEPLOY.md)**.

## 🏗️ Production-style run

```powershell
npm start
```

Builds the React app and serves everything from the API at **http://localhost:5000**.

---

## 🗂️ Project structure

```
orbit/
├─ Start-Orbit.bat         # double-click launcher for Windows
├─ package.json            # root scripts: setup, dev, build, start
├─ scripts/init-env.js     # creates server/.env on first setup
├─ server/
│  ├─ .env.example
│  ├─ uploads/             # invoice files (git-ignored)
│  └─ src/
│     ├─ index.js          # Express app + MongoDB connection
│     ├─ config.js
│     ├─ models/           # User, Category, Expense (with attachments)
│     ├─ routes/           # auth, expenses, categories, analytics, chat
│     ├─ services/         # analytics + insights, nlp parser, Claude integration
│     ├─ middleware/       # auth (JWT), upload (multer), errors
│     └─ utils/
└─ client/
   └─ src/
      ├─ pages/            # Dashboard, Expenses, Sheet, Budgets, Categories, Invoices, Assistant, Settings, Auth
      ├─ components/       # Layout, ChatPanel, ExpenseForm, InvoiceViewer, CommandPalette, Filters, charts, ui
      ├─ hooks/            # auth, data, chat, theme, UI state
      └─ lib/              # API client, formatting
```

## 🔌 API overview

All routes except register/login need `Authorization: Bearer <token>`.

| Method | Route | |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Create account / sign in |
| GET / PATCH / DELETE | `/api/auth/me` | Profile, currency, monthly budget / delete account (needs `password`) |
| GET / POST | `/api/expenses` | List (filters: `q, category, from, to, min, max, payment, hasInvoice, tag, sort, page, limit`) / create (multipart, field `invoices`) |
| GET / PATCH / DELETE | `/api/expenses/:id` | Read / update (add `invoices`, `removeAttachments`) / delete |
| GET | `/api/expenses/:id/attachments/:attId` | Stream an invoice (`?download=1`) |
| GET | `/api/expenses/export.csv` | CSV with the same filters |
| GET | `/api/expenses/invoices/all` | Every invoice |
| POST | `/api/expenses/bulk-delete` | `{ ids: [] }` |
| GET / POST / PATCH / DELETE | `/api/categories` | Categories (`DELETE ?moveTo=<id>`) |
| PUT | `/api/categories/budgets` | Save all budgets at once |
| GET | `/api/analytics/overview` | Dashboard data (`preset` or `from`/`to`) |
| GET | `/api/analytics/budgets` | Budget status + suggestions |
| GET | `/api/analytics/insights` | Smart suggestions |
| GET | `/api/analytics/cashflow`, `/api/analytics/extras` | Income vs spending per month / dashboard widgets |
| GET / POST / PATCH / DELETE | `/api/income` | Income entries |
| GET / POST / PATCH / DELETE | `/api/recurring` | Recurring schedules; `POST /:id/log` (pay now), `POST /:id/skip` |
| GET / POST / PATCH / DELETE | `/api/loans` | Lent & borrowed; `POST /:id/payments`, `POST /:id/settle`, `GET /people`, `POST /people/:name/settle` |
| GET / POST / PATCH / DELETE | `/api/splits` | Split bills; `POST /:id/shares/:sid/settle` |
| GET / POST / PATCH / DELETE | `/api/friends` | Friends; `POST /:id/accept`, `GET /:id/ledger`, `POST /:id/nudge` |
| GET / PATCH / POST | `/api/reminders` | In-app reminders; `PATCH /settings`, `POST /test` (email yourself) |
| POST | `/api/cron/reminders` | Daily reminder run, needs the `x-cron-key` header (`CRON_SECRET`) |
| GET / POST / PATCH / DELETE | `/api/goals` | Savings goals; `POST /:id/contributions` |
| POST | `/api/import/preview`, `/api/import/commit` | Statement import (multipart `file`: CSV or PDF), then save the reviewed rows |
| POST | `/api/import/receipt-text`, `/api/import/receipt-pdf` | Turn receipt OCR text / a PDF invoice into expense fields |
| POST | `/api/chat` | Natural-language assistant |

## 🩺 Troubleshooting

- **A receipt isn't read well**: take the photo flat, in good light, with the total visible. The first scan downloads the free OCR engine (about 10 MB, then cached), so it needs internet once. On iPhone, HEIC photos can't be read in the browser: set *Settings → Camera → Formats → Most Compatible*.
- **A PDF statement isn't read**: password-protected or scanned (image-only) PDFs have no text to read. Download the CSV version from your bank instead; it is the most reliable.


- **`Could not connect to MongoDB`** — MongoDB isn't running. Windows: `Start-Service MongoDB` (admin PowerShell) or start "MongoDB Server" in *Services*.
- **`Can't reach the Orbit server`** in the browser — the API isn't running; make sure `npm run dev` shows `🚀 Orbit API on http://localhost:5000`.
- **Port already in use** — change `PORT` in `server\.env`, or close whatever is using 5000/5173.
- **Invoices disappeared** — they live in `server\uploads`. Back that folder up along with your database.
