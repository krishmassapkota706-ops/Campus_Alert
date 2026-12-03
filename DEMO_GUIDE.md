# ReportSDState: Demo Guide for Krish

Everything here runs on Caleb's server, so it works from any laptop or phone. Everything you enter is saved to a real database on that server, not in your browser like the old local version.

---

## 1. The links

| What | Link |
|---|---|
| **Student app** | https://attempt-reporting-identifier-src.trycloudflare.com |
| **Staff dashboard** | https://attempt-reporting-identifier-src.trycloudflare.com/admin.html |

The staff dashboard is also linked at the bottom of the app's sign-in screen ("Staff? Open the staff dashboard").

**Before class:** open the student link once to make sure it loads. If it doesn't, text Caleb. The link can change if the server restarts, and he can send you the new one in a minute.

---

## 2. Signing in

### As a student (pick one)

- **Create a new account (best for the demo):** tap "New here? Create an account".
  - Email: anything ending in **@jacks.sdstate.edu**, for example `krish.demo@jacks.sdstate.edu`. No real email is sent.
  - Password: **at least 10 characters, with a letter and a number**, for example `Jackrabbit2026`.
  - Phone numbers: use fake ones like `605-555-0142` and `605-555-0199`.
  - After you tap Create Account, a **6-digit code appears on screen** in a yellow "Demo mode" box and is already filled in. Tap **Verify and continue**.
- **Quick way:** tap **"Continue as demo student"** on the sign-in screen. It signs in to a ready-made demo account that already has two reports.

### As staff

| Email | Password |
|---|---|
| `demo.maintainer@jacks.sdstate.edu` | Caleb will text it to you (it's kept out of GitHub) |

Only this staff account can open the staff dashboard. Student accounts are blocked from it.

**Tip:** you can be signed in as a student in one tab and as staff in another tab of the same browser at the same time. Put the two windows side by side for the demo.

---

## 3. Using the staff dashboard

1. Open the staff dashboard link and sign in with the staff account above.
2. At the top you'll see counts: **Total**, **Awaiting review**, **Reviewed / in progress**, **Resolved**.
3. Below that is every report students have sent, newest first. Each card shows:
   - the report type (for example "Dorm Issue"), its status, and its reference ID (for example `RPT-DJ4FNQ`)
   - the student's **name, student ID and email**, plus the location, description and people involved
4. **Move a report forward:** under "Update Report Status", tick the next box: **Reviewed**, then **In Progress**, then **Resolved**. Stages must go in order, and each one records the time it was ticked.
5. **Message the student:** type in "Message to Student" and click **Save Staff Update**.
6. **The student sees it:** in the student app, go to the home screen and tap **"View Report Progress ▼"** under that report. It shows the ticked stages with their times and the "Latest Staff Update" message. The app checks for updates every 15 seconds, or right away when you click back into that tab.
7. Use the **search box** (name, student ID, reference, type, location) and the **status filter** to find reports. **Refresh Reports** reloads the list.

---

## 4. Showing what gets stored (the encryption part)

There are two places to show this.

### A. From the staff dashboard: what the database holds

Click **"🗄 Show how it's stored"** in the toolbar. A panel opens with the real rows from the database:

- **Purple text with an "Encrypted" tag** (starts with `gAAAAA…`): names, phone numbers, student IDs, report location and description, and the staff message. This is all the database file contains for those fields. Without the secret key it's unreadable.
- **"Hashed" tag** (password): one-way. Nobody can turn it back into the password, not even us.
- **Plain grey text:** ID numbers, email (needed to sign in), category, status, times.

Click it again to hide the panel.

**The point to make:** on the same screen, the report cards show the student's real name because the server decrypts it for staff, while the database itself only stores the scrambled version.

### B. From the student app: "my own data"

In the student app, tap the **avatar circle** (top right) to open **Profile**, then tap **"🔒 See how my data is stored"**.

- It shows **your own rows only**, exactly as the database stores them.
- Under each encrypted value, a green **"→ …"** line shows what it decrypts to, for example `gAAAAABr…` → **Krish Demo**.
- The box at the top explains the setup in plain words (see the talking points below).

Students can only ever see their own data here.

### Talking points (one line each)

- **What's encrypted:** names, phone numbers, student IDs, emergency contacts, report location and description, and staff messages.
- **How:** Fernet encryption (AES with an HMAC check). Every value gets a fresh random start, so the same name encrypted twice looks different.
- **Where the key lives:** on the server's settings, **not in the database**. If someone copied the database file, they'd only get scrambled text.
- **Passwords:** never stored, only a one-way hash.
- **Who filed a report:** stored encrypted, so even the reports table doesn't directly say who sent each one.
- **Live location:** sent once and **never saved** at all.
- **Email stays readable** because it's the login name and has to be searchable.

---

## 5. Suggested 2-minute "database" segment

You demo the app your own way. This is just the database part:

1. **Student tab:** create an account (show the code screen) and submit a **Dorm Issue**. Point out the reference ID on the confirmation.
2. **Staff tab:** click **Refresh Reports**. The new report is there with the student's name and ID. Tick **Reviewed**, then **In Progress**, and save a message like *"Facilities will fix this today by 3 PM."*
3. **Student tab:** open **View Report Progress**. The stages, times and message are there.
4. **Staff tab:** click **Show how it's stored**. Same student, same report, but in the database it's all `gAAAAA…`.
5. **Student tab:** Profile → **See how my data is stored**. Encrypted value next to what it means, for your own account only.

---

## 6. Good to know

- **SOS** dials a **fake test number** (605-555-0100), never real police or 911. The app says "Demo mode".
- **Send my Live Location** only **simulates** the text to your emergency contact, and shows exactly what would have been sent. If GPS is blocked, it asks you to type where you are.
- **Don't enter real personal info.** Anyone with the link can use the app during the demo.
- The old **GitHub Pages** copy of the site doesn't have the database behind it. Use the links above.
- **If something looks stuck:** refresh the page. If you're signed out, sign back in. If the whole link stops loading, text Caleb.
- **Changing the site code:** pull from GitHub first. Your last push was made on top of an older copy and undid the database connection. Caleb merged your tracking and staff dashboard back in on top of the database version, so it's all there now.
