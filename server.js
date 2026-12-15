const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static('public'));
app.use(express.json());

let tables = [
  { id: 1, name: "Masa 1 - Bakı", players: Array(12).fill(null) },
  { id: 2, name: "Masa 2 - Gəncə", players: Array(12).fill(null) },
  { id: 3, name: "Masa 3 - 18+", players: Array(12).fill(null) },
];
let banned = [];
let adminPassword = "1234";

io.on('connection', (socket) => {
  socket.emit('tables', tables.map(t => ({
    id: t.id, name: t.name,
    filled: t.players.filter(p => p).length
  })));

  socket.on('join', ({ tableId, name }) => {
    if (banned.includes(name)) return socket.emit('error', 'Bloklanmısan');
    const table = tables.find(t => t.id == tableId);
    if (!table) return;
    let seat = table.players.findIndex(p => !p);
    if (seat === -1) return socket.emit('error', 'Masa doludur 12/12');
    table.players[seat] = { id: socket.id, name };
    socket.join('table-' + tableId);
    socket.data = { tableId, name, seat };
    io.to('table-' + tableId).emit('updatePlayers', table.players);
    io.to('table-' + tableId).emit('chat', { user: 'Sistem', text: `${name} masaya oturdu` });
  });

  socket.on('spin', () => {
    const { tableId } = socket.data || {};
    if (!tableId) return;
    const target = Math.floor(Math.random() * 12);
    const angle = (target / 12) * 360 + 360 * 3 + Math.random() * 20;
    io.to('table-' + tableId).emit('bottleSpin', { target, angle });
    const table = tables.find(t => t.id == tableId);
    const targetName = table.players[target]?.name || 'Boş yer';
    setTimeout(() => {
      io.to('table-' + tableId).emit('spinResult', { target, targetName });
    }, 1900);
  });

  socket.on('chat', (text) => {
    const { tableId, name } = socket.data || {};
    if (!tableId) return;
    io.to('table-' + tableId).emit('chat', { user: name, text });
  });

  socket.on('gift', ({ emoji, from, price }) => {
    const { tableId } = socket.data || {};
    if (!tableId) return;
    io.to('table-' + tableId).emit('giftFly', { emoji, from, price });
    io.to('table-' + tableId).emit('chat', { user: '🎁', text: `${from} göndərdi: ${emoji} - ${price} coin` });
  });

  socket.on('decision', (ok) => {
    const { tableId, name } = socket.data || {};
    io.to('table-' + tableId).emit('chat', { user: 'Sistem', text: ok ? `${name} qəbul etdi ✅` : `${name} imtina etdi ❌` });
  });

  socket.on('adminBlock', ({ password, name }) => {
    if (password !== adminPassword) return;
    banned.push(name);
    io.emit('userBlocked', name);
  });

  socket.on('disconnect', () => {
    const { tableId, seat } = socket.data || {};
    if (tableId !== undefined && seat !== undefined) {
      const table = tables.find(t => t.id == tableId);
      if (table) {
        table.players[seat] = null;
        io.to('table-' + tableId).emit('updatePlayers', table.players);
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Putulka işləyir: ' + PORT));
