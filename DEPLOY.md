# 🌐 Put Orbit online for free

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
`false` → **Save Changes**. Nobody else can create accounts on your site after that.

## 6. Install on iPhone
Open your Render address in **Safari** → **Share** → **Add to Home Screen** → **Add**.
Orbit opens full screen with its own icon, from anywhere with internet.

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
