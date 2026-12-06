# Web Dev Gurukul

Login, profiles, free YouTube courses, Gemini step-by-step guide, client and salary records, groups with chat.

## 0. Replace your API keys first
The keys were shared in a chat, so treat them as exposed.
- Gemini: https://aistudio.google.com/apikey - delete the old key, create a new one.
- YouTube: Google Cloud Console > APIs & Services > Credentials - delete the old key, create a new one.

## 1. Firebase (login and database)
1. https://console.firebase.google.com > Add project.
2. Authentication > Sign-in method: enable **Email/Password** and **Google**.
3. Firestore Database > Create database (production mode).
4. Firestore > Rules: paste everything from `firestore.rules`, then **Publish**.
5. Project settings > Your apps > Web app: copy `apiKey`, `authDomain`, `projectId`, `appId` into `config.js`.

## 2. YouTube key
1. Enable **YouTube Data API v3** in Google Cloud Console.
2. Put the new key in `config.js`.
3. Restrict it: Application restrictions > Websites > your site address (for example `https://your-app.vercel.app/*`). API restrictions > YouTube Data API v3 only.

Searches use much more of the free daily quota than opening a playlist.

## 3. Put it online (Vercel)
1. Upload this folder to a new GitHub repository.
2. https://vercel.com > Add New > Project > import the repository. Framework preset: Other. No build command.
3. Settings > Environment Variables: add `GEMINI_API_KEY` and `FIREBASE_API_KEY` (see `.env.example`). Redeploy.
4. Firebase > Authentication > Settings > Authorized domains: add your `.vercel.app` address.

## 4. Check it
Create an account, save a profile, open a playlist, ask the guide, add a client, create a group.
Then log in as a second user: they must not see your clients, and can read a group's chat only after joining.

## Notes
- If the guide says "Gemini error 401", create a new key in AI Studio. "404" means the model name changed: set `GEMINI_MODEL`.
- Any logged-in user can join any group. Add invitations if you need private groups.
- Before real public use, add a privacy policy, since you store people's names and client phone numbers.
