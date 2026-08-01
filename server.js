const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

let rooms = {}; // roomCode: { players: [], history: [], turn: 0, currentWord: '' }

io.on('connection', (socket) => {
    console.log('사용자 접속:', socket.id);

    socket.on('join_room', (roomCode) => {
        if (!rooms[roomCode]) {
            rooms[roomCode] = { players: [], history: [], turn: 0, currentWord: '' };
        }

        let room = rooms[roomCode];
        if (room.players.length >= 2) {
            socket.emit('room_full');
            return;
        }

        room.players.push(socket.id);
        socket.join(roomCode);
        socket.roomCode = roomCode;

        io.to(roomCode).emit('room_update', {
            playerCount: room.players.length,
            history: room.history,
            currentWord: room.currentWord,
            turn: room.players[room.turn % room.players.length]
        });
    });

socket.on('submit_word', (word) => {
        let roomCode = socket.roomCode;
        if (!roomCode || !rooms[roomCode]) return;
        let room = rooms[roomCode];

        let currentPlayer = room.players[room.turn % room.players.length];
        if (socket.id !== currentPlayer) {
            socket.emit('error_msg', '당신의 차례가 아닙니다!');
            return;
        }

        word = word.trim();

        // 💡 [추가] 순수 한글 2글자 이상인지 검증 (영어, 특수문자 차단)
        const koreanRegex = /^[가-힣]{2,}$/;
        if (!koreanRegex.test(word)) {
            socket.emit('error_msg', '2글자 이상의 한글만 입력할 수 있습니다!');
            return;
        }

        // 끝말잇기 규칙 검증
        if (room.history.length > 0) {
            let lastWord = room.history[room.history.length - 1];
            let lastChar = lastWord[lastWord.length - 1];
            let firstChar = word[0];

            if (lastChar !== firstChar) {
                socket.emit('error_msg', `'${lastChar}'(으)로 시작하는 단어를 입력해야 합니다!`);
                return;
            }
        }

        if (room.history.includes(word)) {
            socket.emit('error_msg', '이미 사용된 단어입니다!');
            return;
        }

        // 성공 시 상태 업데이트
        room.history.push(word);
        room.currentWord = word;
        room.turn++;

        io.to(roomCode).emit('update_game', {
            history: room.history,
            currentWord: room.currentWord,
            turn: room.players[room.turn % room.players.length]
        });
    });

    socket.on('disconnect', () => {
        let roomCode = socket.roomCode;
        if (roomCode && rooms[roomCode]) {
            let room = rooms[roomCode];
            room.players = room.players.filter(id => id !== socket.id);
            if (room.players.length === 0) {
                delete rooms[roomCode];
            } else {
                io.to(roomCode).emit('player_left');
            }
        }
    });
});

server.listen(3000, () => {
    console.log('서버 실행 중: http://localhost:3000');
});
