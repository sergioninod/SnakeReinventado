// ============== CONFIGURACIÓN DE SUPABASE ==============
const SUPABASE_URL = 'https://cubedkhzskqalmhlgoek.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1YmVka2h6c2txYWxtaGxnb2VrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ2NjI3NjMsImV4cCI6MjA5MDIzODc2M30.ribzm2tOuvbC8EIzAJfFfTxI24ja-hDVi17GMNhWHwQ';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ============== VARIABLES GLOBALES ==============
let currentUser = null;

// Referencias DOM Auth & Menú
const authSection = document.getElementById('auth-section');
const dashSection = document.getElementById('dashboard-section');
const gameSection = document.getElementById('game-section');

const authMsg = document.getElementById('auth-message');
const btnLogin = document.getElementById('btn-login');
const btnRegister = document.getElementById('btn-register');
const btnLogout = document.getElementById('btn-logout');

const rankingList = document.getElementById('ranking-list');
const historyList = document.getElementById('history-list');

// Referencias DOM Juego
const btnInitCamera = document.getElementById('btn-init-camera');
const btnStartGame = document.getElementById('btn-start-game');
const btnEndGame = document.getElementById('btn-end-game');
const systemStatus = document.getElementById('system-status');
const aiPrediction = document.getElementById('ai-prediction');

// ============== AUTENTICACIÓN ==============
btnLogin.addEventListener('click', async () => {
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();
    if (!username || !password) return authMsg.innerText = "Campos vacíos";

    authMsg.innerText = "Iniciando...";
    const { data, error } = await supabaseClient
        .from('usuarios_snake')
        .select('*')
        .eq('nombre', username)
        .eq('password', password)
        .single();
    
    if (error || !data) {
        console.error("Error Login:", error);
        authMsg.innerText = "Credenciales incorrectas o error: " + (error?.message || "");
    } else {
        loginSuccess(data);
    }
});

btnRegister.addEventListener('click', async () => {
    try {
        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value.trim();
        if (!username || !password) return authMsg.innerText = "Campos vacíos";

        authMsg.innerText = "Procesando Registro...";
        console.log("Intentando registro en Supabase para", username);

        const { data, error } = await supabaseClient
            .from('usuarios_snake')
            .insert([{ nombre: username, password: password }])
            .select()
            .single();
        
        if (error) {
            console.error("Error Registration:", error);
            if (error.code === '23505') {
                authMsg.innerText = "Usuario ya existe.";
            } else {
                authMsg.innerText = "Error: " + (error.message || JSON.stringify(error));
            }
        } else {
            console.log("Registro exitoso", data);
            loginSuccess(data);
        }
    } catch (e) {
        console.error("Caught Exception:", e);
        authMsg.innerText = "Falló la petición: " + e.message;
    }
});

btnLogout.addEventListener('click', () => {
    currentUser = null;
    dashSection.classList.add('hidden');
    gameSection.classList.add('hidden');
    authSection.classList.remove('hidden');
    document.getElementById('username').value = '';
    document.getElementById('password').value = '';
    authMsg.innerText = "";
});

function loginSuccess(user) {
    currentUser = user;
    document.getElementById('user-display').innerText = user.nombre;
    authSection.classList.add('hidden');
    dashSection.classList.remove('hidden');
    loadDashboard();
}

// ============== CARGA DE DATOS (DASHBOARD) ==============
async function loadDashboard() {
    rankingList.innerHTML = "<li>Cargando...</li>";
    historyList.innerHTML = "<li>Cargando...</li>";

    // Cargar Ranking Global (Top 10)
    const { data: rankData } = await supabaseClient
        .from('partidas_snake')
        .select(`
            puntaje, 
            usuarios_snake (nombre)
        `)
        .order('puntaje', { ascending: false })
        .limit(10);
    
    if (rankData && rankData.length > 0) {
        rankingList.innerHTML = '';
        rankData.forEach((r, i) => {
            const nombre = r.usuarios_snake ? r.usuarios_snake.nombre : 'Anónimo';
            rankingList.innerHTML += `<li><span>${i+1}. ${nombre}</span> <span style="color:var(--primary-color)">${r.puntaje} pts</span></li>`;
        });
    } else {
        rankingList.innerHTML = "<li>No hay partidas aún.</li>";
    }

    // Cargar Historial Personal
    const { data: histData } = await supabaseClient
        .from('partidas_snake')
        .select('puntaje, creado_en')
        .eq('usuario_id', currentUser.id)
        .order('creado_en', { ascending: false })
        .limit(10);

    if (histData && histData.length > 0) {
        historyList.innerHTML = '';
        histData.forEach(h => {
            const date = new Date(h.creado_en).toLocaleDateString();
            historyList.innerHTML += `<li><span>${date}</span> <span>${h.puntaje} pts</span></li>`;
        });
    } else {
        historyList.innerHTML = "<li>Aún no has jugado.</li>";
    }
}

// ============== MODELO IA TEACHABLE MACHINE ==============
const TM_URL = "https://teachablemachine.withgoogle.com/models/YWsgDVMV6/";
let model, webcam, maxPredictions;
let isModelReady = false;
let currentAIMove = "NADA"; 
let loopAnimationId = null;

btnInitCamera.addEventListener('click', async () => {
    systemStatus.innerText = "Cargando modelo y permisos de cámara...";
    systemStatus.style.color = "var(--secondary-color)";
    btnInitCamera.disabled = true;

    try {
        const modelURL = TM_URL + "model.json";
        const metadataURL = TM_URL + "metadata.json";

        model = await tmImage.load(modelURL, metadataURL);
        maxPredictions = model.getTotalClasses();

        // Inicializar Webcam
        const flip = true; 
        webcam = new tmImage.Webcam(200, 200, flip); 
        await webcam.setup(); // pedir acceso cámara
        await webcam.play();
        window.requestAnimationFrame(tmLoop);

        // Append canvas al DOM
        document.getElementById("webcam-container").innerHTML = '';
        document.getElementById("webcam-container").appendChild(webcam.canvas);
        
        systemStatus.innerText = "Sistema de IA Activo ✓";
        systemStatus.style.color = "var(--primary-color)";
        isModelReady = true;
        
        btnInitCamera.classList.add('hidden');
        btnStartGame.classList.remove('hidden');

    } catch (e) {
        console.error(e);
        systemStatus.innerText = "Error cargando la cámara/modelo. Revisa los permisos.";
        systemStatus.style.color = "var(--danger-color)";
        btnInitCamera.disabled = false;
    }
});

async function tmLoop() {
    if(!isModelReady) return;
    webcam.update();
    await predict();
    loopAnimationId = window.requestAnimationFrame(tmLoop);
}

async function predict() {
    const prediction = await model.predict(webcam.canvas);
    let bestClass = "";
    let bestProb = 0;
    
    // Obtener la clase con más probabilidad (mayor al threshold)
    for (let i = 0; i < maxPredictions; i++) {
        if (prediction[i].probability > bestProb) {
            bestProb = prediction[i].probability;
            bestClass = prediction[i].className;
        }
    }

    if (bestProb > 0.6) {
        // Mapear strings del modelo a direcciones
        let dirLabel = bestClass.toLowerCase();
        
        if (dirLabel.includes("arriba")) {
            currentAIMove = "UP";
            aiPrediction.innerText = "⬆️ ARRIBA";
        } else if (dirLabel.includes("abajo")) {
            currentAIMove = "DOWN";
            aiPrediction.innerText = "⬇️ ABAJO";
        } else if (dirLabel.includes("izquierda")) {
            currentAIMove = "LEFT";
            aiPrediction.innerText = "⬅️ IZQUIERDA";
        } else if (dirLabel.includes("derecha")) {
            currentAIMove = "RIGHT";
            aiPrediction.innerText = "➡️ DERECHA";
        } else {
            // Fondo / Neutro
            aiPrediction.innerText = "...";
        }
    }
}

// ============== LÓGICA JUEGO DE SNAKE ==============
btnStartGame.addEventListener('click', startGameSection);
btnEndGame.addEventListener('click', backToDash);

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("game-canvas" ? "2d" : "");
const canvasSize = 600;
const tileSize = 30; // 20x20 grilla
const cols = canvasSize / tileSize;
const rows = canvasSize / tileSize;

let snake = [];
let food = {};
let score = 0;
let dx = 1;
let dy = 0;
let nextDx = 1;
let nextDy = 0;
let gameInterval = null;

const colors = {
    snake: { main: '#00ff88', light: '#80ffc3', dark: '#00cc6c' },
    head: { main: '#00d2ff', light: '#80e9ff', dark: '#00a8cc' },
    food: { main: '#ff3366', light: '#ff99b2', dark: '#cc2952' }
};

function startGameSection() {
    dashSection.classList.add('hidden');
    gameSection.classList.remove('hidden');
    document.getElementById('game-overlay').classList.add('hidden');
    initSnakeGame();
}

function backToDash() {
    // Si estuviéramos jugando, paramos
    clearInterval(gameInterval);
    gameSection.classList.add('hidden');
    dashSection.classList.remove('hidden');
    if (score > 0) saveScore(); // Guardar avance si decide salirse en medio (opcional)
    loadDashboard();
}

function initSnakeGame() {
    snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
    ];
    score = 0;
    document.getElementById('score').innerText = score;
    dx = 1; dy = 0;
    nextDx = 1; nextDy = 0;
    placeFood();
    
    // Intervalo de juego más lento para dar tiempo a moverse
    if(gameInterval) clearInterval(gameInterval);
    gameInterval = setInterval(gameTick, 200); 
}

function placeFood() {
    let valid = false;
    while(!valid) {
        food = {
            x: Math.floor(Math.random() * cols),
            y: Math.floor(Math.random() * rows)
        };
        valid = true;
        // verificar colisión con serpiente
        for(let s of snake) {
            if(s.x === food.x && s.y === food.y) { valid = false; break; }
        }
    }
}

function gameTick() {
    processAIInput();
    
    // Actualizar vector de movimiento real a base del nextDx/nextDy dictado por AI (para evitar suicidios inmediatos)
    dx = nextDx;
    dy = nextDy;

    const head = { x: snake[0].x + dx, y: snake[0].y + dy };

    // Colisión Paredes
    if(head.x < 0 || head.x >= cols || head.y < 0 || head.y >= rows) {
        return gameOver();
    }
    // Colisión Cuerpo
    for(let i = 0; i < snake.length; i++) {
        if(head.x === snake[i].x && head.y === snake[i].y) {
            return gameOver();
        }
    }

    snake.unshift(head); // mueve cabeza

    // Comer Manzana
    if(head.x === food.x && head.y === food.y) {
        score += 10;
        document.getElementById('score').innerText = score;
        placeFood();
        // no hacemos pop, serpiente crece
    } else {
        snake.pop(); // remueve cola   
    }

    draw();
}

function processAIInput() {
    // Traduce currentAIMove en nextDx, nextDy aplicando Lógicas de BLOQUEO
    if (currentAIMove === "UP" && dy !== 1) { // No permitimos ir UP si estamos yendo DOWN (dy=1)
        nextDx = 0; nextDy = -1;
    } else if (currentAIMove === "DOWN" && dy !== -1) {
        nextDx = 0; nextDy = 1;
    } else if (currentAIMove === "LEFT" && dx !== 1) {
        nextDx = -1; nextDy = 0;
    } else if (currentAIMove === "RIGHT" && dx !== -1) {
        nextDx = 1; nextDy = 0;
    }
}

function gameOver() {
    clearInterval(gameInterval);
    document.getElementById('game-overlay').classList.remove('hidden');
    saveScore();
}

// Botón de reintento en el overlay
document.getElementById('btn-restart-game').addEventListener('click', () => {
    document.getElementById('game-overlay').classList.add('hidden');
    initSnakeGame();
});

async function saveScore() {
    if(score > 0 && currentUser) {
        await supabaseClient
            .from('partidas_snake')
            .insert([{ usuario_id: currentUser.id, puntaje: score }]);
    }
}

// ============== RENDERIZADO 3D (FAKE) ==============
function draw() {
    // Fondo oscuro
    ctx.fillStyle = '#11141c';
    ctx.fillRect(0, 0, canvasSize, canvasSize);

    // Dibujar Comida
    drawCube(food.x, food.y, colors.food, true);

    // Dibujar Serpiente
    for (let i = 0; i < snake.length; i++) {
        drawCube(snake[i].x, snake[i].y, i === 0 ? colors.head : colors.snake, false);
    }
}

function drawCube(x, y, colorSet, isFood = false) {
    const px = x * tileSize;
    const py = y * tileSize;
    const size = tileSize;

    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(px + 4, py + 4, size, size);

    // Cara Principal
    ctx.fillStyle = colorSet.main;
    ctx.fillRect(px, py, size, size);

    // Bisel Efecto 3D
    // Arriba
    ctx.fillStyle = colorSet.light;
    ctx.fillRect(px, py, size, 3);
    // Izquierda
    ctx.fillRect(px, py, 3, size);

    // Abajo
    ctx.fillStyle = colorSet.dark;
    ctx.fillRect(px, py + size - 3, size, 3);
    // Derecha
    ctx.fillRect(px + size - 3, py, 3, size);

    // Detalle especial para la comida (un brillo interior)
    if(isFood) {
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(px + 8, py + 8, size - 16, size - 16);
    }
}

// Inicializa dibujado vacío
draw();
