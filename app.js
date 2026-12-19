(() => {
    const STORAGE_USERS_KEY = 'finbank_users_v1';
    const STORAGE_SESSION_KEY = 'finbank_session_v1';

    // ===== State =====
    let state = {
        users: [],             // All registered accounts, each with its own balance & transactions
        currentUser: null,     // Reference to logged-in user object in state.users
        mode: 'deposit',       // 'deposit' | 'withdraw'
        filter: 'all',         // 'all' | 'Deposit' | 'Withdraw'
        search: '',
        masked: false,
        displayedBalance: 0
    };

    // ===== DOM Elements =====
    const el = {
        authPortal: document.getElementById('auth-portal'),
        appShell: document.getElementById('app-shell'),
        authTabIndicator: document.getElementById('auth-tab-indicator'),
        authTabBtns: document.querySelectorAll('.auth-tab-btn'),
        loginForm: document.getElementById('login-form'),
        loginIdentifier: document.getElementById('login-identifier'),
        loginPin: document.getElementById('login-pin'),
        loginError: document.getElementById('login-error'),
        savedAccountsBox: document.getElementById('saved-accounts-box'),
        savedAccountsList: document.getElementById('saved-accounts-list'),

        registerForm: document.getElementById('register-form'),
        regName: document.getElementById('reg-name'),
        regAccNumber: document.getElementById('reg-acc-number'),
        regGenAccBtn: document.getElementById('reg-gen-acc-btn'),
        regPin: document.getElementById('reg-pin'),
        regInitial: document.getElementById('reg-initial'),
        regError: document.getElementById('reg-error'),
        logoutBtn: document.getElementById('logout-btn'),

        userName: document.getElementById('user-name-display'),
        balanceDisplay: document.getElementById('balance-display'),
        balanceDelta: document.getElementById('balance-delta'),
        totalDeposited: document.getElementById('total-deposited'),
        totalWithdrawn: document.getElementById('total-withdrawn'),
        txCount: document.getElementById('tx-count'),
        toggleMaskBtn: document.getElementById('toggle-mask-btn'),

        virtualCard: document.getElementById('virtual-card'),
        cardAccNumber: document.getElementById('card-acc-number'),
        cardHolderName: document.getElementById('card-holder-name'),
        copyAccBtn: document.getElementById('copy-acc-btn'),

        sparklineLine: document.getElementById('sparkline-line'),
        sparklineArea: document.getElementById('sparkline-area'),
        sparklineDot: document.getElementById('sparkline-dot'),
        chartEmpty: document.getElementById('chart-empty'),
        chartBadge: document.getElementById('chart-points-badge'),

        tabIndicator: document.getElementById('tab-indicator'),
        tabBtns: document.querySelectorAll('.tab-btn'),
        txForm: document.getElementById('tx-form'),
        amountBox: document.getElementById('amount-box'),
        txAmount: document.getElementById('tx-amount'),
        txError: document.getElementById('tx-error'),
        txSubmitBtn: document.getElementById('tx-submit-btn'),
        txSubmitText: document.getElementById('tx-submit-text'),
        quickChips: document.querySelectorAll('.chip-btn[data-amount]'),
        maxWithdrawBtn: document.getElementById('max-withdraw-btn'),

        filterPills: document.querySelectorAll('.filter-pill'),
        txSearch: document.getElementById('tx-search'),
        txList: document.getElementById('tx-list'),

        exportBtn: document.getElementById('export-btn'),
        toastContainer: document.getElementById('toast-container'),
        fxCanvas: document.getElementById('fx-canvas')
    };

    // ===== Formatting Helpers =====
    function formatINR(value) {
        return '₹ ' + Number(value).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    // Matches bank.c strftime: "%d-%m-%Y %H:%M:%S"
    function formatDateTime(date = new Date()) {
        const pad = (n) => String(n).padStart(2, '0');
        return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()} ` +
               `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ===== Persistence =====
    function loadUsers() {
        try {
            const raw = localStorage.getItem(STORAGE_USERS_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    state.users = parsed;
                    return;
                }
            }
        } catch (err) {
            console.error('Failed to load users:', err);
        }

        // Seed 1 default demo account so Login works right away
        state.users = [
            {
                accountNumber: 104829,
                name: 'Rahul',
                pin: '1234',
                balance: 5000.00,
                transactions: [
                    {
                        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
                        dateTime: formatDateTime(new Date(Date.now() - 3600 * 1000 * 2)),
                        type: 'Deposit',
                        amount: 5000.00,
                        balanceAfter: 5000.00
                    }
                ]
            }
        ];
        saveUsers();
    }

    function saveUsers() {
        localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(state.users));
    }

    function restoreSession() {
        const savedAcc = localStorage.getItem(STORAGE_SESSION_KEY);
        if (!savedAcc) return false;
        const found = state.users.find(u => String(u.accountNumber) === String(savedAcc));
        if (!found) return false;
        state.currentUser = found;
        return true;
    }

    function setSession(user) {
        state.currentUser = user;
        if (user) {
            localStorage.setItem(STORAGE_SESSION_KEY, String(user.accountNumber));
        } else {
            localStorage.removeItem(STORAGE_SESSION_KEY);
        }
    }

    // ===== Auth View Switching =====
    function switchAuthTab(tab) {
        el.loginError.textContent = '';
        el.regError.textContent = '';

        el.authTabBtns.forEach(btn => {
            const active = btn.dataset.authTab === tab;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-selected', String(active));
        });

        if (tab === 'register') {
            el.authTabIndicator.classList.add('register-mode');
            el.loginForm.classList.add('hidden');
            el.registerForm.classList.remove('hidden');
            if (!el.regAccNumber.value) {
                el.regAccNumber.value = generateUniqueAccNumber();
            }
        } else {
            el.authTabIndicator.classList.remove('register-mode');
            el.registerForm.classList.add('hidden');
            el.loginForm.classList.remove('hidden');
        }
    }

    function generateUniqueAccNumber() {
        let num;
        do {
            num = Math.floor(100000 + Math.random() * 899999);
        } while (state.users.some(u => u.accountNumber === num));
        return num;
    }

    function renderSavedAccountPills() {
        if (!state.users.length) {
            el.savedAccountsBox.classList.add('hidden');
            return;
        }
        el.savedAccountsBox.classList.remove('hidden');
        el.savedAccountsList.innerHTML = state.users.map(u => `
            <button type="button" class="saved-acc-pill" data-acc="${u.accountNumber}" title="PIN: ${escapeHtml(u.pin)}">
                <span>${escapeHtml(u.name)}</span>
                <code>#${u.accountNumber}</code>
            </button>
        `).join('');

        el.savedAccountsList.querySelectorAll('.saved-acc-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                const user = state.users.find(u => String(u.accountNumber) === pill.dataset.acc);
                if (user) {
                    el.loginIdentifier.value = String(user.accountNumber);
                    el.loginPin.value = user.pin;
                    el.loginError.textContent = '';
                }
            });
        });
    }

    function showAuthPortal() {
        el.appShell.classList.add('hidden');
        el.authPortal.classList.remove('hidden');
        renderSavedAccountPills();
        switchAuthTab('login');
    }

    function showDashboard() {
        el.authPortal.classList.add('hidden');
        el.appShell.classList.remove('hidden');
        state.displayedBalance = 0;
        state.filter = 'all';
        state.search = '';
        el.txSearch.value = '';
        el.filterPills.forEach(p => p.classList.toggle('active', p.dataset.filter === 'all'));
        setMode('deposit');
        renderAll();
    }

    el.authTabBtns.forEach(btn => {
        btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
    });

    el.regGenAccBtn.addEventListener('click', () => {
        el.regAccNumber.value = generateUniqueAccNumber();
    });

    // Login Submit
    el.loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const identifier = el.loginIdentifier.value.trim();
        const pin = el.loginPin.value;

        if (!identifier || !pin) {
            el.loginError.textContent = 'Enter both Account Number/Name and PIN.';
            return;
        }

        const user = state.users.find(u =>
            (String(u.accountNumber) === identifier || u.name.toLowerCase() === identifier.toLowerCase()) &&
            u.pin === pin
        );

        if (!user) {
            el.loginError.textContent = 'Invalid Account Number/Name or PIN!';
            showToast('Login failed. Check credentials.', 'error');
            return;
        }

        setSession(user);
        el.loginForm.reset();
        showDashboard();
        showToast(`Welcome back, ${user.name}!`, 'success');
    });

    // Register Submit
    el.registerForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = el.regName.value.trim();
        const accNum = parseInt(el.regAccNumber.value, 10);
        const pin = el.regPin.value;
        const initial = Math.max(0, Number(el.regInitial.value) || 0);

        if (!name) {
            el.regError.textContent = 'Please enter your name.';
            return;
        }
        if (!Number.isInteger(accNum) || accNum <= 0) {
            el.regError.textContent = 'Enter a valid positive account number.';
            return;
        }
        if (state.users.some(u => u.accountNumber === accNum)) {
            el.regError.textContent = 'This account number is already registered!';
            return;
        }
        if (!pin || pin.length < 4) {
            el.regError.textContent = 'PIN / Password must be at least 4 characters.';
            return;
        }

        const newUser = {
            accountNumber: accNum,
            name: name.slice(0, 49),
            pin,
            balance: Number(initial.toFixed(2)),
            transactions: []
        };

        if (initial > 0) {
            newUser.transactions.push({
                id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
                dateTime: formatDateTime(new Date()),
                type: 'Deposit',
                amount: Number(initial.toFixed(2)),
                balanceAfter: newUser.balance
            });
        }

        state.users.push(newUser);
        saveUsers();
        setSession(newUser);
        el.registerForm.reset();
        showDashboard();
        showToast(`Account created! Welcome, ${newUser.name}!`, 'success');
    });

    // Logout
    el.logoutBtn.addEventListener('click', () => {
        const name = state.currentUser ? state.currentUser.name : '';
        setSession(null);
        showAuthPortal();
        if (name) showToast(`Logged out from ${name}'s account.`, 'info');
    });

    // ===== Animated Number Counter =====
    let balanceAnimFrame = null;
    function animateBalance(targetValue) {
        if (balanceAnimFrame) cancelAnimationFrame(balanceAnimFrame);

        const startValue = state.displayedBalance;
        const duration = 650;
        const startTime = performance.now();

        function step(now) {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
            const current = startValue + (targetValue - startValue) * eased;

            state.displayedBalance = current;
            el.balanceDisplay.textContent = state.masked ? '₹ ••••••' : formatINR(current);

            if (progress < 1) {
                balanceAnimFrame = requestAnimationFrame(step);
            } else {
                state.displayedBalance = targetValue;
                el.balanceDisplay.textContent = state.masked ? '₹ ••••••' : formatINR(targetValue);
            }
        }

        balanceAnimFrame = requestAnimationFrame(step);
    }

    let deltaTimeout = null;
    function showBalanceDelta(type, amount) {
        clearTimeout(deltaTimeout);
        el.balanceDelta.className = `balance-delta ${type === 'Deposit' ? 'positive' : 'negative'}`;
        el.balanceDelta.textContent = `${type === 'Deposit' ? '+' : '-'} ${formatINR(amount)}`;
        el.balanceDelta.classList.remove('hidden');

        deltaTimeout = setTimeout(() => {
            el.balanceDelta.classList.add('hidden');
        }, 3200);
    }

    // ===== Toast Notifications =====
    function showToast(message, variant = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${variant}`;
        toast.innerHTML = `<span class="toast-dot"></span><span>${escapeHtml(message)}</span>`;
        el.toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(20px)';
            setTimeout(() => toast.remove(), 260);
        }, 3200);
    }

    // ===== Particle Burst FX on Deposit =====
    const ctx = el.fxCanvas.getContext('2d');
    let particles = [];
    let fxRunning = false;

    function resizeFxCanvas() {
        el.fxCanvas.width = window.innerWidth;
        el.fxCanvas.height = window.innerHeight;
    }
    window.addEventListener('resize', resizeFxCanvas);
    resizeFxCanvas();

    function triggerBurst(originEl, colorSet = ['#34d399', '#38bdf8', '#818cf8']) {
        const rect = originEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;

        for (let i = 0; i < 34; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2.5 + Math.random() * 5.5;
            particles.push({
                x: cx,
                y: cy,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 1.8,
                size: 2.5 + Math.random() * 3.5,
                alpha: 1,
                decay: 0.018 + Math.random() * 0.015,
                color: colorSet[Math.floor(Math.random() * colorSet.length)]
            });
        }

        if (!fxRunning) {
            fxRunning = true;
            requestAnimationFrame(renderFx);
        }
    }

    function renderFx() {
        ctx.clearRect(0, 0, el.fxCanvas.width, el.fxCanvas.height);
        particles = particles.filter(p => p.alpha > 0);

        for (const p of particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.14;
            p.alpha -= p.decay;

            ctx.globalAlpha = Math.max(0, p.alpha);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (particles.length > 0) {
            requestAnimationFrame(renderFx);
        } else {
            fxRunning = false;
        }
    }

    // ===== 3D Card Mouse Tilt =====
    el.virtualCard.addEventListener('mousemove', (e) => {
        const rect = el.virtualCard.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const rx = ((y / rect.height) - 0.5) * -14;
        const ry = ((x / rect.width) - 0.5) * 14;

        el.virtualCard.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) scale(1.015)`;
        el.virtualCard.style.setProperty('--mx', `${(x / rect.width) * 100}%`);
        el.virtualCard.style.setProperty('--my', `${(y / rect.height) * 100}%`);
    });

    el.virtualCard.addEventListener('mouseleave', () => {
        el.virtualCard.style.transform = 'rotateX(0deg) rotateY(0deg) scale(1)';
    });

    // ===== Sparkline Chart =====
    function renderSparkline() {
        if (!state.currentUser) return;
        const txs = state.currentUser.transactions;
        if (!txs.length) {
            el.sparklineLine.setAttribute('d', '');
            el.sparklineArea.setAttribute('d', '');
            el.sparklineDot.classList.add('hidden');
            el.chartEmpty.classList.remove('hidden');
            el.chartBadge.textContent = '0 pts';
            return;
        }

        el.chartEmpty.classList.add('hidden');
        const points = txs.map(t => t.balanceAfter);
        if (points.length === 1) {
            points.unshift(points[0]);
        }

        el.chartBadge.textContent = `${txs.length} tx`;

        const w = 400;
        const h = 120;
        const padY = 14;
        const min = Math.min(...points);
        const max = Math.max(...points);
        const range = max - min || 1;

        const coords = points.map((val, idx) => {
            const x = (idx / (points.length - 1)) * w;
            const y = h - padY - ((val - min) / range) * (h - padY * 2);
            return { x, y };
        });

        let lineD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
        for (let i = 1; i < coords.length; i++) {
            const prev = coords[i - 1];
            const curr = coords[i];
            const cx = (prev.x + curr.x) / 2;
            lineD += ` C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
        }

        const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`;

        el.sparklineLine.setAttribute('d', lineD);
        el.sparklineArea.setAttribute('d', areaD);

        const last = coords[coords.length - 1];
        el.sparklineDot.setAttribute('cx', last.x.toFixed(1));
        el.sparklineDot.setAttribute('cy', last.y.toFixed(1));
        el.sparklineDot.classList.remove('hidden');
    }

    // ===== Render UI =====
    function renderAccountInfo() {
        const user = state.currentUser;
        if (!user) return;
        el.userName.textContent = user.name;
        el.cardHolderName.textContent = user.name;
        el.cardAccNumber.textContent = user.accountNumber;
        animateBalance(user.balance);

        const totalDep = user.transactions
            .filter(t => t.type === 'Deposit')
            .reduce((sum, t) => sum + t.amount, 0);
        const totalWith = user.transactions
            .filter(t => t.type === 'Withdraw')
            .reduce((sum, t) => sum + t.amount, 0);

        el.totalDeposited.textContent = state.masked ? '₹ ••••' : formatINR(totalDep);
        el.totalWithdrawn.textContent = state.masked ? '₹ ••••' : formatINR(totalWith);
        el.txCount.textContent = user.transactions.length;
    }

    function renderTransactions() {
        const user = state.currentUser;
        if (!user) return;
        const query = state.search.trim().toLowerCase();
        const filtered = [...user.transactions]
            .reverse()
            .filter(tx => {
                if (state.filter !== 'all' && tx.type !== state.filter) return false;
                if (!query) return true;
                return (
                    tx.type.toLowerCase().includes(query) ||
                    tx.dateTime.toLowerCase().includes(query) ||
                    String(tx.amount).includes(query)
                );
            });

        if (filtered.length === 0) {
            el.txList.innerHTML = `
                <div class="empty-state">
                    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                    <p>${user.transactions.length === 0 ? 'No transactions yet.' : 'No matching transactions found.'}</p>
                </div>
            `;
            return;
        }

        el.txList.innerHTML = filtered.map((tx, idx) => {
            const isDep = tx.type === 'Deposit';
            const iconSvg = isDep
                ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>'
                : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';

            return `
                <div class="tx-item" style="--i: ${Math.min(idx, 10)}">
                    <div class="tx-left">
                        <div class="tx-icon ${isDep ? 'deposit' : 'withdraw'}">${iconSvg}</div>
                        <div>
                            <div class="tx-title">${isDep ? 'Money Deposited' : 'Money Withdrawn'}</div>
                            <div class="tx-date">${escapeHtml(tx.dateTime)}</div>
                        </div>
                    </div>
                    <div class="tx-right">
                        <div class="tx-amount ${isDep ? 'deposit' : 'withdraw'}">
                            ${isDep ? '+' : '-'} ${formatINR(tx.amount)}
                        </div>
                        <div class="tx-balance-after">Bal: ${state.masked ? '₹ ••••' : formatINR(tx.balanceAfter)}</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderAll() {
        renderAccountInfo();
        renderTransactions();
        renderSparkline();
    }

    // ===== Mode Switching (Deposit / Withdraw) =====
    function setMode(mode) {
        state.mode = mode;
        el.txError.textContent = '';
        el.amountBox.classList.remove('shake');

        el.tabBtns.forEach(btn => {
            const active = btn.dataset.mode === mode;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-selected', String(active));
        });

        if (mode === 'withdraw') {
            el.tabIndicator.classList.add('withdraw-mode');
            el.txSubmitBtn.classList.remove('btn-deposit');
            el.txSubmitBtn.classList.add('btn-withdraw');
            el.txSubmitText.textContent = 'Withdraw Funds';
            el.maxWithdrawBtn.classList.remove('hidden');
        } else {
            el.tabIndicator.classList.remove('withdraw-mode');
            el.txSubmitBtn.classList.remove('btn-withdraw');
            el.txSubmitBtn.classList.add('btn-deposit');
            el.txSubmitText.textContent = 'Deposit Funds';
            el.maxWithdrawBtn.classList.add('hidden');
        }
    }

    el.tabBtns.forEach(btn => {
        btn.addEventListener('click', () => setMode(btn.dataset.mode));
    });

    el.quickChips.forEach(chip => {
        chip.addEventListener('click', () => {
            const addVal = Number(chip.dataset.amount);
            const current = Number(el.txAmount.value) || 0;
            el.txAmount.value = (current + addVal).toFixed(2);
            el.txError.textContent = '';
        });
    });

    el.maxWithdrawBtn.addEventListener('click', () => {
        if (!state.currentUser) return;
        el.txAmount.value = state.currentUser.balance.toFixed(2);
        el.txError.textContent = '';
    });

    // ===== Transaction Submit =====
    function triggerTxError(msg) {
        el.txError.textContent = msg;
        el.amountBox.classList.remove('shake');
        void el.amountBox.offsetWidth;
        el.amountBox.classList.add('shake');
        showToast(msg, 'error');
    }

    el.txForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const user = state.currentUser;
        if (!user) return;

        const amount = Number(el.txAmount.value);
        if (!Number.isFinite(amount) || amount <= 0) {
            triggerTxError('Amount must be positive!');
            return;
        }

        if (state.mode === 'withdraw' && amount > user.balance) {
            triggerTxError('Insufficient Balance!');
            return;
        }

        const type = state.mode === 'deposit' ? 'Deposit' : 'Withdraw';
        if (type === 'Deposit') {
            user.balance = Number((user.balance + amount).toFixed(2));
            triggerBurst(el.txSubmitBtn);
        } else {
            user.balance = Number((user.balance - amount).toFixed(2));
        }

        user.transactions.push({
            id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
            dateTime: formatDateTime(new Date()),
            type,
            amount: Number(amount.toFixed(2)),
            balanceAfter: user.balance
        });

        saveUsers();
        el.txAmount.value = '';
        el.txError.textContent = '';

        showBalanceDelta(type, amount);
        renderAll();
        showToast(
            `${type === 'Deposit' ? 'Deposit' : 'Withdrawal'} of ${formatINR(amount)} successful!`,
            'success'
        );
    });

    // ===== Filters & Search =====
    el.filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            state.filter = pill.dataset.filter;
            el.filterPills.forEach(p => p.classList.toggle('active', p === pill));
            renderTransactions();
        });
    });

    el.txSearch.addEventListener('input', (e) => {
        state.search = e.target.value;
        renderTransactions();
    });

    // ===== Mask / Copy / Export =====
    el.toggleMaskBtn.addEventListener('click', () => {
        state.masked = !state.masked;
        renderAll();
    });

    el.copyAccBtn.addEventListener('click', async () => {
        if (!state.currentUser) return;
        try {
            await navigator.clipboard.writeText(String(state.currentUser.accountNumber));
            showToast(`Account #${state.currentUser.accountNumber} copied to clipboard`, 'info');
        } catch {
            showToast(`Account Number: ${state.currentUser.accountNumber}`, 'info');
        }
    });

    el.exportBtn.addEventListener('click', () => {
        const user = state.currentUser;
        if (!user || user.transactions.length === 0) {
            showToast('No transaction history to export yet!', 'error');
            return;
        }
        const lines = user.transactions.map(tx =>
            `${tx.dateTime} | Account: ${user.accountNumber} | Name: ${user.name} | ${tx.type}: Rs. ${tx.amount.toFixed(2)} | Balance: Rs. ${tx.balanceAfter.toFixed(2)}`
        ).join('\n') + '\n';

        const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `transactions_${user.accountNumber}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`Exported transactions_${user.accountNumber}.txt`, 'success');
    });

    // ===== Boot =====
    loadUsers();
    if (restoreSession()) {
        showDashboard();
    } else {
        showAuthPortal();
    }
})();
