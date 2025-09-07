
// Lightweight Bingo backend: server.js
// Usage: set ADMIN_KEY in environment for admin actions.
// Optionally set ALLOW_IDS_FILE to change allowed ids list path.

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'admin-secret';
const ALLOW_IDS_FILE = process.env.ALLOW_IDS_FILE || __dirname + '/allowed_ids.txt';

// Simple in-memory storage (keeps things lightweight)
let games = {}; // gameId -> {boards: {playerId: boardArray}, calledNumbers: [], players: Set, createdAt}
let withdrawals = []; // simple list of withdrawal requests

// load allowed ids
let allowedIds = new Set();
try {
  const raw = fs.readFileSync(ALLOW_IDS_FILE,'utf8').trim();
  raw.split(/\r?\n/).forEach(l => { if(l.trim()) allowedIds.add(l.trim()); });
  console.log('Loaded allowed ids:', allowedIds.size);
} catch(err) {
  console.log('No allowed_ids.txt found or empty - server will accept any id by default for testing.');
}

// Helper: validate user id against allowed list if present
function isAllowed(id) {
  if(!allowedIds.size) return true; // allow all if none listed
  return allowedIds.has(id);
}

// REST: simple auth check (client can call before joining)
app.post('/auth', (req,res) => {
  const { playerId } = req.body;
  if(!playerId) return res.status(400).json({ ok:false, error:'playerId required' });
  if(!isAllowed(playerId)) return res.status(403).json({ ok:false, error:'playerId not allowed' });
  return res.json({ ok:true });
});

// REST: submit withdrawal (logic only; no payments)
app.post('/withdraw', (req,res) => {
  const { playerId, amount, account } = req.body;
  if(!playerId || typeof amount !== 'number') return res.status(400).json({ ok:false, error:'playerId and numeric amount required' });
  if(amount <= 0) return res.status(400).json({ ok:false, error:'amount must be > 0' });
  withdrawals.push({ playerId, amount, account: account||null, createdAt: new Date().toISOString(), status:'pending' });
  return res.json({ ok:true, message:'withdrawal queued (logic only)', id: withdrawals.length - 1 });
});

// lightweight endpoint to view pending withdrawals (for admin)
app.get('/withdrawals', (req,res) => {
  const key = req.query.adminKey || req.headers['x-admin-key'];
  if(key !== ADMIN_KEY) return res.status(403).json({ ok:false, error:'adminKey required' });
  return res.json({ ok:true, withdrawals });
});

// simple health check
app.get('/health', (req,res) => res.json({ ok:true, ts: Date.now() }));

// Socket.IO realtime
io.on('connection', socket => {
  console.log('socket connected', socket.id);
  socket.on('join_game', ({ gameId, playerId, board }) => {
    if(!playerId) return socket.emit('error_msg','playerId required');
    if(!isAllowed(playerId)) return socket.emit('error_msg','playerId not allowed');
    gameId = gameId || 'default';
    if(!games[gameId]) {
      games[gameId] = { boards:{}, calledNumbers:[], players:new Set(), createdAt: Date.now() };
    }
    socket.join(gameId);
    games[gameId].players.add(playerId);
    if(board) games[gameId].boards[playerId] = board; // client can provide board layout
    socket.emit('game_state', { calledNumbers: games[gameId].calledNumbers });
    io.to(gameId).emit('active_count', { count: games[gameId].players.size });
  });

  socket.on('player_mark', ({ gameId, playerId, mark }) => {
    if(gameId) io.to(gameId).emit('player_marked', { playerId, mark, ts: Date.now() });
  });

  socket.on('admin_call_number', ({ gameId, number, adminKey }) => {
    if(adminKey !== ADMIN_KEY) return socket.emit('error_msg','invalid admin key');
    gameId = gameId || 'default';
    if(!games[gameId]) games[gameId] = { boards:{}, calledNumbers:[], players:new Set(), createdAt: Date.now() };
    if(games[gameId].calledNumbers.includes(number)) return socket.emit('error_msg','number already called');
    games[gameId].calledNumbers.push(number);
    io.to(gameId).emit('number_called', { number, calledNumbers: games[gameId].calledNumbers });
  });

  socket.on('declare_bingo', ({ gameId, playerId, board }) => {
    gameId = gameId || 'default';
    const called = (games[gameId] && games[gameId].calledNumbers) || [];
    const flat = Array.isArray(board) ? board.flat() : [];
    let size = 5;
    if(flat.length !== 25) return socket.emit('bingo_result', { ok:false, error:'board must be 5x5 (25 items)' });
    function isMarked(val) {
      if(val === 'FREE' || val === '❤️' || val === 'FREE_CELL') return true;
      return called.includes(Number(val));
    }
    let win = false;
    for(let r=0;r<size;r++){
      let ok = true;
      for(let c=0;c<size;c++){
        const idx = r*size + c;
        if(!isMarked(flat[idx])) { ok = false; break; }
      }
      if(ok) win = true;
    }
    for(let c=0;c<size;c++){
      let ok = true;
      for(let r=0;r<size;r++){
        const idx = r*size + c;
        if(!isMarked(flat[idx])) { ok = false; break; }
      }
      if(ok) win = true;
    }
    let ok1=true, ok2=true;
    for(let i=0;i<size;i++){
      if(!isMarked(flat[i*size + i])) ok1=false;
      if(!isMarked(flat[i*size + (size-1-i)])) ok2=false;
    }
    if(ok1 || ok2) win = true;
    if(win) {
      io.to(gameId).emit('winner', { playerId, ts: Date.now(), board });
      socket.emit('bingo_result', { ok:true, winner:true });
    } else {
      socket.emit('bingo_result', { ok:true, winner:false });
    }
  });

  socket.on('disconnecting', () => {
    // best-effort: no heavy work here
  });
});

server.listen(PORT, () => {
  console.log('Bingo backend running on port', PORT);
});
