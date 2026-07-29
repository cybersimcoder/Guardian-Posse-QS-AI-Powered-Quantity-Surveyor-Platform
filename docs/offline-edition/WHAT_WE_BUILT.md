# Guardian Posse — Offline Installation Instructions

This guide installs the full Guardian Posse platform on your own Mac,
running entirely offline with a local AI model. No internet account,
no hosted database, no cloud AI calls required after setup.

**Who this is for:** anyone who needs to run Guardian Posse locally —
including people with no prior experience using a Mac's command line.
Every step is written so a complete beginner can follow it.

---

## Before you start — understanding two tools you'll use

### What is Terminal?

Terminal is an app that comes built into every Mac. It lets you type
instructions directly to your computer using text, instead of clicking.
Think of it like texting your Mac to tell it what to do.

**How to open Terminal:**

1. Press **⌘ (Command) + Spacebar** on your keyboard. A search bar appears.
2. Type `Terminal` and press **Return**.
3. A window opens with a blinking cursor. That's Terminal. Leave it open
   for the rest of this guide.

### How to run a command

Throughout this guide you'll see instructions in gray boxes like this:

```
git --version
```

That's called a **command**. To run it:

1. Click inside the Terminal window so it's active.
2. Type the command exactly as shown — OR copy it (⌘C) and paste it into
   Terminal (⌘V).
3. Press **Return** on your keyboard.
4. Wait for Terminal to finish. It's done when you see the prompt again
   (a line ending in `$` or `%`).

> **Tip:** You can copy any command in this guide by clicking on it, then
> pressing ⌘C. Then click in Terminal and press ⌘V to paste it.

---

## Quick checklist

Work through these in order. Check each one off as you go.

- [ ] **Step 1** — Install Git
- [ ] **Step 2** — Install Node.js 20+
- [ ] **Step 3** — Install Homebrew
- [ ] **Step 4** — Clone the repository (download the code)
- [ ] **Step 5** — Run the installer script
- [ ] **Step 6** — Fix script permissions
- [ ] **Step 7** — Add a secret key to the settings file
- [ ] **Step 8** — Launch the app
- [ ] **Step 9** — Sign in for the first time
- [ ] **Step 10** — Confirm the local AI model is working

---

## Step 1 — Install Git

Git is the tool that downloads the code from the internet to your Mac.

**Check if you already have it** — type this in Terminal and press Return:

```bash
git --version
```

- If you see something like `git version 2.39.0` → **you already have it,
  skip to Step 2.**
- If you see `command not found` → run the command below:

```bash
xcode-select --install
```

A dialog box will pop up on your screen asking to install Command Line
Developer Tools. Click **Install** (not "Get Xcode" — just Install).
This takes 5–15 minutes. When the dialog says "Software installed," you're
done. Run `git --version` again to confirm it now shows a version number.

---

## Step 2 — Install Node.js 20 or newer

Node.js is the engine the app runs on. It's free software from nodejs.org.

**Check if you already have it:**

```bash
node -v
```

- If you see `v20.x.x` or higher → **you already have it, skip to Step 3.**
- If you see a lower version or `command not found` → install it:

1. Open your web browser and go to **[nodejs.org](https://nodejs.org)**
2. Click the big **LTS** button (the one on the left — LTS means "stable")
3. A file ending in `.pkg` downloads to your Downloads folder
4. Open that file and click through the installer (Continue → Agree →
   Install → enter your Mac password if asked → Close)
5. **Important: close Terminal and reopen it** (Terminal needs a fresh start
   to see the new installation)
6. Confirm it worked:

```bash
node -v
```

You should now see `v20.x.x` or higher.

---

## Step 3 — Install Homebrew

Homebrew is a free tool that makes installing other software (like Postgres
and Ollama) much easier on a Mac. It's the standard way developers add tools
to their Mac.

**Check if you already have it:**

```bash
brew -v
```

- If you see `Homebrew 4.x.x` or similar → **you already have it, skip to
  Step 4.**
- If you see `command not found` → install it:

Copy this entire command and paste it into Terminal, then press Return:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

**What happens next — read this carefully:**

1. Terminal will ask for your **Mac login password**. Start typing it.
   **Nothing will appear on screen as you type — this is normal and
   intentional (it hides your password).** Type your full password and
   press Return.

2. It may ask you to press Return again to confirm. Press Return.

3. The installation takes 3–10 minutes. You'll see a lot of text scrolling
   by — this is normal.

4. **Critical — read the "Next steps" section at the end:**
   When the installer finishes, it prints a section at the bottom that
   looks something like this:

   ```
   ==> Next steps:
   - Run these two commands in your terminal to add Homebrew to your PATH:
       echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
       eval "$(/opt/homebrew/bin/brew shellenv)"
   ```

   **You must run both of those commands.** Copy the first one, paste it
   into Terminal, press Return. Then copy the second one, paste it, press
   Return. (The exact commands shown on YOUR screen may look slightly
   different — always use what your Terminal printed, not this example.)

5. Confirm Homebrew is working:

```bash
brew -v
```

You should see a version number. If you still see `command not found`,
close Terminal, reopen it, and try `brew -v` again.

---

## Step 4 — Clone the repository (download the code)

"Cloning" means downloading a copy of the Guardian Posse code to your Mac.

**Step 4a — Get the URL**

Go to the Guardian Posse repository page in your browser. Look for a green
button that says **Code** (on GitHub) or **Clone** (on other platforms).
Click it, then click the copy icon next to the URL shown. The URL is now
on your clipboard.

**Step 4b — Download the code**

In Terminal, type `git clone ` (with a space at the end), then paste the URL
you just copied (⌘V):

```bash
git clone <the URL you copied>
```

For example, it would look something like:
`git clone https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`

Press Return. You'll see lines of text as the download happens. When it
finishes, Terminal shows the prompt again.

**Step 4c — Move into the folder**

The download created a new folder. To see what it's named, type:

```bash
ls
```

Press Return. You'll see a list of folders and files. Look for the new
folder — it's named after the repository (usually the last part of the URL,
like `guardian-qs`).

Now move into that folder:

```bash
cd guardian-qs
```

Replace `guardian-qs` with whatever name you saw in the list.

> **From this point on, keep Terminal open and inside this folder.**
> Every command for the rest of this guide must be run from here.
> If you ever close Terminal and reopen it, you'll need to run
> `cd guardian-qs` (or whatever the folder is named) before continuing.

**Confirm you're in the right place:**

```bash
ls
```

You should see folders like `artifacts`, `scripts`, `docs`, and a file
called `package.json`. If you see those, you're in the right place.

---

## Step 5 — Run the installer

One command does all the heavy setup — it installs Postgres (the database),
Ollama (the AI model runner), creates the database, and writes your settings
file.

```bash
bash scripts/offline/install.sh
```

Press Return and wait. Here's what to expect:

| What you'll see | What it means |
|---|---|
| Lines of green text | Normal progress — things installing |
| A password prompt | Type your Mac password (nothing shows — that's fine) |
| A progress bar with a percentage | Ollama downloading the AI model (~4 GB — takes 5–20 min) |
| `Setup complete.` | The installer finished successfully |

**This is the longest step.** The AI model download is why it takes a while.
Get a coffee. Don't close the Terminal window.

**If you see an error message** (red text or a line starting with `ERROR:`):

| Error | What to do |
|---|---|
| `Node.js not found` | Go back to Step 2 |
| `Homebrew not found` | Go back to Step 3 |
| `command not found: pnpm` | Close Terminal, reopen it, move back into the folder (`cd guardian-qs`), and run the installer again |

---

## Step 5a — If Postgres has a problem (reference — skip if the installer succeeded)

The installer handles Postgres automatically. If it had an error, here's
how to fix it.

**Check if Postgres is running:**

```bash
pg_isready
```

- Good response: `/tmp/.s.PGSQL.5432 - accepting connections`
- Bad response: `no response` — Postgres isn't running

**Start Postgres:**

```bash
brew services start postgresql@15
```

**Create the database (if it's missing):**

```bash
createdb guardian_posse_local
```

If you see `role does not exist`, try:

```bash
createdb -U postgres guardian_posse_local
```

**Common errors:**

| Error | Fix |
|---|---|
| `could not connect to server` | Run `brew services start postgresql@15` |
| `database does not exist` | Run `createdb guardian_posse_local` |
| `password authentication failed` | Open `.env.offline`, change `DATABASE_URL` to include your password: `postgresql://postgres:yourpassword@localhost:5432/guardian_posse_local` |

---

## Step 6 — Fix script permissions

After downloading the code, the launcher scripts need one-time permission to
run. This command grants it:

```bash
chmod +x scripts/offline/start.sh scripts/offline/start.command
```

Press Return. Nothing will appear — that means it worked.

---

## Step 7 — Add a secret key to the settings file

The app needs a secret password of your choosing to secure login sessions.
The installer didn't set one, so you need to add it to a settings file
called `.env.offline`.

**Step 7a — Open the file in TextEdit**

In Terminal, run:

```bash
open -a TextEdit .env.offline
```

A TextEdit window opens showing a file that looks something like:

```
DATABASE_URL=postgresql://localhost:5432/guardian_posse_local
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=llama3.1
PORT=8080
```

**Step 7b — Add the secret key**

Click at the very end of the last line in the file. Press **Return** to
start a new line. Then type this (replace the example with any phrase you
like — it just needs to be something unique):

```
SESSION_SECRET=guardian-posse-offline-2026-yourname
```

It doesn't matter what the value is — just make it something only you
would use. Avoid spaces in the value.

**Step 7c — Save as plain text (important)**

Before saving, check the TextEdit Format menu:

- Click **Format** in the menu bar at the top of the screen
- If you see **Make Plain Text**, click it (this ensures the file saves
  correctly without hidden formatting)
- If you see **Make Rich Text**, it's already plain — do nothing

Now save: press **⌘S**.

**Step 7d — Make sure the filename stayed correct**

TextEdit sometimes adds `.txt` to the end of the filename. To check:

```bash
ls .env*
```

- If you see `.env.offline` → correct, you're done with this step
- If you see `.env.offline.txt` → run this to fix it:

```bash
mv .env.offline.txt .env.offline
```

---

## Step 8 — Launch the app

**macOS — using Finder (easiest):**

First, open the repo folder in Finder:

```bash
open .
```

This opens a Finder window showing the folder you're in. Inside it,
double-click the **`scripts`** folder, then the **`offline`** folder.
You'll see a file called **`start.command`**.

Double-click **`start.command`**.

> **If macOS blocks it the first time:**
> You may see a message: *"start.command cannot be opened because it is
> from an unidentified developer."*
>
> **Fix:** Right-click `start.command` (or hold **Control** and click it)
> → click **Open** → click **Open** in the dialog that appears.
>
> You only need to do this once. After that, double-clicking works
> normally every time.

A Terminal window will open and you'll see text scrolling as the app
starts up.

**Alternatively — launch from the Terminal you already have open:**

```bash
bash scripts/offline/start.sh
```

---

### What happens after launching

The app starts two things running in the background:

- **The database** (Postgres) — where all your data is stored
- **The AI model server** (Ollama) — the local AI

Then it opens two processes:

- The **API server** (the brain of the app) on port 8080
- The **Guardian QS interface** (what you see and use) on port 5000

After about 10 seconds, **your web browser should open automatically**
to `http://localhost:5000`.

**If the browser doesn't open automatically:**
Open your browser yourself and type this in the address bar:

```
http://localhost:5000
```

You should see the Guardian Posse sign-in page.

**To stop the app:** click the Terminal window where the app is running
and press **Control+C** (hold the Control key and press C).

### Every day after the first setup

macOS: double-click `start.command` in Finder (inside `scripts/offline/`).

The script automatically checks that Postgres and Ollama are running
(starting them if not) before launching the app.

---

## Step 9 — Sign in for the first time

The app normally sends a sign-in code to your email. In offline mode,
email sending is disabled, so you'll get the code from your local database
instead.

### Part A — Create your account

1. In the browser, you'll see the Guardian Posse sign-in page.
2. Enter your **name** and **email address**.
3. Click **Get started** (or **Sign up**).
4. You'll see a "Check your email" message — this is expected. Even though
   no email arrived, your account was created. Keep this browser tab open.

### Part B — Get your sign-in code from the database

You need to open a **second** Terminal window for this. Do NOT close the
one where the app is running — that would stop the app.

**Open a new Terminal window:** Press **⌘N** while Terminal is active.
(Or go to the Terminal menu → New Window → New Window with Profile.)

In the new Terminal window, run:

```bash
psql guardian_posse_local -c "SELECT email, code FROM otp_codes;"
```

You'll see a small table like this:

```
       email          |  code
----------------------+--------
 yourname@email.com   | 847291
```

The 6-digit number in the `code` column is your sign-in code. Write it
down or leave this Terminal window open to refer to it.

> **If you see `command not found: psql`**, try this instead:
> ```bash
> /opt/homebrew/opt/postgresql@15/bin/psql guardian_posse_local \
>   -c "SELECT email, code FROM otp_codes;"
> ```

### Part C — Enter the code

Switch back to your browser window (press **⌘Tab** to flip between open
apps, or click your browser in the Dock at the bottom of the screen).

Enter the 6-digit code in the sign-in field and click **Verify**.

You're now signed in.

> **If you get "code expired" or "invalid code":**
> Codes expire after 10 minutes and can only be used once. Go back to the
> sign-in page, enter your email again, then run the `psql` command again
> to get a fresh code. You have 10 minutes from when you request each code.

---

## Step 10 — Confirm the local AI model is working

1. In the app, navigate to any document builder (for example, PSDAR).
2. Find any section with an **AI Draft** button and click it.
3. Switch to the **first** Terminal window (the one where you launched the
   app with `start.command` or `start.sh`).
4. In that window, look for a line containing `localhost:11434` — that
   means the AI request went to your local Ollama model, not the internet.

If AI Draft produces text → your local model is working correctly.

If nothing happens or you see an error:

- Check that Ollama is running: open a new Terminal window and type
  `ollama list` — you should see `llama3.1` in the list
- If the list is empty: `ollama pull llama3.1` (re-downloads the model)
- See `docs/offline-edition/README.md` → "Troubleshooting" for more

---

## Swapping in a different AI model

The default model (`llama3.1`) is a solid general-purpose choice. To use
something different:

### Option A — Change models within Ollama (easiest)

In a Terminal window (not the one running the app), pull a different model:

```bash
ollama pull mistral          # fast, compact — good for slower Macs
ollama pull llama3.1:70b     # higher quality — needs 48 GB RAM or more
ollama pull phi3             # very small and fast
ollama pull llama3.2:3b      # tiny — runs on almost any Mac
```

Then open `.env.offline` in TextEdit (same way as Step 7):

```bash
open -a TextEdit .env.offline
```

Find the line that says `AI_LOCAL_MODEL=llama3.1` and change `llama3.1`
to the name of your new model. Save (⌘S).

Stop the app (Control+C in the app Terminal window) and relaunch it
(`start.command` or `bash scripts/offline/start.sh`).

To see all models you've downloaded: `ollama list`

### Option B — Use LM Studio (a GUI app — no Terminal needed for model picks)

1. Download from [lmstudio.ai](https://lmstudio.ai) and install it like
   any Mac app.
2. Open LM Studio, search for and download a model using its built-in
   browser.
3. In LM Studio, press **⌘D** to open the Developer tab. Click
   **Start Server**. Leave LM Studio open.
4. Open `.env.offline` in TextEdit and update these three lines:
   ```
   AI_LOCAL_BASE_URL=http://localhost:1234/v1
   AI_LOCAL_API_KEY=lm-studio
   AI_LOCAL_MODEL=mistral-7b-instruct
   ```
   (Change `mistral-7b-instruct` to match whatever model name LM Studio
   shows for your downloaded model.)
5. Save and relaunch the app.

> LM Studio must be open and its server running before you launch the
> app each time.

### Model sizing — how much RAM do you need?

| Mac RAM | What fits | Experience |
|---|---|---|
| 8 GB | 3B–7B models | Fastest; shorter answers |
| 16 GB | 7B–8B models | Good balance |
| 32 GB | 13B–14B models | Noticeably better answers |
| 48 GB | Up to 30B models | Recommended |
| 64 GB+ | 70B models | Best quality, slower |

To check how much RAM your Mac has: **Apple menu → About This Mac →
look for "Memory"**.

---

## Updating when new code is released

When there's a new version, run these two commands in Terminal (from
inside the repo folder):

```bash
git pull
bash scripts/offline/install.sh
```

Then relaunch the app normally.

---

## Delivering on an iPad — gaps and setup

### What's actually possible

iPadOS cannot run Node.js, PostgreSQL, or Ollama. These are the core
processes that make the app work, and Apple does not allow them on iPad.

**What works instead:** the iPad runs Safari and connects over local WiFi
to a Mac that is running the full stack. From the user's perspective it
feels like a local app — open Safari, type an address, and use the platform.
The Mac does all the work in the background.

This means iPad delivery requires **two devices**:

| Device | Role |
|---|---|
| Mac (Apple Silicon recommended) | Runs the app, database, and local AI model |
| iPad | Browser — the user's interface |

### Setting up the Mac as a local server

Complete Steps 1–10 of this guide on the Mac first, then make these
additional changes.

#### Find the Mac's local IP address

In Terminal on the Mac:

```bash
ipconfig getifaddr en0
```

This returns something like `192.168.1.42`. Write it down — the iPad uses
this to connect.

Or: **System Settings → Wi-Fi → (your network) → Details → IP Address**.

#### Open the Mac firewall for iPad connections

**System Settings → Network → Firewall → Options**

Either turn the firewall off (fine for a trusted private network), or click
**+**, add the `node` executable, and set it to **Allow incoming
connections**.

The app needs two ports open:

| Port | What it's for |
|---|---|
| `5000` | The Guardian QS interface |
| `8080` | The API server |

#### Let other devices connect

Open `.env.offline` in TextEdit and add this line:

```
HOST=0.0.0.0
```

Save and restart the app. This tells the app to accept connections from the
iPad, not just the Mac itself.

### Connecting from the iPad

Open **Safari** on the iPad. In the address bar, type:

```
http://192.168.1.42:5000
```

(Replace `192.168.1.42` with your Mac's actual IP from the step above.)

The Guardian Posse sign-in page appears. Complete the sign-in using the
OTP workaround from Step 9 — run the `psql` command on the Mac and enter
the code in the iPad's browser.

**Add to Home Screen:** tap the **Share** icon (box with an arrow) →
**Add to Home Screen**. This creates an icon on the iPad that opens
directly to the app.

### Gaps and limits of iPad delivery

#### The Mac must stay on

If the Mac sleeps or the app stops, the iPad immediately loses access.

**Fix:** **System Settings → Battery → Power Adapter → Turn display off
after → Never** (the display can sleep; the machine cannot).

#### Both devices must be on the same WiFi network

If the iPad switches to cellular or connects to a different WiFi network,
it loses access. The app only works over the local network.

#### The local IP address can change

If the router reboots, the Mac may get a new IP address and the iPad's
saved address stops working.

**Fix:** assign the Mac a static IP in your router's settings (look for
"DHCP reservation" or "static lease"). You'll need the Mac's hardware
address (called the MAC address):

```bash
ifconfig en0 | grep ether
```

The output looks like `ether a4:83:e7:2c:1f:9a`. Enter that in your
router's admin panel along with the fixed IP you want to assign.

#### OTP sign-in needs the Mac's Terminal

The first sign-in requires running a `psql` command on the Mac — the iPad
cannot do this. The person setting up the iPad should complete sign-in on
the Mac's Terminal before handing the iPad to the end user.

#### Safari on iPad vs. desktop browser

- **No right-click menus** — long-press instead
- **File uploads** work via the iOS Files picker, not drag-and-drop
- **Landscape orientation** recommended — the app is wide
- **On-screen keyboard** covers part of the screen on some input areas

#### Summary of iPad gaps

| Gap | Impact | Fix |
|---|---|---|
| Mac must stay on | App unavailable if Mac sleeps | Disable Mac sleep |
| Same-WiFi required | iPad loses access on cellular or other WiFi | Dedicated local WiFi router |
| IP address can change | iPad bookmark stops working | Static DHCP lease in router |
| OTP needs Mac Terminal | User can't self-onboard on iPad | Admin completes sign-in first |
| Not a native app | Home screen icon is a Safari bookmark | Acceptable for internal use |
| AI runs on Mac | Response speed depends on Mac RAM | 16 GB+ Mac recommended |

---

## Known limits

- **Sign-in codes don't arrive by email in offline mode.** This is expected —
  use the `psql` workaround in Step 9.
- **Two AI features are always cloud-only:** the vision DataWizard agent
  (shows `[offline]` when unavailable) and the RTOS SDK advisory layer
  (returns nothing cleanly — not an error).
- **Voice, phone, and email features** need real cloud accounts to work.
- **Live regulatory lookups** (IAEA, USGS, NIST, etc.) still use the
  internet. Only the AI calls are replaced by the local model.

---

## Where to find things

| File or folder | What it is |
|---|---|
| `scripts/offline/install.sh` | The installer — safe to re-run any time |
| `scripts/offline/start.command` | Double-click launcher for macOS Finder |
| `scripts/offline/start.sh` | Terminal launcher |
| `.env.offline` | Your settings file — edit to change model, ports |
| `docs/offline-edition/README.md` | Full technical detail and troubleshooting |
| `docs/offline-edition/MODEL_GUIDANCE.md` | Model recommendations by hardware |
| `docs/offline-edition/FINE_TUNING.md` | How to train a model on your own data |
