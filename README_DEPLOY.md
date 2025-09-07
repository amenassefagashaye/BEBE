
DEPLOY NOTES - Backend Only
1) Deploy to Render as a Web Service (Free plan):
   - Link GitHub repo or upload source.
   - Set Environment Variables on Render:
       - ADMIN_KEY: choose a strong secret (required for admin actions).
       - ALLOW_IDS_FILE: optional path to allowed_ids.txt (default uses included file).
   - Render will run `npm start` by default. package.json is configured accordingly.

2) Files included:
   - server.js
   - package.json
   - allowed_ids.txt
   - README_BACKEND.md
   - README_DEPLOY.md

3) Important:
   - This server uses in-memory storage for games and withdrawals. For persistence, use a DB (Redis/Postgres).
   - Do not include secrets in repo. Use Render environment variables.
   - Keep CPU usage low: admin calls numbers manually; no background loops.
