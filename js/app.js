// --- START: CONFIGURATION ---
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwCJaqYEihjXHPR-TX17V-RUOEI25zYQcFxpsRP5nQ5zph8YYlpoQ7HVABgmlKga87-/exec";
const ADMIN_PASS_B64 = 'MDUyNDAy';
// --- END: CONFIGURATION ---

// --- STATE MANAGEMENT ---
let products = [];
let cart = [];
let favorites = [];
let currentUser = null; // Full user object with loyalty data
let allOrders = [];
let currentCategory = 'new';
let deliveryMethod = 'delivery';
let paymentMethod = 'cashapp';
let tipAmount = 0;
let isProcessingOrder = false;
let debounceTimer;
let pointsToRedeem = 0; // Points user wants to redeem


// --- API COMMUNICATION ---
async function callAppsScript(action, payload) {
    document.body.style.cursor = 'wait';
    try {
        if (action === 'getPromos') {
            return { 'WELCOME10': { discount: 0.10, type: 'percentage' } };
        }
        if (action === 'addPromo') {
            promoCodesData[payload.code] = { discount: payload.value, type: payload.type };
            return { success: true, message: 'Promo added!', data: promoCodesData };
        }
        if (action === 'deletePromo') {
            delete promoCodesData[payload.code];
            return { success: true, message: 'Promo deleted!', data: promoCodesData };
        }

        const res = await fetch(SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action, payload }),
        });
        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
        const response = await res.json();
        if (!response.success) throw new Error(response.error || 'Backend error.');
        return response.data;
    } catch (error) {
        console.error(`Action "${action}" failed:`, error);
        showToast(error.message, 'error');
        throw error;
    } finally {
        document.body.style.cursor = 'default';
    }
}

// --- INITIALIZATION ---
async function init() {
    showLoader(true);
    loadTheme();
    currentUser = getCurrentUser();
    renderAuthState();
    favorites = getFavorites();
    cart = getCart();
    updateCartCount();
    updateTotal();
    renderSkeletonLoader(true);
    try {
        const productsData = await callAppsScript('getProducts');
        products = productsData.map(assignProductTags);
        displayProducts(currentCategory);
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('delivery-date').min = today;
        document.getElementById('delivery-date').value = today;
    } catch (error) {
        showToast('Could not load products. Refreshing might help.', 'error');
    } finally {
        showLoader(false);
        renderSkeletonLoader(false);
    }
}

// --- NEW AUTH LOGIC ---
function openAuthModal() {
    document.getElementById('auth-modal').classList.add('active');
}

function closeAuthModal() {
    document.getElementById('auth-modal').classList.remove('active');
}

function toggleAuthView(event) {
    event.preventDefault();
    const loginView = document.getElementById('login-view');
    const signupView = document.getElementById('signup-view');
    const title = document.getElementById('auth-title');

    if (loginView.style.display !== 'none') {
        loginView.style.display = 'none';
        signupView.style.display = 'block';
        title.textContent = 'Sign Up';
    } else {
        loginView.style.display = 'block';
        signupView.style.display = 'none';
        title.textContent = 'Login';
    }
}

async function handleSignup(event) {
    event.preventDefault();
    const username = document.getElementById('signup-username').value.trim();
    const pin = document.getElementById('signup-pin').value;

    if (pin.length !== 4 || !/^\d{4}$/.test(pin)) {
        showToast('PIN must be exactly 4 digits.', 'error');
        return;
    }
    if (!username) {
        showToast('Username cannot be empty.', 'error');
        return;
    }

    try {
        const result = await callAppsScript('signup', { username, pin });
        currentUser = {
            username: result.username,
            loyaltyPoints: result.loyaltyPoints || 100,
            tier: result.tier || 'Bronze',
            totalSpent: 0,
            orderCount: 0,
            currentStreak: 0
        };
        saveCurrentUser(currentUser);
        renderAuthState();
        closeAuthModal();
        showConfetti();
        playSound('celebrate');
        showToast(`🎉 Welcome! You got 100 bonus points!`, 'success');
        if (result.newAchievements && result.newAchievements.length > 0) {
            setTimeout(() => showAchievementUnlocked(result.newAchievements), 1000);
        }
    } catch (error) {
        // Error toast is already shown by callAppsScript
    }
}

async function handleLogin(event) {
    event.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const pin = document.getElementById('login-pin').value;
    try {
        const result = await callAppsScript('login', { username, pin });
        currentUser = {
            username: result.username,
            loyaltyPoints: result.loyaltyPoints || 0,
            tier: result.tier || 'Bronze',
            totalSpent: result.totalSpent || 0,
            orderCount: result.orderCount || 0,
            currentStreak: result.currentStreak || 0,
            longestStreak: result.longestStreak || 0,
            birthday: result.birthday || '',
            isBirthday: result.isBirthday || false
        };
        saveCurrentUser(currentUser);
        renderAuthState();
        closeAuthModal();
        
        const welcomeMsg = result.isBirthday 
            ? `🎂 Happy Birthday, ${result.username}! Enjoy 3x points today!`
            : `Welcome back, ${result.username}! 💎 ${result.loyaltyPoints} pts`;
        showToast(welcomeMsg, 'success');
        
        // Load full user data in background
        loadFullUserData(username);
    } catch (error) {
        // Error toast is already shown by callAppsScript
    }
}

function logout() {
    currentUser = null;
    pointsToRedeem = 0;
    clearCurrentUser();
    renderAuthState();
    closeProfileDashboard();
    showToast('You have been logged out.', 'info');
}

async function loadFullUserData(username) {
    try {
        const userData = await callAppsScript('getUserData', { username });
        currentUser = { ...currentUser, ...userData };
        saveCurrentUser(currentUser);
        renderAuthState();
    } catch (error) {
        console.error('Failed to load full user data:', error);
    }
}

// --- CORE LOGIC ---

function assignProductTags(product) {
    const tags = new Set();
    const name = product.name.toLowerCase();
    const desc = (product.desc || '').toLowerCase();
    const category = (product.category || '').toLowerCase();
    if (name.includes('chip') || name.includes('pretzel') || name.includes('popcorn') || name.includes('cracker')) tags.add('salty');
    if (name.includes('cookie') || name.includes('candy') || name.includes('gummy') || name.includes('chocolate') || category.includes('drink')) tags.add('sweet');
    if (name.includes('jerky') || name.includes('nuts') || name.includes('mix')) tags.add('savory');
    product.tags = Array.from(tags);
    return product;
}

function debounceSearch() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
        searchProducts();
    }, 300);
}

function searchProducts() {
    const searchTerm = document.getElementById('search-input').value.toLowerCase();
    const filtered = products.filter(p => p.name.toLowerCase().includes(searchTerm) || (p.desc && p.desc.toLowerCase().includes(searchTerm)) || (p.category && p.category.toLowerCase().includes(searchTerm)));
    displayFilteredProducts(filtered);
}

function filterCategory(category, event) {
    currentCategory = category;
    displayProducts(category);
    document.getElementById('search-input').value = '';
    document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
    event.target.classList.add('active');
}

function toggleFavorite(productId, event) {
    event.stopPropagation();
    const favIndex = favorites.indexOf(productId);
    if (favIndex > -1) favorites.splice(favIndex, 1);
    else favorites.push(productId);
    saveFavorites();
    event.target.classList.toggle('favorited');
    if (currentCategory === 'favorites') displayProducts('favorites');
}

// --- CART & CHECKOUT LOGIC ---
function addToCart(productId, button, quantityToAdd = 1) {
    const product = products.find(p => p.id == productId);
    if (!product || product.stock <= 0) return;
    flyToCartAnimation(productId);
    const existingItem = cart.find(item => item.id == productId);
    if (existingItem) {
        if (existingItem.quantity + quantityToAdd > product.stock) { showToast(`Only ${product.stock} available!`, 'error'); return; }
        existingItem.quantity += quantityToAdd;
    } else {
        if (quantityToAdd > product.stock) { showToast(`Only ${product.stock} available!`, 'error'); return; }
        cart.push({ ...product, quantity: quantityToAdd });
    }
    saveCart();
    showToast(`${product.name} added to cart!`, 'success');
    updateCartCount();
    updateTotal();
}

function addToCartFromDetail(productId, event) {
    rippleEffect(event);
    const button = event.currentTarget;
    const quantity = parseInt(document.getElementById('detail-quantity-value').textContent);
    addToCart(productId, null, quantity); 
    button.textContent = 'Added ✓';
    button.classList.add('added');
    button.disabled = true;
    setTimeout(() => { closeProductDetail(); }, 1000);
}

function updateQuantity(productId, change) { 
    const item = cart.find(i => i.id == productId); 
    const product = products.find(p => p.id == productId); 
    if (!item || !product) return; 
    const newQuantity = item.quantity + change; 
    if (newQuantity > product.stock) { showToast(`Only ${product.stock} available!`, 'error'); return; } 
    item.quantity = newQuantity; 
    if (item.quantity <= 0) cart = cart.filter(i => i.id != productId); 
    saveCart(); displayCartItems(); updateCartCount(); 
}

function updateTotal() { 
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0); 
    const vendingSubtotal = cart.reduce((sum, item) => sum + ((item.vendingPrice || item.price) * item.quantity), 0); 
    const vendingFee = vendingSubtotal * 0.20; 
    const vendingTotal = vendingSubtotal + vendingFee; 
    let discount = 0; 
    
    // Points redemption discount
    if (pointsToRedeem > 0) {
        const pointsDiscount = pointsToRedeem / 100; // 100 points = $1
        discount += pointsDiscount;
        document.getElementById('points-discount-display').textContent = `Points Redeemed: -$${pointsDiscount.toFixed(2)}`;
        document.getElementById('points-discount-display').style.display = 'block';
    } else {
        document.getElementById('points-discount-display').style.display = 'none';
    }
    
    const finalSubtotal = Math.max(0, subtotal - discount);
    const savings = vendingTotal - finalSubtotal; 
    const savingsDisplay = document.getElementById('savings-display'); 
    if (savings > 0) { 
        savingsDisplay.innerHTML = `Price at Vending Machine: <del>$${vendingTotal.toFixed(2)}</del><br>You Save: <strong>$${savings.toFixed(2)}!</strong>`; 
        savingsDisplay.style.display = 'block'; 
    } else { 
        savingsDisplay.style.display = 'none'; 
    }
    
    // Calculate points that will be earned
    if (currentUser && finalSubtotal > 0) {
        const multiplier = getPointsMultiplier();
        const basePoints = Math.floor(finalSubtotal * 10); // 10 points per dollar
        const earnedPoints = Math.floor(basePoints * multiplier);
        document.getElementById('points-earn-display').innerHTML = `You'll earn: <strong>✨ ${earnedPoints} points</strong> ${multiplier > 1 ? `(${multiplier}x bonus!)` : ''}`;
        document.getElementById('points-earn-display').style.display = 'block';
    } else {
        document.getElementById('points-earn-display').style.display = 'none';
    }
    
    document.getElementById('total-amount').textContent = `$${finalSubtotal.toFixed(2)}`; 
    document.getElementById('cart-button-total').textContent = `$${finalSubtotal.toFixed(2)}`;
    updateCheckoutTotal(); 
}

function getPointsMultiplier() {
    if (!currentUser) return 1;
    
    let multiplier = 1;
    
    // Tier multiplier
    switch(currentUser.tier) {
        case 'Silver': multiplier = 1.5; break;
        case 'Gold': multiplier = 2; break;
        case 'Platinum': multiplier = 3; break;
    }
    
    // Birthday bonus
    if (currentUser.isBirthday) {
        multiplier *= 3;
    }
    
    // Streak bonus
    if (currentUser.currentStreak >= 4) {
        multiplier *= 1.1;
    }
    
    return multiplier;
}

function updateCheckoutTotal() { 
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0); 
    let total = subtotal;
    
    // Points redemption discount
    if (pointsToRedeem > 0) {
        total -= pointsToRedeem / 100;
    }
    
    total = Math.max(0, total);
    total += tipAmount; 
    document.getElementById('checkout-total-amount').textContent = `$${total.toFixed(2)}`; 
}

function proceedToCheckout(event) {
    rippleEffect(event);
    if (cart.length === 0) {
        showToast('Your cart is empty!', 'error');
        return;
    }
    if (!currentUser) {
        showToast('Please login to place an order.', 'info');
        openAuthModal();
        return;
    }
    const customerNameInput = document.getElementById('customer-name');
    customerNameInput.value = currentUser.username;
    customerNameInput.readOnly = true;

    const hasSnacks = cart.some(item => (item.category || '').toLowerCase().includes('snack'));
    const hasDrinks = cart.some(item => (item.category || '').toLowerCase().includes('drink'));
    if (!hasDrinks) showUpsellModal('drinks');
    else if (!hasSnacks) showUpsellModal('snacks');
    else showCheckoutFlow();
}

function showCheckoutFlow() {
    document.getElementById('cart-view').style.display = 'none';
    document.getElementById('checkout-view').classList.add('active');
    navigateToStep(1);
}

function backToCart() { 
    document.getElementById('checkout-view').classList.remove('active');
    document.getElementById('cart-view').style.display = 'block';
}

function validateAndGoToStep(stepNumber, event) {
    rippleEffect(event);
    const name = document.getElementById('customer-name').value.trim();
    if (!name) { showToast('Please enter your name', 'error'); return; }
    navigateToStep(stepNumber);
}

async function placeOrder() {
    if (!currentUser) {
        showToast('You are not logged in. Please login to continue.', 'error');
        resetSwipeButton();
        openAuthModal();
        return;
    }
    const name = currentUser.username;

    const isGift = document.getElementById('is-gift').checked;
    const recipientName = document.getElementById('recipient-name').value.trim();
    if (isGift && !recipientName) { showToast('Please enter the recipient\'s name.', 'error'); navigateToStep(1); resetSwipeButton(); return; }
    const giftInfo = isGift ? { recipientName, message: document.getElementById('gift-message').value.trim() } : null;
    let deliveryInfo = {};
    if (deliveryMethod === 'delivery') {
        const location = document.getElementById('delivery-location').value;
        deliveryInfo = { location: location === 'other' ? document.getElementById('other-location').value.trim() : location, date: document.getElementById('delivery-date').value, time: document.getElementById('delivery-time').value, };
        if (deliveryInfo.location === '') { showToast('Please specify delivery location.', 'error'); navigateToStep(2); resetSwipeButton(); return; }
    }
    const orderId = 'LS' + Date.now().toString().slice(-6);
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    let discount = 0;
    
    // Add points redemption discount
    if (pointsToRedeem > 0) {
        discount += pointsToRedeem / 100; // 100 points = $1
    }
    
    const total = Math.max(0, subtotal - discount);
    const finalTip = deliveryMethod === 'delivery' ? tipAmount : 0;
    
    // Calculate points earned
    const multiplier = getPointsMultiplier();
    const basePoints = Math.floor(total * 10);
    const pointsEarned = Math.floor(basePoints * multiplier);
    
    const order = { 
        orderId, 
        customerName: name, 
        username: name,
        items: cart.map(i => ({id: i.id, name: i.name, quantity: i.quantity, price: i.price})), 
        subtotal, 
        discount, 
        tip: finalTip, 
        grandTotal: total + finalTip, 
        deliveryMethod, 
        paymentMethod, 
        status: 'pending', 
        timestamp: new Date().toISOString(), 
        giftInfo, 
        deliveryInfo,
        pointsEarned: pointsEarned,
        pointsRedeemed: pointsToRedeem,
        tier: currentUser.tier
    };

    try {
        const response = await callAppsScript('placeOrder', order);
        
        // Update local user data
        if (currentUser) {
            currentUser.loyaltyPoints = (currentUser.loyaltyPoints || 0) + pointsEarned - pointsToRedeem;
            currentUser.orderCount = (currentUser.orderCount || 0) + 1;
            currentUser.totalSpent = (currentUser.totalSpent || 0) + order.grandTotal;
            saveCurrentUser(currentUser);
        }
        
        document.getElementById('order-id').textContent = orderId;
        const paymentInstructions = document.getElementById('payment-instructions');
        const finalAmount = order.grandTotal.toFixed(2);
        let redirectUrl = null;
        switch(paymentMethod) {
            case 'venmo': redirectUrl = `https://venmo.com/shipsandsips?txn=pay&amount=${finalAmount}`; break;
            case 'cashapp': redirectUrl = `https://cash.app/$Shipsandsips/${finalAmount}`; break;
            case 'paypal': redirectUrl = `https://www.paypal.com/paypalme/bluerobinhood/${finalAmount}`; break;
        }
        paymentInstructions.innerHTML = redirectUrl ? `Redirecting to ${paymentMethod}...` : `Please pay <strong>$${finalAmount}</strong> in person.`;
        
        // Show points earned
        const successPointsEl = document.getElementById('success-points-earned');
        if (successPointsEl && pointsEarned > 0) {
            successPointsEl.innerHTML = `<div class="points-celebration">🎉 You earned <strong>${pointsEarned} points!</strong></div>`;
            successPointsEl.style.display = 'block';
        }
        
        document.getElementById('checkout-view').classList.remove('active');
        document.getElementById('success-view').classList.add('active');
        
        // Show confetti for order success
        showConfetti();
        playSound('purchase');
        showToast(response.message, 'success');
        
        // Show achievement notifications
        if (response.newAchievements && response.newAchievements.length > 0) {
            setTimeout(() => showAchievementUnlocked(response.newAchievements), 1500);
        }
        
        if (redirectUrl) setTimeout(() => { window.location.href = redirectUrl; }, 3000);
        
        cart = []; 
        saveCart(); 
        tipAmount = 0;
        pointsToRedeem = 0;
        updateCartCount(); 
        updateTotal();
        
        // Refresh user data to update stats immediately
        if (currentUser && currentUser.username) {
            await loadFullUserData(currentUser.username);
        }
        
        init();
    } catch (error) { 
        resetSwipeButton(); 
    }
}

function newOrder(event) {
    rippleEffect(event);
    closeCart(); 
    if(currentUser) document.getElementById('customer-name').value = currentUser.username;
    else document.getElementById('customer-name').value = '';
    
    document.getElementById('is-gift').checked = false; 
    toggleGiftOptions(); 
    resetSwipeButton(); 
}

// --- ADMIN & TRACKING ---
// This overwrites the simple modal-opening function from ui.js
function openTracking() {
    document.getElementById('tracking-modal').classList.add('active');
    
    // If the user is logged in, automatically look up their orders.
    if (currentUser) {
        // We call lookupOrders without an event, triggering the automatic lookup.
        lookupOrders();
    }
}

async function lookupOrders(event) {
    // Only create a ripple effect if this was triggered by a button click
    if (event) {
        rippleEffect(event);
    }
    const nameInput = document.getElementById('tracking-name');
    let nameToLookup = nameInput.value.trim();

    // If called automatically by openTracking, or if the input is empty for a logged-in user
    if (currentUser && !nameToLookup) {
         nameToLookup = currentUser.username;
         nameInput.value = nameToLookup; // pre-fill for user convenience
    }
    
    if (!nameToLookup) { showToast('Please enter a name to lookup', 'error'); return; }

    try {
        const userOrders = await callAppsScript('getOrders', { customerName: nameToLookup });
        const ordersList = document.getElementById('orders-list');
        if (userOrders.length === 0) { ordersList.innerHTML = `<div class="empty-cart"><div>No orders for "${nameToLookup}"</div></div>`; }
        else {
            ordersList.innerHTML = userOrders.map(order => {
                const items = JSON.parse(order.items || '[]');
                const itemsHtml = items.map(item => `<li>${item.quantity}x ${item.name}</li>`).join('');
                return `<div class="order-card"> <div class="order-header"> <span class="order-id">#${order.orderId}</span> <span class="order-status ${order.status}">${order.status}</span> </div> <div class="order-details"> <div>📅 ${new Date(order.timestamp).toLocaleDateString()}</div> <div>💰 Total: $${parseFloat(order.grandTotal).toFixed(2)}</div> <div style="margin-top: 10px;"> <strong>Items:</strong> <ul>${itemsHtml}</ul> </div> </div> </div>`;
            }).join('');
             // Only show toast on manual lookup, not automatic.
            if (event) {
                showToast('Orders found!', 'success');
            }
        }
    } catch (error) {}
}

function checkAdminCode(event) {
    rippleEffect(event);
    const code = document.getElementById('passcode-input').value;
    if (code === atob(ADMIN_PASS_B64)) {
        closePasscodeModal();
        document.getElementById('admin-modal').classList.add('active');
        loadAdminData();
    } else {
        showToast('Invalid passcode', 'error');
    }
}

async function loadAdminData() { 
    try { 
        const data = await callAppsScript('getAdminData'); 
        allOrders = data.orders; 
        products = data.inventory; 
        loadAdminOrders(); 
        loadInventory(); 
        loadDashboard(); 
        loadAdminPromos(); 
    } catch (error) {} 
}

async function saveInventoryChanges(event) { 
    rippleEffect(event); 
    try { 
        const response = await callAppsScript('updateInventory', products); 
        showToast(response.message, 'success'); 
        displayProducts(currentCategory); 
    } catch (error) {} 
}

async function updateOrderStatus(orderId, status, event) { 
    rippleEffect(event); 
    try { 
        const response = await callAppsScript('updateOrderStatus', { orderId, newStatus: status }); 
        showToast(response.message, 'success'); 
        loadAdminData(); 
    } catch (error) {} 
}

function toggleNewStatus(productId) { 
    const product = products.find(p => p.id == productId); 
    if (product) product.isNew = !product.isNew; 
}

function updateLocalStock(productId, newStock) { 
    const product = products.find(p => p.id == productId); 
    if (product) product.stock = parseInt(newStock) || 0; 
}

// --- FORMS & HELPERS ---
function toggleGiftOptions() { document.getElementById('gift-fields').classList.toggle('active', document.getElementById('is-gift').checked); }
function handleLocationChange() { document.getElementById('other-location-group').style.display = (document.getElementById('delivery-location').value === 'other') ? 'block' : 'none'; }
function selectDelivery(element, method) { deliveryMethod = method; document.querySelectorAll('.delivery-option').forEach(el => el.classList.remove('selected')); element.classList.add('selected'); }
function selectTip(value, type, element) { const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0); const customTipInput = document.getElementById('custom-tip'); document.querySelectorAll('.tip-option').forEach(el => el.classList.remove('selected')); if (element) element.classList.add('selected'); if (type === 'percent') { tipAmount = subtotal * value; customTipInput.style.display = 'none'; } else if (type === 'custom') { customTipInput.style.display = 'block'; customTipInput.focus(); tipAmount = parseFloat(customTipInput.value) || 0; } else if (type === 'customValue') { tipAmount = parseFloat(value) || 0; } updateCheckoutTotal(); }
function selectPayment(element, method) { paymentMethod = method; document.querySelectorAll('.payment-option').forEach(el => el.classList.remove('selected')); element.classList.add('selected'); }

function addItemFromUpsell(id, btn) { addToCart(id); btn.textContent = '✓'; btn.disabled = true; }
function continueToCheckoutFromUpsell(event) { rippleEffect(event); closeUpsellModal(false); showCheckoutFlow(); }

// --- POINTS & REWARDS FUNCTIONS ---
function openRedeemPoints() {
    if (!currentUser || !currentUser.loyaltyPoints) {
        showToast('Please login to redeem points.', 'info');
        return;
    }
    
    const availablePoints = currentUser.loyaltyPoints || 0;
    const maxRedeemable = Math.floor(availablePoints / 100) * 100; // Round down to nearest 100
    
    if (maxRedeemable < 100) {
        showToast('You need at least 100 points to redeem (worth $1 off).', 'info');
        return;
    }
    
    const dollarValue = maxRedeemable / 100; // 100 points = $1
    const message = `You have ${availablePoints} points.\n\nRedeem ${maxRedeemable} points for $${dollarValue} off?`;
    
    if (confirm(message)) {
        pointsToRedeem = maxRedeemable;
        updateTotal();
        showToast(`✨ ${maxRedeemable} points applied! ($${dollarValue} off)`, 'success');
        playSound('redeem');
    }
}

function cancelPointsRedemption() {
    pointsToRedeem = 0;
    updateTotal();
    showToast('Points redemption cancelled.', 'info');
}

function showAchievementUnlocked(achievements) {
    achievements.forEach((achievement, index) => {
        setTimeout(() => {
            playSound('achievement');
            const toast = document.createElement('div');
            toast.className = 'achievement-toast';
            toast.innerHTML = `
                <div class="achievement-icon">🏆</div>
                <div class="achievement-content">
                    <div class="achievement-title">Achievement Unlocked!</div>
                    <div class="achievement-name">${achievement}</div>
                </div>
            `;
            document.body.appendChild(toast);
            
            setTimeout(() => toast.classList.add('show'), 100);
            setTimeout(() => {
                toast.classList.remove('show');
                setTimeout(() => toast.remove(), 500);
            }, 4000);
        }, index * 1000);
    });
}

function showConfetti() {
    // Create confetti effect
    for (let i = 0; i < 50; i++) {
        setTimeout(() => {
            const confetti = document.createElement('div');
            confetti.className = 'confetti';
            confetti.style.left = Math.random() * 100 + '%';
            confetti.style.animationDelay = Math.random() * 0.5 + 's';
            confetti.style.backgroundColor = ['#FFD700', '#FF6B6B', '#4CAF50', '#2196F3'][Math.floor(Math.random() * 4)];
            document.body.appendChild(confetti);
            
            setTimeout(() => confetti.remove(), 3000);
        }, i * 30);
    }
    playSound('celebrate');
}

// --- SOUND EFFECTS ---
const sounds = {
    purchase: new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBjGJ0fDTgjMGHm2/7+OZURE='),
    celebrate: new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBjGJ0fDTgjMGHm2/7+OZURE='),
    achievement: new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBjGJ0fDTgjMGHm2/7+OZURE='),
    redeem: new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBjGJ0fDTgjMGHm2/7+OZURE=')
};

function playSound(type) {
    try {
        const sound = sounds[type];
        if (sound) {
            sound.currentTime = 0;
            sound.volume = 0.3;
            sound.play().catch(err => console.log('Audio play failed:', err));
        }
    } catch (err) {
        console.log('Sound error:', err);
    }
}

// --- EVENT LISTENERS ---
window.addEventListener('load', init);