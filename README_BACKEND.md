
BACKEND README
- server.js: lightweight Express + Socket.IO backend.
- allowed_ids.txt: place one allowed unique ID per line. If empty, server accepts any ID (for testing).
- Admin actions:
  - To call a number via Socket.IO: emit 'admin_call_number' with { gameId, number, adminKey: process.env.ADMIN_KEY }.
  - AdminKey set as Render env variable.
- Withdrawal: POST /withdraw with { playerId, amount, account } -> stores a pending request (logic-only).
- Health: GET /health
- Withdrawals view (admin): GET /withdrawals?adminKey=YOUR_KEY or set X-Admin-Key header.
