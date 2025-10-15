/**
 * Local Storage and Utility Functions
 */

function getFavorites() {
    return JSON.parse(localStorage.getItem('luxeSnacksFavorites')) || [];
}

function saveFavorites() {
    localStorage.setItem('luxeSnacksFavorites', JSON.stringify(favorites));
}

function getCurrentUser() {
    const user = localStorage.getItem('luxeSnacksCurrentUser');
    return user ? JSON.parse(user) : null;
}

function saveCurrentUser(user) {
    localStorage.setItem('luxeSnacksCurrentUser', JSON.stringify(user));
}

function clearCurrentUser() {
    localStorage.removeItem('luxeSnacksCurrentUser');
}

function getCart() {
    return JSON.parse(localStorage.getItem('luxeSnacksCart')) || [];
}

function saveCart() {
    localStorage.setItem('luxeSnacksCart', JSON.stringify(cart));
}

function getTheme() {
    return localStorage.getItem('luxeSnacksTheme') || 'dark';
}

function saveTheme(theme) {
    localStorage.setItem('luxeSnacksTheme', theme);
}

function rippleEffect(event) {
    const btn = event.currentTarget;
    const circle = document.createElement("span");
    const diameter = Math.max(btn.clientWidth, btn.clientHeight);
    const radius = diameter / 2;

    const rect = btn.getBoundingClientRect();
    circle.style.width = circle.style.height = `${diameter}px`;
    circle.style.left = `${event.clientX - rect.left - radius}px`;
    circle.style.top = `${event.clientY - rect.top - radius}px`;
    circle.classList.add("ripple");

    const existingRipple = btn.querySelector(".ripple");
    if (existingRipple) existingRipple.remove();
    
    btn.appendChild(circle);
}