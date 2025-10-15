/**
 * Functions for DOM manipulation and UI updates.
 */

function showLoader(show) {
    document.getElementById('loader').style.display = show ? 'block' : 'none';
}

function toggleTheme() {
    const currentTheme = document.body.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    document.body.setAttribute('data-theme', newTheme);
    document.getElementById('theme-icon').textContent = newTheme === 'light' ? '☀️' : '🌙';
    saveTheme(newTheme);
}

function loadTheme() {
    const savedTheme = getTheme();
    document.body.setAttribute('data-theme', savedTheme);
    document.getElementById('theme-icon').textContent = savedTheme === 'light' ? '☀️' : '🌙';
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    toast.innerHTML = `<span class="toast-icon">${icons[type]}</span><span class="toast-message">${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => { toast.remove(); }, 4000);
}

function renderSkeletonLoader(show) {
    const grid = document.getElementById('products-grid');
    if (show) {
        grid.innerHTML = Array(6).fill('<div class="skeleton-card"></div>').join('');
    } else {
        if (grid.querySelector('.skeleton-card')) grid.innerHTML = '';
    }
}

function renderAuthState() {
    const welcomeEl = document.getElementById('welcome-message');
    const profileBtn = document.getElementById('profile-btn');
    if (currentUser) {
        const points = currentUser.loyaltyPoints || 0;
        const tier = currentUser.tier || 'Bronze';
        const streak = currentUser.currentStreak || 0;
        
        // Tier images
        const tierImages = {
            'Bronze': 'public/rank1.png',
            'Silver': 'public/rank2.png',
            'Gold': 'public/rank3.png',
            'Platinum': 'public/rank4.png'
        };
        
        // Streak display
        const streakDisplay = streak > 0 ? `<span class="streak-badge"><img src="public/fire.png" class="fire-icon"/> ${streak}</span>` : '';
        
        welcomeEl.innerHTML = `
            <div class="user-welcome">
                <strong><img src="${tierImages[tier]}" class="tier-icon-inline"/> ${currentUser.username}</strong> 
                ${streakDisplay}
                <span class="points-badge"><img src="public/coin.png" class="coin-inline"/> ${points} pts</span>
            </div>
        `;
        profileBtn.innerHTML = `<img src="${tierImages[tier]}" class="profile-tier-icon"/>`;
        profileBtn.classList.add('logged-in', tier.toLowerCase());
        // Clicking profile opens profile dashboard
        profileBtn.onclick = () => { openProfileDashboard() }; 
    } else {
        welcomeEl.innerHTML = 'Login to earn points & rewards!';
        profileBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`;
        profileBtn.classList.remove('logged-in', 'bronze', 'silver', 'gold', 'platinum');
        profileBtn.onclick = () => { openAuthModal() };
    }
}

function displayProducts(category) {
    let filtered;
    if (category === 'favorites') filtered = products.filter(p => favorites.includes(p.id));
    else if (category === 'new') filtered = products.filter(p => p.isNew);
    else {
         filtered = products.filter(p => {
            if (!p.category) return false;
            const productCategory = p.category.toLowerCase();
            if (category === 'snacks') return productCategory === 'snacks' || productCategory === 'snack';
            if (category === 'drinks') return productCategory === 'drinks' || productCategory === 'drink';
            return productCategory === category;
        });
    }
    displayFilteredProducts(filtered);
}

function displayFilteredProducts(productsToDisplay) {
    const grid = document.getElementById('products-grid');
    renderSkeletonLoader(false);
    if (!productsToDisplay || productsToDisplay.length === 0) {
        let message = "No snacks match your search.";
        if (currentCategory === 'favorites') message = "You haven't added any favorites yet!";
        grid.innerHTML = `<div class="empty-cart" style="grid-column: 1 / -1;">
            <img src="emptycart.png" class="empty-cart-icon" alt="Empty Cart">
            <div>${message}</div>
        </div>`;
        return;
    }
    grid.innerHTML = productsToDisplay.map(product => {
        const isOutOfStock = product.stock <= 0;
        const isFavorited = favorites.includes(product.id);
        const desc = product.desc || '';
        const priceOrBadge = isOutOfStock 
            ? '<span class="out-of-stock-badge">Out of Stock</span>'
            : `<div class="product-price">$${parseFloat(product.price).toFixed(2)}</div>`;
        return `
            <div id="product-card-${product.id}" class="product-card ${isOutOfStock ? 'out-of-stock' : ''}" onclick="${isOutOfStock ? '' : `openProductDetail(${product.id})`}">
                <button class="favorite-btn ${isFavorited ? 'favorited' : ''}" onclick="toggleFavorite(${product.id}, event)">♥</button>
                ${product.isNew ? '<span class="new-badge">NEW</span>' : ''}
                <div class="product-image">
                   <img src="${product.imageUrl}" alt="${product.name}" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.src='https://placehold.co/80x80/1a1a1a/ffffff?text=Snack'">
                </div>
                <div class="product-info">
                    <div class="product-name">${product.name}</div>
                    <div class="product-desc">${desc.split(' ').slice(0, 3).join(' ')}...</div>
                </div>
                ${priceOrBadge}
            </div>`;
    }).join('');

    const cards = grid.querySelectorAll('.product-card');
    cards.forEach((card, index) => {
        card.style.animationDelay = `${index * 50}ms`;
        card.style.animationPlayState = 'running';
    });
}

function openProductDetail(productId) {
    const product = products.find(p => p.id == productId);
    if (!product) return;
    const modalContent = document.getElementById('product-detail-content');
    modalContent.innerHTML = `
        <div class="modal-handle"></div>
        <div class="detail-image-container">
            <button class="close-modal" onclick="closeProductDetail()">×</button>
            <img src="${product.imageUrl}" alt="${product.name}" class="detail-main-image" onerror="this.src='https://placehold.co/300x300/1a1a1a/ffffff?text=Snack'">
        </div>
        <div class="detail-info-container">
            <h2 class="detail-name">${product.name}</h2>
            ${product.isNew ? '<span class="detail-new-badge">NEW</span>' : ''}
            <p class="detail-desc">${product.desc}</p>
            <div class="detail-price" id="detail-price-value">$${parseFloat(product.price).toFixed(2)}</div>
            <div class="quantity-controls detail-quantity">
                <button class="qty-btn" onclick="updateDetailQuantity(-1, ${product.stock}, ${product.price})">▼</button>
                <span class="quantity" id="detail-quantity-value">1</span>
                <button class="qty-btn" onclick="updateDetailQuantity(1, ${product.stock}, ${product.price})">▲</button>
            </div>
            <div class="stock-info">${product.stock <= 5 && product.stock > 0 ? `Only ${product.stock} left in stock!` : ''}</div>
            <button id="add-to-cart-detail-btn" class="btn-primary" onclick="addToCartFromDetail(${product.id}, event)">Add To Cart</button>
        </div>`;
    document.getElementById('product-detail-modal').classList.add('active');
}

function closeProductDetail() { document.getElementById('product-detail-modal').classList.remove('active'); }

function updateDetailQuantity(change, stock, price) {
    const qtySpan = document.getElementById('detail-quantity-value');
    const priceSpan = document.getElementById('detail-price-value');
    let newQty = parseInt(qtySpan.textContent) + change;
    if (newQty > 0 && newQty <= stock) { qtySpan.textContent = newQty; priceSpan.textContent = `$${(newQty * price).toFixed(2)}`; } 
    else if (newQty > stock) { showToast(`Only ${stock} available!`, 'error'); }
}

function flyToCartAnimation(productId) {
    const productCard = document.getElementById(`product-card-${productId}`);
    if (!productCard) return; 
    const productImage = productCard.querySelector('.product-image img');
    const cartButton = document.querySelector('.cart-button');
    if (!productImage || !cartButton) return;
    const rect = productImage.getBoundingClientRect();
    const flyingImg = productImage.cloneNode(true);
    flyingImg.classList.add('fly-to-cart-img');
    flyingImg.style.left = `${rect.left}px`;
    flyingImg.style.top = `${rect.top}px`;
    flyingImg.style.width = `${rect.width}px`;
    flyingImg.style.height = `${rect.height}px`;
    document.body.appendChild(flyingImg);
    setTimeout(() => {
        const cartRect = cartButton.getBoundingClientRect();
        flyingImg.style.left = `${cartRect.left + cartRect.width / 2}px`;
        flyingImg.style.top = `${cartRect.top + cartRect.height / 2}px`;
        flyingImg.style.width = '0px'; flyingImg.style.height = '0px'; flyingImg.style.opacity = '0';
    }, 10);
    setTimeout(() => {
        cartButton.classList.add('pulsate');
        flyingImg.remove();
        setTimeout(() => cartButton.classList.remove('pulsate'), 500);
    }, 500);
}

function updateCartCount() {
    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    document.getElementById('cart-item-count').textContent = count;
}

function openCart() { document.getElementById('cart-modal').classList.add('active'); displayCartItems(); showCartView(); }
function closeCart() { document.getElementById('cart-modal').classList.remove('active'); }

function displayCartItems() { 
    const container = document.getElementById('cart-items'); 
    if (cart.length === 0) { 
        container.innerHTML = `<div class="empty-cart">
            <img src="emptycart.png" class="empty-cart-icon" alt="Empty Cart">
            <div>Your cart is empty</div>
        </div>`; 
    } else { 
        container.innerHTML = cart.map(item => `
            <div class="cart-item">
                <img src="${item.imageUrl}" class="cart-item-image" onerror="this.src='https://placehold.co/60x60/1a1a1a/ffffff?text=Snack'">
                <div class="cart-item-info">
                    <div class="cart-item-name">${item.name}</div>
                    <div class="cart-item-price">$${(item.price * item.quantity).toFixed(2)}</div>
                </div>
                <div class="quantity-controls">
                    <button class="qty-btn" onclick="updateQuantity(${item.id}, -1)">−</button>
                    <span class="quantity">${item.quantity}</span>
                    <button class="qty-btn" onclick="updateQuantity(${item.id}, 1)">+</button>
                </div>
            </div>`).join('');
        
        // Add points redemption section if user is logged in
        if (currentUser && currentUser.loyaltyPoints >= 100) {
            const redeemSection = document.createElement('div');
            redeemSection.className = 'redeem-section';
            redeemSection.innerHTML = `
                <div class="redeem-prompt">
                    💎 You have ${currentUser.loyaltyPoints} points
                    ${pointsToRedeem > 0 ? 
                        `<button class="btn-secondary small" onclick="cancelPointsRedemption()">Cancel Redemption</button>` :
                        `<button class="btn-primary small" onclick="openRedeemPoints()">Redeem Points</button>`
                    }
                </div>
            `;
            container.appendChild(redeemSection);
        }
    } 
    updateTotal(); 
}

function renderCheckoutSummary() {
    const list = document.getElementById('summary-items-list');
    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    document.getElementById('summary-item-count').textContent = count;

    list.innerHTML = cart.map(item => `
        <div class="summary-item">
            <span>${item.quantity}x ${item.name}</span>
            <span>$${(item.quantity * item.price).toFixed(2)}</span>
        </div>
    `).join('');
}

function navigateToStep(stepNumber) {
    document.querySelectorAll('.progress-bar .step').forEach((step, index) => {
        if (index < stepNumber) {
            step.classList.add('active');
        } else {
            step.classList.remove('active');
        }
        if (index + 1 === stepNumber) {
            step.classList.add('active');
        }
    });

    document.querySelectorAll('.checkout-step').forEach(step => step.classList.remove('active'));
    let targetStepId;
    if (stepNumber === 1) targetStepId = 'step-1-info';
    if (stepNumber === 2) targetStepId = 'step-2-details';
    if (stepNumber === 3) targetStepId = 'step-3-payment';
    document.getElementById(targetStepId).classList.add('active');
    
    if (stepNumber === 2) {
        const isDelivery = (deliveryMethod === 'delivery');
        document.getElementById('delivery-details').style.display = isDelivery ? 'block' : 'none';
        document.getElementById('pickup-instructions').style.display = isDelivery ? 'none' : 'block';
    }
    if (stepNumber === 3) {
        renderCheckoutSummary();
        updateCheckoutTotal();
        document.getElementById('tip-section').style.display = (deliveryMethod === 'delivery') ? 'block' : 'none';
        initSwipeToOrder();
    }
}

function showCartView() { 
    document.getElementById('cart-view').style.display = 'block'; 
    document.getElementById('checkout-view').classList.remove('active'); 
    document.getElementById('success-view').classList.remove('active');
    document.querySelectorAll('.checkout-step').forEach(step => step.classList.remove('active'));
}

function openTracking() { document.getElementById('tracking-modal').classList.add('active'); }
function closeTracking() { document.getElementById('tracking-modal').classList.remove('active'); }

function openProfileDashboard() {
    if (!currentUser) {
        openAuthModal();
        return;
    }
    
    const modal = document.getElementById('profile-modal');
    if (!modal) return;
    
    const points = currentUser.loyaltyPoints || 0;
    const tier = currentUser.tier || 'Bronze';
    const orderCount = currentUser.orderCount || 0;
    const totalSpent = currentUser.totalSpent || 0;
    const currentStreak = currentUser.currentStreak || 0;
    const longestStreak = currentUser.longestStreak || 0;
    
    // Calculate tier progress
    const tierThresholds = { Bronze: 0, Silver: 50, Gold: 150, Platinum: 300 };
    const currentThreshold = tierThresholds[tier];
    const nextTier = tier === 'Bronze' ? 'Silver' : tier === 'Silver' ? 'Gold' : tier === 'Gold' ? 'Platinum' : null;
    const nextThreshold = nextTier ? tierThresholds[nextTier] : 300;
    const progress = nextTier ? Math.min(100, (totalSpent / nextThreshold) * 100) : 100;
    
    // Tier images
    const tierImages = {
        'Bronze': 'public/rank1.png',
        'Silver': 'public/rank2.png',
        'Gold': 'public/rank3.png',
        'Platinum': 'public/rank4.png'
    };
    
    const content = document.getElementById('profile-content');
    content.innerHTML = `
        <div class="profile-header">
            <div class="profile-avatar ${tier.toLowerCase()}">
                <img src="${tierImages[tier]}" alt="${tier}" class="tier-icon-large" />
            </div>
            <div class="profile-info">
                <h2 class="profile-username">${currentUser.username}</h2>
                <div class="profile-tier">
                    <img src="${tierImages[tier]}" alt="${tier}" class="tier-icon-small" />
                    ${tier} Member
                </div>
            </div>
        </div>
        
        <div class="info-section">
            <button class="info-btn" onclick="toggleInfoPanel()">ℹ️ How Points Work</button>
        </div>
        
        <div class="info-panel" id="info-panel" style="display: none;">
            <h4>💰 Earning Points</h4>
            <p>• Earn 10 points per $1 spent</p>
            <p>• Points multiply with your tier and bonuses!</p>
            
            <h4>🏆 Tier Bonuses</h4>
            <p>• <img src="public/rank1.png" class="tier-icon-inline"/> Bronze: 1x points</p>
            <p>• <img src="public/rank2.png" class="tier-icon-inline"/> Silver: 1.5x points (spend $50)</p>
            <p>• <img src="public/rank3.png" class="tier-icon-inline"/> Gold: 2x points (spend $150)</p>
            <p>• <img src="public/rank4.png" class="tier-icon-inline"/> Platinum: 3x points (spend $300)</p>
            
            <h4>🎁 Extra Bonuses</h4>
            <p>• 🎂 Birthday: 3x multiplier</p>
            <p>• <img src="public/fire.png" class="fire-icon"/> 4+ week streak: 1.1x multiplier</p>
            <p>• ⏰ Happy Hour: 2x multiplier</p>
            <p>• All bonuses stack!</p>
            
            <h4>💎 Redeeming Points</h4>
            <p>• 100 points = <img src="public/coin.png" class="coin-inline"/> 1 off your order</p>
            <p>• Redeem in multiples of 100 points</p>
            <p>• Points expire after 90 days</p>
        </div>
        
        <div class="profile-stats-grid">
            <div class="stat-box">
                <div class="stat-value"><img src="public/coin.png" class="coin-icon"/> ${points}</div>
                <div class="stat-label">Points</div>
            </div>
            <div class="stat-box">
                <div class="stat-value"><img src="public/fire.png" class="fire-icon"/> ${currentStreak}</div>
                <div class="stat-label">Streak</div>
            </div>
            <div class="stat-box">
                <div class="stat-value"><img src="public/orders.png" class="orders-icon"/> ${orderCount}</div>
                <div class="stat-label">Orders</div>
            </div>
            <div class="stat-box">
                <div class="stat-value"><img src="public/coin.png" class="coin-icon"/> ${totalSpent.toFixed(0)}</div>
                <div class="stat-label">Spent</div>
            </div>
        </div>
        
        ${nextTier ? `
        <div class="tier-progress-section">
            <div class="tier-progress-header">
                <span>Progress to ${nextTier} <img src="${tierImages[nextTier]}" class="tier-icon-inline"/></span>
                <span><img src="public/coin.png" class="coin-inline"/> ${totalSpent.toFixed(0)} / <img src="public/coin.png" class="coin-inline"/> ${nextThreshold}</span>
            </div>
            <div class="tier-progress-bar">
                <div class="tier-progress-fill" style="width: ${progress}%"></div>
            </div>
        </div>
        ` : `
        <div class="max-tier-badge">
            🎉 You've reached the highest tier!
        </div>
        `}
        
        <div class="profile-actions">
            <button class="btn-secondary" onclick="closeProfileDashboard(); openTracking();"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect></svg> View Orders</button>
            ${points >= 100 ? `<button class="btn-secondary" onclick="closeProfileDashboard(); openCart(); openRedeemPoints();"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path></svg> Redeem Points</button>` : ''}
            <button class="btn-logout" onclick="logout()"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg> Logout</button>
        </div>
        
        <div class="profile-achievements">
            <h3>🏆 Achievements</h3>
            <div id="achievements-grid"></div>
        </div>
    `;
    
    renderAchievements();
    modal.classList.add('active');
}

function toggleInfoPanel() {
    const panel = document.getElementById('info-panel');
    if (panel) {
        panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    }
}

// Leaderboard Dropdown
let leaderboardDropdownOpen = false;

async function toggleLeaderboardDropdown() {
    const dropdown = document.getElementById('leaderboard-dropdown');
    
    if (!leaderboardDropdownOpen) {
        dropdown.classList.add('active');
        leaderboardDropdownOpen = true;
        await loadLeaderboardData();
    } else {
        dropdown.classList.remove('active');
        leaderboardDropdownOpen = false;
    }
}

// Close dropdown if clicking outside
document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('leaderboard-dropdown');
    const btn = document.getElementById('leaderboard-btn');
    
    if (leaderboardDropdownOpen && !dropdown.contains(e.target) && !btn.contains(e.target)) {
        dropdown.classList.remove('active');
        leaderboardDropdownOpen = false;
    }
});

async function loadLeaderboardData() {
    const leaderboardContent = document.getElementById('leaderboard-dropdown-content');
    leaderboardContent.innerHTML = '<div class="loading">Loading...</div>';
    
    try {
        const leaderboard = await callAppsScript('getLeaderboard', { limit: 5 });
        
        const tierImages = {
            'Bronze': 'public/rank1.png',
            'Silver': 'public/rank2.png',
            'Gold': 'public/rank3.png',
            'Platinum': 'public/rank4.png'
        };
        
        // Top 3 for podium
        const top3 = leaderboard.slice(0, 3);
        const rest = leaderboard.slice(3, 5);
        
        leaderboardContent.innerHTML = `
            <div class="podium">
                ${top3[1] ? `
                <div class="podium-place second">
                    <div class="podium-user">
                        <img src="${tierImages[top3[1].tier]}" class="tier-icon-small" />
                        <div class="podium-username">${top3[1].username}</div>
                    </div>
                    <div class="podium-rank"><img src="public/2.png" class="medal-icon" alt="2nd Place" /></div>
                    <div class="podium-bar second-bar"></div>
                    <div class="podium-stats">
                        <img src="public/coin.png" class="coin-inline"/> ${top3[1].totalSpent.toFixed(0)}
                    </div>
                </div>
                ` : ''}
                ${top3[0] ? `
                <div class="podium-place first">
                    <div class="podium-user">
                        <img src="${tierImages[top3[0].tier]}" class="tier-icon-small" />
                        <div class="podium-username">${top3[0].username}</div>
                    </div>
                    <div class="podium-rank"><img src="public/1.png" class="medal-icon" alt="1st Place" /></div>
                    <div class="podium-bar first-bar"></div>
                    <div class="podium-stats">
                        <img src="public/coin.png" class="coin-inline"/> ${top3[0].totalSpent.toFixed(0)}
                    </div>
                </div>
                ` : ''}
                ${top3[2] ? `
                <div class="podium-place third">
                    <div class="podium-user">
                        <img src="${tierImages[top3[2].tier]}" class="tier-icon-small" />
                        <div class="podium-username">${top3[2].username}</div>
                    </div>
                    <div class="podium-rank"><img src="public/3.png" class="medal-icon" alt="3rd Place" /></div>
                    <div class="podium-bar third-bar"></div>
                    <div class="podium-stats">
                        <img src="public/coin.png" class="coin-inline"/> ${top3[2].totalSpent.toFixed(0)}
                    </div>
                </div>
                ` : ''}
            </div>
            ${rest.length > 0 ? `
                <div class="leaderboard-rest">
                    ${rest.map((entry, index) => {
                        const actualRank = index + 4;
                        return `
                            <div class="leaderboard-mini-entry">
                                <span class="mini-rank">#${actualRank}</span>
                                <img src="${tierImages[entry.tier]}" class="tier-icon-mini" />
                                <span class="mini-username">${entry.username}</span>
                                <span class="mini-spent"><img src="public/coin.png" class="coin-inline"/> ${entry.totalSpent.toFixed(0)}</span>
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : ''}
        `;
    } catch (error) {
        leaderboardContent.innerHTML = '<div class="error">Failed to load.</div>';
    }
}

function closeProfileDashboard() {
    const modal = document.getElementById('profile-modal');
    if (modal) modal.classList.remove('active');
}

function renderAchievements() {
    const achievements = [
        { id: 'welcome', name: 'Welcome', icon: '👋', desc: 'Created account' },
        { id: 'first_order', name: 'First Steps', icon: '🎯', desc: 'First order' },
        { id: 'regular', name: 'Regular', icon: '⭐', desc: '5 orders' },
        { id: 'enthusiast', name: 'Enthusiast', icon: '🔥', desc: '10 orders' },
        { id: 'vip', name: 'VIP', icon: '👑', desc: '25 orders' },
        { id: 'legend', name: 'Legend', icon: '💎', desc: '50 orders' },
        { id: 'big_spender', name: 'Big Spender', icon: '💰', desc: 'Spent $100+' },
        { id: 'week_warrior', name: 'Week Warrior', icon: '⚡', desc: '2 week streak' },
        { id: 'streak_master', name: 'Streak Master', icon: '🏆', desc: '4 week streak' },
        { id: 'gift_giver', name: 'Gift Giver', icon: '🎁', desc: 'Sent a gift' },
        { id: 'party_starter', name: 'Party Starter', icon: '🎉', desc: 'Order over $50' }
    ];
    
    const userAchievements = currentUser.achievements || [];
    const unlockedIds = userAchievements.map(a => a.id);
    
    const grid = document.getElementById('achievements-grid');
    if (!grid) return;
    
    grid.innerHTML = achievements.map(ach => {
        const unlocked = unlockedIds.includes(ach.id);
        return `
            <div class="achievement-badge ${unlocked ? 'unlocked' : 'locked'}">
                <div class="achievement-badge-icon">${unlocked ? ach.icon : '🔒'}</div>
                <div class="achievement-badge-name">${ach.name}</div>
                <div class="achievement-badge-desc">${ach.desc}</div>
            </div>
        `;
    }).join('');
}

function openAdmin() { document.getElementById('passcode-modal').classList.add('active'); document.getElementById('passcode-input').focus(); }
function closeAdmin() { document.getElementById('admin-modal').classList.remove('active'); }
function closePasscodeModal() { document.getElementById('passcode-modal').classList.remove('active'); }

function showAdminTab(tab, event) { 
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active')); 
    event.target.classList.add('active'); 
    document.querySelectorAll('.admin-content').forEach(c => c.style.display = 'none'); 
    document.getElementById(`admin-${tab}`).style.display = 'block'; 
}

function loadAdminOrders() { 
    const container = document.getElementById('admin-orders-list'); 
    container.innerHTML = allOrders.length === 0 ? `<div class="empty-cart">No orders yet.</div>` : allOrders.map(order => { 
        const items = JSON.parse(order.items || '[]'); 
        const itemsHtml = items.map(item => `<li>${item.quantity}x ${item.name}</li>`).join(''); 
        let deliveryDetailsHtml = ''; 
        const deliveryInfo = JSON.parse(order.deliveryInfo || '{}'); 
        const tip = parseFloat(order.tip || 0); 
        if (order.deliveryMethod === 'delivery') { 
            deliveryDetailsHtml += `<div class="order-meta-item">🚚 <strong>Method:</strong> Delivery</div>`; 
            deliveryDetailsHtml += `<div class="order-meta-item">📍 <strong>Location:</strong> ${deliveryInfo.location || 'N/A'}</div>`; 
            if (tip > 0) { 
                deliveryDetailsHtml += `<div class="order-meta-item">💰 <strong>Tip:</strong> $${tip.toFixed(2)}</div>`; 
            } 
        } else { 
            deliveryDetailsHtml += `<div class="order-meta-item">🏪 <strong>Method:</strong> Pickup</div>`; 
        } 
        return `<div class="order-card"> <div class="order-header"><span class="order-id">#${order.orderId}</span><span class="order-status ${order.status}">${order.status}</span></div> <div class="order-details"> <div>👤 <strong>${order.customerName}</strong> | 💰 $${parseFloat(order.grandTotal).toFixed(2)}</div> <div>📅 ${new Date(order.timestamp).toLocaleString()}</div> <div style="margin-top: 10px;"> <strong>Items:</strong> <ul>${itemsHtml}</ul> </div> <div class="order-meta-grid">${deliveryDetailsHtml}</div> <div class="admin-order-actions"> ${order.status === 'pending' ? `<button class="btn-primary" style="flex:1;" onclick="updateOrderStatus('${order.orderId}', 'fulfilled', event)">Fulfill</button><button class="btn-danger" style="flex:1;" onclick="updateOrderStatus('${order.orderId}', 'cancelled', event)">Cancel</button>` : ''} </div> </div> </div>` 
    }).join(''); 
}

function loadInventory() { 
    const container = document.getElementById('inventory-list'); 
    container.innerHTML = products.sort((a,b) => a.id - b.id).map(p => `
    <div class="inventory-item"> 
        <div style="display: flex; align-items: center; gap: 10px; flex: 1;"> 
            <img src="${p.imageUrl}" style="width: 40px; height: 40px; border-radius: 5px; object-fit: cover;" onerror="this.src='https://placehold.co/40x40/1a1a1a/ffffff?text=?'"> 
            <div style="flex: 1;">
                <div style="font-weight: 600;">${p.name}</div>
                <div style="font-size: 0.85em; color: var(--text-secondary); margin-top: 2px;" id="desc-${p.id}">
                    ${p.desc || 'No description yet'}
                </div>
            </div>
        </div> 
        <div class="inventory-controls"> 
            <label><input type="checkbox" ${p.isNew ? 'checked' : ''} onchange="toggleNewStatus(${p.id})"> New</label> 
            <span>Stock:</span> <input type="number" class="stock-input" value="${p.stock}" onchange="updateLocalStock(${p.id}, this.value)"> 
        </div> 
    </div>`).join(''); 
}

function loadAdminPromos() {
    const container = document.getElementById('promo-list');
    container.innerHTML = Object.entries(promoCodesData).map(([code, data]) => {
        if (code === 'LUNCH10') return '';
        const valueText = data.type === 'percentage' ? `${data.discount * 100}% off` : `$${data.discount} off`;
        return `
        <div class="promo-card">
            <div class="promo-info">
                <span class="promo-code-badge">${code}</span>
                <span class="promo-value">${valueText}</span>
            </div>
            <button class="btn-danger" onclick="handleDeletePromo('${code}')">Delete</button>
        </div>`;
    }).join('');
}

function loadDashboard() { 
    if (!allOrders || allOrders.length === 0) { 
        document.getElementById('popular-items-list').innerHTML = `<div class="empty-cart" style="padding:10px 0;">No sales data.</div>`; 
        return; 
    } 
    const totalRevenue = allOrders.reduce((sum, order) => sum + parseFloat(order.grandTotal || 0), 0); 
    const totalOrders = allOrders.length; 
    const itemCounts = {}; 
    allOrders.forEach(order => { 
        const items = JSON.parse(order.items || '[]'); 
        items.forEach(item => { 
            itemCounts[item.name] = (itemCounts[item.name] || 0) + item.quantity; 
        }); 
    }); 
    const sortedItems = Object.entries(itemCounts).sort(([,a],[,b]) => b-a).slice(0, 5); 
    document.getElementById('total-revenue').textContent = `$${totalRevenue.toFixed(2)}`; 
    document.getElementById('total-orders').textContent = totalOrders; 
    const popularList = document.getElementById('popular-items-list'); 
    popularList.innerHTML = sortedItems.map(([name, count]) => { 
        const product = products.find(p => p.name === name); 
        const imageUrl = product ? product.imageUrl : `https://placehold.co/40x40/1a1a1a/ffffff?text=?`; 
        return `<div class="popular-item"> <div class="popular-item-name"> <img src="${imageUrl}" style="width: 30px; height: 30px; border-radius: 5px; object-fit: cover;" onerror="this.src='https://placehold.co/30x30/1a1a1a/ffffff?text=?'"> <span>${name}</span> </div> <span class="popular-item-count">${count} sold</span> </div>` 
    }).join(''); 
}

function showUpsellModal(category) { 
    const upsellTitle = document.getElementById('upsell-title'); 
    const upsellText = document.getElementById('upsell-text'); 
    const upsellGrid = document.getElementById('upsell-grid'); 
    const suggestions = products.filter(p => {
        const productCategory = (p.category || '').toLowerCase();
        const matchesCategory = category === 'drinks' ? (productCategory === 'drink' || productCategory === 'drinks') : (productCategory === 'snack' || productCategory === 'snacks');
        return matchesCategory && p.stock > 0 && !cart.some(item => item.id === p.id);
    }).slice(0, 3);
    if (suggestions.length === 0) { showCheckoutFlow(); return; } 
    upsellTitle.textContent = category === 'drinks' ? 'Feeling Thirsty?' : 'Need a Snack?'; 
    upsellText.textContent = `Here are some popular ${category} to go with your order!`; 
    upsellGrid.innerHTML = suggestions.map(product => `<div class="upsell-card"> <div class="product-image" style="width: 50px; height: 50px; margin: 0;"> <img src="${product.imageUrl}" alt="${product.name}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 5px;" onerror="this.src='https://placehold.co/50x50/1a1a1a/ffffff?text=Snack'"> </div> <div class="product-info" style="gap: 2px; text-align: left;"> <div class="product-name" style="font-size: 1em;">${product.name}</div> <div class="product-price" style="font-size: 1em; margin: 0;">${parseFloat(product.price).toFixed(2)}</div> </div> <button class="upsell-add-btn" onclick="addItemFromUpsell(${product.id}, this)">+</button> </div>`).join(''); 
    document.getElementById('upsell-modal').classList.add('active'); 
}

function closeUpsellModal(force) { 
    document.getElementById('upsell-modal').classList.remove('active'); 
    if(force) showCheckoutFlow(); 
}

function resetSwipeButton() {
    const thumb = document.getElementById('swipe-thumb');
    const text = document.querySelector('.swipe-right-text');
    const progress = document.getElementById('swipe-progress');
    if (!thumb) return;
    isProcessingOrder = false;
    thumb.style.transition = 'transform 0.4s cubic-bezier(0.22, 1.5, 0.36, 1)';
    thumb.style.transform = 'translateX(0px)';
    thumb.classList.remove('success', 'processing');
    thumb.innerHTML = '<div class="spinner"></div>';

    if (progress) {
        progress.style.transition = 'width 0.2s var(--ease-out-quint)';
        if (thumb.offsetWidth > 0) {
            progress.style.width = `${thumb.offsetWidth}px`;
        } else {
            progress.style.width = '70px';
        }
    }
    if (text) text.style.opacity = '1';
    setTimeout(() => { initSwipeToOrder(); }, 400);
}

function initSwipeToOrder() {
    const container = document.getElementById('swipe-container');
    if (!container) return;
    const newContainer = container.cloneNode(true);
    container.parentNode.replaceChild(newContainer, container);
    
    const thumb = newContainer.querySelector('#swipe-thumb');
    const progress = newContainer.querySelector('#swipe-progress');
    const text = newContainer.querySelector('.swipe-right-text');
    let isDragging = false, startX = 0, offsetX = 0;

    const onDragStart = (e) => {
        if (isProcessingOrder) return;
        isDragging = true;
        startX = e.type === 'touchstart' ? e.touches[0].clientX : e.clientX;
        thumb.style.transition = 'none';
        if (progress) progress.style.transition = 'none';
        thumb.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
    };

    const onDragMove = (e) => {
        if (!isDragging || isProcessingOrder) return;
        e.preventDefault();
        const currentX = e.type === 'touchmove' ? e.touches[0].clientX : e.clientX;
        offsetX = currentX - startX;
        const maxOffset = newContainer.offsetWidth - thumb.offsetWidth;

        if (offsetX < 0) offsetX = 0;
        if (offsetX > maxOffset) offsetX = maxOffset + (offsetX - maxOffset) * 0.5;

        const currentOffset = Math.min(offsetX, maxOffset);
        thumb.style.transform = `translateX(${currentOffset}px)`;
        if (progress) progress.style.width = `${thumb.offsetWidth + currentOffset}px`;

        const swipePercentage = Math.min(offsetX / maxOffset, 1);
        if (text) text.style.opacity = 1 - swipePercentage * 2;

        thumb.style.boxShadow = `0 0 ${swipePercentage * 40}px var(--primary-glow)`;
    };

    const onDragEnd = () => {
        if (!isDragging || isProcessingOrder) return;
        isDragging = false;
        thumb.style.transition = 'transform 0.4s cubic-bezier(0.22, 1.5, 0.36, 1)';
        thumb.style.cursor = 'grab';
        document.body.style.userSelect = '';
        thumb.style.boxShadow = 'none';

        const maxOffset = newContainer.offsetWidth - thumb.offsetWidth;

        if (offsetX >= maxOffset - 5) {
            if (isProcessingOrder) return;
            isProcessingOrder = true;
            thumb.style.transform = `translateX(${maxOffset}px)`;
            thumb.classList.add('processing');
            if (progress) {
                progress.style.transition = 'width 0.2s var(--ease-out-quint)';
                progress.style.width = '100%';
            }
            placeOrder();
        } else {
            thumb.style.transform = 'translateX(0px)';
            if (text) text.style.opacity = '1';
            if (progress) {
                progress.style.transition = 'width 0.2s var(--ease-out-quint)';
                progress.style.width = `${thumb.offsetWidth}px`;
            }
        }
    };
    newContainer.addEventListener('mousedown', onDragStart);
    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('mouseup', onDragEnd);
    newContainer.addEventListener('touchstart', onDragStart, { passive: false });
    document.addEventListener('touchmove', onDragMove, { passive: false });
    document.addEventListener('touchend', onDragEnd);
}