# ⚡ Orbit on Vercel (recommended, free)

Vercel's free Hobby plan opens Orbit in about a second (no one-minute wake-up like Render's free plan),
gives a free `*.vercel.app` address and free custom domains, and lets Gmail send reminder emails.
Your data stays in the same MongoDB Atlas database, so nothing moves.

1. Sign in at https://vercel.com/signup with **GitHub** (Hobby, free).
2. **Add New… → Project** → import the `orbit` repository. Vercel reads `vercel.json`; leave the build
   settings as they are.
3. Open **Environment Variables** and add:
   | Name | Value |
   | --- | --- |
   | `MONGODB_URI` | your Atlas link (same as on Render) |
   | `JWT_SECRET` | same as on Render, so everyone stays logged in (or any long random string) |
   | `CRON_SECRET` | any long random string; Vercel uses it to call the daily job |
   | `ALLOW_SIGNUPS` | `false` once your account exists |
   | `MAX_UPLOAD_MB` | `4` |
   | `SMTP_USER` | `orbit.money.alerts@gmail.com` (optional, for reminder emails) |
   | `SMTP_PASS` | that Gmail account's **app password** (optional) |
4. **Deploy**. Your address is shown when it finishes, e.g. `https://orbit-xyz.vercel.app`.
5. A daily job (in `vercel.json`, 9:00 AM India time) logs recurring bills and sends reminder emails.
   Vercel's free plan runs it once a day, within that hour.

**Gmail app password:** sign in to the Gmail account → https://myaccount.google.com/security → turn on
**2-Step Verification** → https://myaccount.google.com/apppasswords → create one named `Orbit` →
copy the 16 letters into `SMTP_PASS`.

**Custom domain:** Vercel → your project → **Settings → Domains** → add your domain and follow the DNS
steps it shows. The `*.vercel.app` address is free; your own domain costs whatever the registrar charges.

**Limits on Vercel:** photos are shrunk in the browser before upload and attachments are capped at 4 MB
per save. Bank statements over 4 MB need a shorter date range.

Once the Vercel site works, you can delete the Render service (Render → service → Settings → Delete).

---

# 🌐 Orbit on Render (the older free option)

Orbit runs as **one free Render web service** (it serves both the API and the app) with a
**free MongoDB Atlas database**. Invoices and receipts are stored inside the database, so
nothing else is needed. Total cost: ₹0. No card required.

| Piece | Free service | What it does |
| --- | --- | --- |
| Code | GitHub (private repo) | Render builds the site from it |
| Database | MongoDB Atlas M0 (512 MB) | All your data and invoice files |
| Website | Render free web service | `https://orbit-xxxx.onrender.com` with HTTPS |

> Free Render services fall asleep after 15 minutes without visits. The next visit wakes it in
> about a minute; after that it's fast. See "Keep it awake" at the end if that bothers you.

## 1. GitHub
1. Sign up at https://github.com/signup (free).
2. The code goes into a **private** repository called `orbit` (Claude can push it for you once
   GitHub is connected to Claude; or create the repo and upload this folder, without `node_modules`).

## 2. MongoDB Atlas (database)
1. Sign up at https://www.mongodb.com/cloud/atlas/register (Google sign-in is fine).
2. Create a cluster: pick **M0 Free**, provider **AWS**, region **Singapore (ap-southeast-1)** or
   **Mumbai (ap-south-1)**, name `Cluster0`. Click **Create Deployment**.
3. In the "Connect to Cluster0" popup, create a **database user**: username `orbit`, and click
   **Autogenerate Secure Password**. Copy the password somewhere safe. Click **Create Database User**.
4. Left menu **Network Access** → **Add IP Address** → **Allow access from anywhere** (`0.0.0.0/0`) →
   **Confirm**. (Render's free servers don't have a fixed address, so this is required. The
   strong password is what protects the database.)
5. Left menu **Database / Clusters** → **Connect** → **Drivers**. Copy the connection string. It looks like
   `mongodb+srv://orbit:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`
6. Edit it: replace `<db_password>` with the password, and add **`orbit`** after `.net/`:
   `mongodb+srv://orbit:PASSWORD@cluster0.abcde.mongodb.net/orbit?retryWrites=true&w=majority&appName=Cluster0`
   This is your **Atlas link**. Treat it like a password.

## 3. Render (website)
1. Sign up at https://dashboard.render.com/register with **GitHub**, and allow it to see the `orbit` repo.
2. **New +** → **Blueprint** → pick the `orbit` repository → Render reads `render.yaml`.
3. It asks for `MONGODB_URI`: paste your Atlas link. Click **Apply** / **Deploy Blueprint**.
4. Wait for the build (about 5 minutes). Your address is at the top of the service page,
   e.g. `https://orbit-ab12.onrender.com`. Open it and you should see the Orbit login page.

## 4. Bring your existing data (optional, do this before signing up on the website)
On your PC, with local MongoDB running, in the `orbit` folder:
```
npm.cmd run migrate -- "YOUR_ATLAS_LINK"
```
It copies every account, expense, budget, goal, loan, split, income entry and invoice file to Atlas.
It never changes or deletes your local data, and it skips anything already copied, so running it twice is safe.
If it can't connect on campus Wi-Fi, switch the PC to your phone's hotspot and run it again.

Then log in on the website with your usual email and password.

## 5. Lock sign-ups
Once your account works online: Render → your service → **Environment** → set `ALLOW_SIGNUPS` to
`false` → **Save Changes**. Strangers can't create accounts after that. People you add as friends
(Orbit → **Friends** → their email) can still sign up, but only with that exact email.

## 6. Install on iPhone
Open your Render address in **Safari** → **Share** → **Add to Home Screen** → **Add**.
Orbit opens full screen with its own icon, from anywhere with internet.

## 7. Payment reminder emails (optional, free)
Orbit can email everyone a summary of who owes whom, warn about loans coming due, and let friends
send each other a "please settle up" nudge. Render's free plan blocks normal email (SMTP), so Orbit
sends through **Brevo**'s free email API instead (300 emails a day, no card).

1. Sign up at https://www.brevo.com (free plan). Use your Orbit Gmail address, e.g. `orbit.money.alerts@gmail.com`.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: name `Orbit`, email = that Gmail
   address. Brevo emails it a code; open the Gmail inbox and confirm.
3. **SMTP & API → API keys → Generate a new API key**, name it `orbit`, copy it (shown once).
4. Render → your service → **Environment** → add `BREVO_API_KEY` = the key, and `MAIL_FROM` = the
   Gmail address → **Save Changes**. (`CRON_SECRET` is already filled in by the blueprint; if it's
   missing, add any long random string.)
5. In Orbit → **Settings → Payment reminders → Send me one now** to check it arrives (look in spam the
   first time and mark it "Not spam").

**Daily run.** A free Render service sleeps when nobody uses it, so it can't keep its own timer. A
GitHub Actions job (`.github/workflows/reminders.yml`) wakes it every morning at 9:00 India time and
asks it to send whatever is due (each person gets at most one email a day). To turn it on:
GitHub → the `orbit` repo → **Settings → Secrets and variables → Actions → New repository secret**:
- `ORBIT_URL` = your Render address, e.g. `https://orbit-xx81.onrender.com`
- `CRON_SECRET` = the same value as `CRON_SECRET` on Render (Render → Environment → reveal and copy)

Then **Actions → Payment reminders → Run workflow** to try it once.

Running Orbit on your own PC instead? Gmail works there directly: set `SMTP_USER` to the Gmail address
and `SMTP_PASS` to a Google **app password** (Google Account → Security → 2-Step Verification → App
passwords) in `server/.env`.

## Updating the site
Every push to the GitHub repo redeploys automatically.

## Keep it awake (optional)
Render gives 750 free hours a month, enough for one service running all month. To avoid the wake-up
wait, create a free job at https://cron-job.org that opens `https://YOUR-ADDRESS.onrender.com/api/health`
every 10 minutes.

## Troubleshooting
- **Build fails on Render**: open the deploy's **Logs**; the last red lines say why.
- **"Could not connect to MongoDB"** in the logs: check the password in `MONGODB_URI`, that `/orbit` is
  before the `?`, and that Network Access has `0.0.0.0/0`.
- **Password has symbols** like `@ : / ?`: use Atlas **Edit** on the user and autogenerate a new one
  (it uses letters and numbers only).
