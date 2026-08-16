# Getting S-nag List live — step by step

This turns the prototype into a real app that works across everyone's phones, with no App Store submission needed. You'll create two free accounts (Supabase and Vercel) and copy-paste a few things. No coding required.

## Part 1 — Set up the database (Supabase)

1. Go to https://supabase.com and sign up (free tier is enough for a trial).
2. Click **New Project**. Pick any name and a strong database password (save it somewhere), choose the region closest to you, and create it. Wait ~2 minutes for it to spin up.
3. In the left sidebar, click **SQL Editor** → **New query**.
4. Open the file `supabase/schema.sql` from this project, copy the whole thing, paste it into the editor, and click **Run**. This creates all the tables and security rules.
5. In the left sidebar, click **Storage**. You should already see a bucket called `snag-photos` (the SQL script created it). If you don't see it, click **New bucket**, name it exactly `snag-photos`, and toggle it **Public**.
6. In the left sidebar, click **Project Settings** → **API**. You'll need two values from this page in Part 3:
   - **Project URL**
   - **anon public** key

## Part 2 — Turn on email sign-in

1. Still in Supabase, go to **Authentication** → **Providers**, and make sure **Email** is enabled (it is by default).
2. Go to **Authentication** → **URL Configuration**. Once you have your live web address from Part 4, add it here as a **Redirect URL** (you can come back and do this step after Part 4).

## Part 3 — Put it on the internet (Vercel)

You don't need to create any file on your own computer for this — the two values from Part 1, step 6 (Project URL and anon key) get typed directly into Vercel's website in step 5 below.

1. Go to https://vercel.com and sign up — the easiest way is "Continue with GitHub."
2. If you don't already have a GitHub account, create one free at https://github.com first.
3. On GitHub, create a **New repository** (any name, e.g. `snag-list-app`), then upload this whole project folder to it — GitHub's website lets you drag and drop files if you'd rather not use any commands.
4. Back in Vercel, click **Add New → Project**, choose **Import** next to the GitHub repo you just created.
5. Before deploying, open **Environment Variables** and add:
   - `VITE_SUPABASE_URL` — paste your Project URL
   - `VITE_SUPABASE_ANON_KEY` — paste your anon key
6. Click **Deploy**. After a minute you'll get a live web address like `https://snag-list-app.vercel.app`.
7. Go back to Supabase → **Authentication** → **URL Configuration** and add that Vercel address as a Redirect URL (finishing Part 2, step 2).

## Part 4 — Try it out

1. Open your Vercel link on your phone.
2. Sign in with your email — you'll get a magic link, no password needed.
3. Pick a name and colour, then create your first project (e.g. "Home" or your business name).
4. Share the 6-character join code shown under **People** with whoever else should join — household members or your team. They open the same link, sign in with their own email, and enter the code.
5. Tap your phone's browser share/menu button and choose **"Add to Home Screen."** It'll now sit on the home screen and open like a normal app.

## If something doesn't work

- **Blank page after deploying**: double check the two environment variables are spelled exactly right in Vercel, then redeploy.
- **"No project found with that code"**: join codes are case-insensitive but must be entered fully — check for typos.
- **Photos not uploading**: confirm the `snag-photos` bucket exists in Supabase Storage and is set to Public.

## What's different from the prototype

Everything you tested in the prototype works the same way here — projects, approval permissions, the recycle bin, target dates and approvals, the overdue banner. The difference is real accounts (each person signs in as themselves, so permissions apply automatically) and everyone's data now syncs live across devices instead of living on one phone.
