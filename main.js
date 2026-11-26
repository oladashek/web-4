// --- Данные ---
const ROWS = 8;
const SEATS_PER_ROW = 10;
const PRICE_PER_SEAT = 500;

// Занятые места для каждого сеанса (имитация)
const BUSY_SEATS = {
    '1': ['3-4', '5-6', '2-1', '7-10'],
    '2': ['1-2', '4-5', '6-1', '8-4', '8-5']
};

const STORAGE_KEY = 'cinema_bookings';

// --- Состояние ---
let currentSession = '1';
let selectedSeats = []; 
let bookings = []; 

// DOM
const seatsGroup = document.getElementById('seats-group');
const tooltip = document.getElementById('map-tooltip');
const detailsPlaceholder = document.getElementById('details-placeholder');
const detailsContent = document.getElementById('details-content');
const selectedSeatsList = document.getElementById('selected-seats-list');
const totalPriceEl = document.getElementById('total-price');
const btnBook = document.getElementById('btn-book');
const bookingsList = document.getElementById('bookings-list');
const bookingsEmpty = document.getElementById('bookings-empty');
const btnClearDemo = document.getElementById('btn-clear-demo');
const sessionBtns = document.querySelectorAll('.session-btn');

// --- Инициализация ---
function init() {
    loadBookings();
    renderSeats();
    renderBookings();
    setupEvents();
}

// --- Загрузка/Сохранение ---
function loadBookings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        bookings = raw ? JSON.parse(raw) : [];
    } catch {
        bookings = [];
    }
}

function saveBookings() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
    } catch {
        alert('Не удалось сохранить билет.');
    }
}

// --- Отрисовка зала ---
function renderSeats() {
    seatsGroup.innerHTML = '';
    
    const busyForSession = BUSY_SEATS[currentSession] || [];
    const bookedForSession = bookings
        .filter(b => b.session === currentSession)
        .flatMap(b => b.seats);

    // Геометрия зала
    const HALL_WIDTH = 1000;
    const MARGIN_X = 60; // Отступ от краев
    const AVAILABLE_WIDTH = HALL_WIDTH - MARGIN_X * 2;
    
    // 10 мест + 9 промежутков между ними
    const gapX = 15;
    const totalGaps = (SEATS_PER_ROW - 1) * gapX;
    const seatW = (AVAILABLE_WIDTH - totalGaps) / SEATS_PER_ROW;

    const startY = 150;
    const seatH = 35;
    const gapY = 55;

    for (let r = 0; r < ROWS; r++) {
        const isBackRow = (r === ROWS - 1); // Последний ряд - диваны

        for (let s = 0; s < SEATS_PER_ROW; s++) {
            // Если это задний ряд и нечетное место — пропускаем (они объединены)
            if (isBackRow && s % 2 !== 0) continue;

            const seatId = `${r + 1}-${s + 1}`;
            const pairId = isBackRow ? `${r + 1}-${s + 2}` : null;

            const x = MARGIN_X + s * (seatW + gapX);
            const y = startY + r * gapY;

            const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            g.classList.add('seat');
            g.dataset.id = seatId;
            
            if (isBackRow) g.classList.add('duo');

            const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            rect.setAttribute('x', x);
            rect.setAttribute('y', y);
            
            // Если диван, ширина = 2 места + зазор
            const currentSeatW = isBackRow ? (seatW * 2 + gapX) : seatW;
            rect.setAttribute('width', currentSeatW);
            rect.setAttribute('height', seatH);
            rect.setAttribute('rx', isBackRow ? 10 : 6);

            // Определяем статус
            let status = 'free';
            if (busyForSession.includes(seatId) || bookedForSession.includes(seatId) ||
                (pairId && (busyForSession.includes(pairId) || bookedForSession.includes(pairId)))) {
                status = 'busy';
            } else if (selectedSeats.includes(seatId)) {
                status = 'selected';
            }

            g.classList.add(status);
            
            // Номер места (текст)
            const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            text.setAttribute('x', x + currentSeatW / 2);
            text.setAttribute('y', y + seatH / 2 + 5);
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('fill', status === 'free' ? '#888' : '#fff');
            text.setAttribute('font-size', isBackRow ? '14' : '12');
            text.setAttribute('font-family', 'Inter, sans-serif');
            text.textContent = isBackRow ? `Диван ${s/2 + 1}` : (s + 1);

            g.appendChild(rect);
            g.appendChild(text);
            seatsGroup.appendChild(g);
        }
    }
}

// --- Выбор места ---
function toggleSeat(seatId) {
    const busyForSession = BUSY_SEATS[currentSession] || [];
    const bookedForSession = bookings
        .filter(b => b.session === currentSession)
        .flatMap(b => b.seats);

    // Если это диван, нужно проверить оба места
    const isBackRow = seatId.startsWith(`${ROWS}-`);
    let pairId = null;
    if (isBackRow) {
        const [r, s] = seatId.split('-').map(Number);
        pairId = s % 2 === 1 ? `${r}-${s + 1}` : `${r}-${s - 1}`;
    }

    if (busyForSession.includes(seatId) || bookedForSession.includes(seatId) ||
        (pairId && (busyForSession.includes(pairId) || bookedForSession.includes(pairId)))) {
        return; // Занято
    }

    const index = selectedSeats.indexOf(seatId);
    if (index === -1) {
        selectedSeats.push(seatId);
        // Если диван, добавляем и второе место
        if (pairId && !selectedSeats.includes(pairId)) {
            selectedSeats.push(pairId);
        }
    } else {
        selectedSeats.splice(index, 1);
        // Если диван, удаляем и второе место
        if (pairId) {
            const pairIndex = selectedSeats.indexOf(pairId);
            if (pairIndex !== -1) selectedSeats.splice(pairIndex, 1);
        }
    }

    renderSeats();
    updateDetails();
}

// --- Обновление карточки ---
function updateDetails() {
    if (selectedSeats.length === 0) {
        detailsPlaceholder.classList.remove('hidden');
        detailsContent.classList.add('hidden');
        return;
    }

    detailsPlaceholder.classList.add('hidden');
    detailsContent.classList.remove('hidden');

    // Сортируем для красоты
    const sorted = [...selectedSeats].sort((a, b) => {
        const [rA, sA] = a.split('-').map(Number);
        const [rB, sB] = b.split('-').map(Number);
        return rA - rB || sA - sB;
    });

    // Группируем для вывода
    let displayStr = sorted.map(s => {
        const [r, seat] = s.split('-');
        if (r === `${ROWS}`) {
            const pairNum = Math.ceil(seat / 2);
            return `Диван ${pairNum}`;
        }
        return `Ряд ${r}, Место ${seat}`;
    }).join('; ');
    
    // Убираем дубликаты текста для диванов
    displayStr = [...new Set(displayStr.split('; '))].join('; ');

    selectedSeatsList.textContent = displayStr;
    
    // Стоимость: каждое место (даже в диване) стоит как одно
    totalPriceEl.textContent = selectedSeats.length * PRICE_PER_SEAT;
}

// --- Бронирование ---
function bookSeats() {
    if (selectedSeats.length === 0) return;

    const newBooking = {
        id: Date.now(),
        session: currentSession,
        seats: [...selectedSeats],
        total: selectedSeats.length * PRICE_PER_SEAT,
        date: new Date().toLocaleString('ru-RU'),
    };

    bookings.push(newBooking);
    saveBookings();
    
    selectedSeats = [];
    renderSeats();
    renderBookings();
    updateDetails();
}

// --- Отмена ---
function cancelBooking(id) {
    if (!confirm('Отменить этот билет?')) return;
    bookings = bookings.filter(b => b.id !== id);
    saveBookings();
    renderSeats();
    renderBookings();
}

// --- Отрисовка билетов ---
function renderBookings() {
    bookingsList.innerHTML = '';
    if (bookings.length === 0) {
        bookingsEmpty.classList.remove('hidden');
        return;
    }
    bookingsEmpty.classList.add('hidden');

    bookings.forEach(b => {
        const div = document.createElement('div');
        div.className = 'booking-card';
        
        // Форматируем места
        const seatsStr = b.seats
            .map(s => {
                const [r, seat] = s.split('-');
                if (r === `${ROWS}`) {
                    const pairNum = Math.ceil(seat / 2);
                    return `Диван ${pairNum}`;
                }
                return `${r}-${seat}`;
            })
            .filter((value, index, self) => self.indexOf(value) === index) // Убираем дубли
            .join(', ');

        div.innerHTML = `
            <h4>Сеанс ${b.session} · ${b.total} ₽</h4>
            <p>Места: ${seatsStr}</p>
            <p style="font-size: 0.75rem; color: #666;">${b.date}</p>
            <button class="cancel-btn" data-id="${b.id}">Отменить</button>
        `;
        bookingsList.appendChild(div);
    });
}

// --- Сброс демо ---
function clearDemo() {
    if (!confirm('Сбросить все билеты?')) return;
    bookings = [];
    selectedSeats = [];
    saveBookings();
    renderSeats();
    renderBookings();
    updateDetails();
}

// --- События ---
function setupEvents() {
    // Клик по местам
    seatsGroup.addEventListener('click', (e) => {
        const seat = e.target.closest('.seat');
        if (!seat || seat.classList.contains('busy')) return;
        toggleSeat(seat.dataset.id);
    });

    // Подсказка
    seatsGroup.addEventListener('mousemove', (e) => {
        const seat = e.target.closest('.seat');
        if (seat) {
            const id = seat.dataset.id;
            const [r, s] = id.split('-');
            if (r === `${ROWS}`) {
                const pairNum = Math.ceil(s / 2);
                tooltip.textContent = `Диван ${pairNum}`;
            } else {
                tooltip.textContent = `Ряд ${r}, Место ${s}`;
            }
            tooltip.style.opacity = '1';
            const wrapperRect = tooltip.parentElement.getBoundingClientRect();
            tooltip.style.left = (e.clientX - wrapperRect.left + 15) + 'px';
            tooltip.style.top = (e.clientY - wrapperRect.top + 15) + 'px';
        } else {
            tooltip.style.opacity = '0';
        }
    });
    seatsGroup.addEventListener('mouseleave', () => {
        tooltip.style.opacity = '0';
    });

    // Переключение сеанса
    sessionBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            sessionBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentSession = btn.dataset.session;
            selectedSeats = []; 
            renderSeats();
            updateDetails();
        });
    });

    // Бронирование
    btnBook.addEventListener('click', bookSeats);

    // Отмена
    bookingsList.addEventListener('click', (e) => {
        if (e.target.classList.contains('cancel-btn')) {
            cancelBooking(parseInt(e.target.dataset.id));
        }
    });

    // Сброс демо
    btnClearDemo.addEventListener('click', clearDemo);
}

init();