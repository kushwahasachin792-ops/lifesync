# LifeSync: setup

To only look at the app, double-click `index.html` and choose **Open preview**.
For real login, Gmail codes and cloud saving, do the steps below once (about 30 to 45 minutes).

## 1. Create the database (Supabase, free)
1. Go to https://supabase.com, sign up, choose **New project**. Pick the Mumbai region if you are in India.
2. Open **SQL Editor > New query**, paste everything from `database.sql`, press **Run**.
3. Open **Project Settings > API** and copy the **Project URL** and the **anon / publishable key**.
4. Paste both into `js/config.js`. Never paste the `service_role` or secret key.

## 2. Let your Gmail send the codes
1. Use a Gmail account for the app (a new one is a good idea). Turn on **2-Step Verification** in its Google Account security page.
2. In the same account create an **App password** (search "App passwords" in Google Account). You get 16 letters.
3. In Supabase: **Authentication > Emails > SMTP Settings**, turn on custom SMTP:
   - Host `smtp.gmail.com`, Port `465`
   - Username: your Gmail address. Password: the 16-letter app password
   - Sender email: the same Gmail. Sender name: `LifeSync`

Without this step Supabase's built-in mail will not let you edit the email, and it will not reliably reach your users.

## 3. Send a code instead of a link
1. **Authentication > Sign In / Providers > Email**: keep **Confirm email** ON, set **Email OTP length** to 6.
2. **Authentication > Emails > Templates > Confirm signup**, replace the body with:

       <h2>Your LifeSync code</h2>
       <p style="font-size:28px;letter-spacing:4px">{{ .Token }}</p>
       <p>Enter this code in the app. If you did not ask for it, ignore this email.</p>

3. Do the same in the **Reset password** template.

## 4. Put the app online
It must be on an `https://` address to log in with Google and to install on a phone.
- Easiest: https://app.netlify.com/drop, then drag this whole folder in. Sign up so the site is kept.
- Then in Supabase **Authentication > URL Configuration**, set **Site URL** to your new address and add it under **Redirect URLs**.

## 5. "Continue with Google" button
1. Go to https://console.cloud.google.com, create a project, set up the **OAuth consent screen** (External), then publish it.
2. **Credentials > Create credentials > OAuth client ID > Web application**.
3. Under **Authorized redirect URIs** paste the callback URL shown in Supabase at **Authentication > Sign In / Providers > Google**.
4. Copy the Client ID and Client secret into that same Supabase page and switch Google on.

## 6. Install on your phone
Open your address in Chrome (Android) and choose **Add to Home screen / Install app**. On iPhone use Safari > Share > **Add to Home Screen**.
If you delete it and install again, log in with the same Gmail and your data returns.

## Good to know
- **Alarms** ring only while the app is open on screen. A phone may stop them in the background. Use **Add to Google Calendar** on an alarm for a reminder with the app closed (it is a notification, not a long ringing alarm).
- **Saving needs internet.** Offline you can read the last copy.
- **Free Supabase projects pause** after about a week with no use. Your data stays; open the Supabase dashboard and restore the project.
- **Gmail has a daily sending limit**, fine for you and a small group.
- The "Gmail only" rule on sign up is checked by the app.
