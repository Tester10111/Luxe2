// --- START: CONFIGURATION ---
const DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/1422052648802189416/4Cu52rc0EYxPyZf9Gq5Y2duF0bidIrTilkcmJNZYEeLUkT8hjrM4gkcs5lw9lYB2qizk";
const DISCORD_USER_ID_TO_PING = "1407832374162620508";
const POINTS_PER_DOLLAR = 10;
const POINTS_EXPIRY_DAYS = 90;
const REDEMPTION_RATIO = 100; // 100 points = $1 off (10% cashback)
// --- END: CONFIGURATION ---

/**
 * Main function to handle all incoming web requests.
 * This acts as a router for different actions.
 * @param {Object} e The event parameter from the web request.
 * @returns {ContentService.TextOutput} JSON response.
 */
function doPost(e) {
  try {
    const requestData = JSON.parse(e.postData.contents);
    const action = requestData.action;
    let response;

    switch (action) {
      case 'signup':
        response = signupUser(requestData.payload);
        break;
      case 'login':
        response = loginUser(requestData.payload);
        break;
      case 'getUserData':
        response = getUserData(requestData.payload);
        break;
      case 'getProducts':
        response = getProducts();
        break;
      case 'placeOrder':
        response = placeOrder(requestData.payload);
        break;
      case 'getOrders':
        response = getOrders(requestData.payload.customerName);
        break;
      case 'getAdminData':
        response = getAdminData();
        break;
      case 'updateInventory':
        response = updateInventory(requestData.payload);
        break;
      case 'updateOrderStatus':
        response = updateOrderStatus(requestData.payload.orderId, requestData.payload.newStatus);
        break;
      case 'redeemPoints':
        response = redeemPoints(requestData.payload);
        break;
      case 'updateBirthday':
        response = updateBirthday(requestData.payload);
        break;
      case 'getLeaderboard':
        response = getLeaderboard(requestData.payload);
        break;
      case 'sendDiscordNotification':
        // This is now called internally from placeOrder
        response = { message: "Notification handled internally." };
        break;
      default:
        throw new Error('Invalid action specified.');
    }

    return ContentService
      .createTextOutput(JSON.stringify({ success: true, data: response }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    Logger.log('Error in doPost: ' + error.toString() + ' Stack: ' + error.stack);
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: error.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}


// --- AUTH FUNCTIONS ---

/**
 * Simple SHA-256 hashing for the PIN with a static salt.
 * @param {string} pin The 4-digit PIN.
 * @returns {string} The hashed PIN as a hex string.
 */
function hashPin(pin) {
  const salt = "LUXE_SNACKS_SALT";
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pin + salt);
  return digest.map(byte => ('0' + (byte & 0xFF).toString(16)).slice(-2)).join('');
}

/**
 * Signs up a new user and adds them to the 'Customers' sheet.
 * @param {Object} payload Contains username and pin.
 * @returns {Object} Success message and user data.
 */
function signupUser(payload) {
  const { username, pin } = payload;
  if (!username || !pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
    throw new Error("Username and a 4-digit PIN are required.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Customers');
    const data = sheet.getDataRange().getValues();
    const headers = data[0] || [];
    const usernameIndex = headers.indexOf('CustomerID');

    if(usernameIndex === -1) throw new Error("CustomerID column not found in Customers sheet.");

    const userExists = data.slice(1).some(row => row[usernameIndex] && row[usernameIndex].toLowerCase() === username.toLowerCase());
    if (userExists) {
      throw new Error("Username already exists. Please choose another.");
    }

    const pinHash = hashPin(pin);
    const now = new Date();
    
    // Build row based on headers
    const newRow = headers.map(header => {
      switch(header) {
        case 'CustomerID': return username;
        case 'PIN_Hash': return pinHash;
        case 'DateCreated': return now;
        case 'LoyaltyPoints': return 100; // Welcome bonus!
        case 'Tier': return 'Bronze';
        case 'TotalSpent': return 0;
        case 'OrderCount': return 0;
        case 'CurrentStreak': return 0;
        case 'LongestStreak': return 0;
        case 'LastOrderDate': return '';
        case 'LastStreakDate': return '';
        case 'Birthday': return '';
        case 'PointsExpiry': return new Date(now.getTime() + (POINTS_EXPIRY_DAYS * 24 * 60 * 60 * 1000));
        default: return '';
      }
    });
    
    sheet.appendRow(newRow);
    
    // Grant "First Steps" achievement
    grantAchievement(username, 'welcome');
    
    return { 
      success: true, 
      message: 'Welcome! You got 100 bonus points!', 
      username: username, 
      loyaltyPoints: 100,
      tier: 'Bronze',
      newAchievements: ['welcome']
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Logs in an existing user by verifying their username and PIN.
 * @param {Object} payload Contains username and pin.
 * @returns {Object} Success message, username, and loyalty points.
 */
function loginUser(payload) {
  const { username, pin } = payload;
  if (!username || !pin) {
    throw new Error("Username and PIN are required.");
  }
  
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Customers');
  const data = sheet.getDataRange().getValues();
  const headers = data.shift() || [];
  const usernameIndex = headers.indexOf('CustomerID');
  const pinHashIndex = headers.indexOf('PIN_Hash');
  const loyaltyPointsIndex = headers.indexOf('LoyaltyPoints');
  const tierIndex = headers.indexOf('Tier');
  const totalSpentIndex = headers.indexOf('TotalSpent');
  const orderCountIndex = headers.indexOf('OrderCount');
  const currentStreakIndex = headers.indexOf('CurrentStreak');
  const longestStreakIndex = headers.indexOf('LongestStreak');
  const birthdayIndex = headers.indexOf('Birthday');

  if(usernameIndex === -1 || pinHashIndex === -1) {
      throw new Error("Required columns not found in Customers sheet.");
  }

  const userRow = data.find(row => row[usernameIndex] && row[usernameIndex].toLowerCase() === username.toLowerCase());

  if (!userRow) {
    throw new Error("Invalid username or PIN.");
  }

  const storedHash = userRow[pinHashIndex];
  const inputHash = hashPin(pin);

  if (storedHash !== inputHash) {
    throw new Error("Invalid username or PIN.");
  }
  
  const loyaltyPoints = loyaltyPointsIndex !== -1 ? parseInt(userRow[loyaltyPointsIndex]) || 0 : 0;
  const tier = tierIndex !== -1 ? (userRow[tierIndex] || 'Bronze') : 'Bronze';
  const totalSpent = totalSpentIndex !== -1 ? parseFloat(userRow[totalSpentIndex]) || 0 : 0;
  const orderCount = orderCountIndex !== -1 ? parseInt(userRow[orderCountIndex]) || 0 : 0;
  const currentStreak = currentStreakIndex !== -1 ? parseInt(userRow[currentStreakIndex]) || 0 : 0;
  const longestStreak = longestStreakIndex !== -1 ? parseInt(userRow[longestStreakIndex]) || 0 : 0;
  const birthday = birthdayIndex !== -1 ? userRow[birthdayIndex] : '';
  
  // Check for birthday bonus
  const isBirthday = checkIfBirthday(birthday);
  
  return { 
    success: true, 
    message: isBirthday ? '🎂 Happy Birthday! Enjoy 3x points today!' : 'Login successful!', 
    username: userRow[usernameIndex],
    loyaltyPoints: loyaltyPoints,
    tier: tier,
    totalSpent: totalSpent,
    orderCount: orderCount,
    currentStreak: currentStreak,
    longestStreak: longestStreak,
    birthday: birthday,
    isBirthday: isBirthday
  };
}

/**
 * Gets user data including loyalty points, achievements, and purchase history.
 * @param {Object} payload Contains username.
 * @returns {Object} User data with complete profile.
 */
function getUserData(payload) {
  const { username } = payload;
  if (!username) {
    throw new Error("Username is required.");
  }
  
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // Get customer data
  const customersSheet = ss.getSheetByName('Customers');
  const customersData = customersSheet.getDataRange().getValues();
  const customersHeaders = customersData.shift() || [];
  const custUsernameIndex = customersHeaders.indexOf('CustomerID');
  const loyaltyPointsIndex = customersHeaders.indexOf('LoyaltyPoints');
  const tierIndex = customersHeaders.indexOf('Tier');
  const totalSpentIndex = customersHeaders.indexOf('TotalSpent');
  const orderCountIndex = customersHeaders.indexOf('OrderCount');
  const currentStreakIndex = customersHeaders.indexOf('CurrentStreak');
  const longestStreakIndex = customersHeaders.indexOf('LongestStreak');
  const birthdayIndex = customersHeaders.indexOf('Birthday');
  
  const userRow = customersData.find(row => row[custUsernameIndex] && row[custUsernameIndex].toLowerCase() === username.toLowerCase());
  
  if (!userRow) {
    throw new Error("User not found.");
  }
  
  const loyaltyPoints = loyaltyPointsIndex !== -1 ? parseInt(userRow[loyaltyPointsIndex]) || 0 : 0;
  const tier = tierIndex !== -1 ? (userRow[tierIndex] || 'Bronze') : 'Bronze';
  const totalSpent = totalSpentIndex !== -1 ? parseFloat(userRow[totalSpentIndex]) || 0 : 0;
  const orderCount = orderCountIndex !== -1 ? parseInt(userRow[orderCountIndex]) || 0 : 0;
  const currentStreak = currentStreakIndex !== -1 ? parseInt(userRow[currentStreakIndex]) || 0 : 0;
  const longestStreak = longestStreakIndex !== -1 ? parseInt(userRow[longestStreakIndex]) || 0 : 0;
  const birthday = birthdayIndex !== -1 ? userRow[birthdayIndex] : '';
  
  // Get achievements
  const achievements = getUserAchievements(username);
  
  // Get purchase history
  const ordersSheet = ss.getSheetByName('Orders');
  const ordersData = ordersSheet.getDataRange().getValues();
  const ordersHeaders = ordersData.shift() || [];
  const orderUsernameIndex = ordersHeaders.indexOf('username');
  const customerNameIndex = ordersHeaders.indexOf('customerName');
  const itemsIndex = ordersHeaders.indexOf('items');
  
  const purchaseHistory = [];
  const frequentItems = {};
  
  if (itemsIndex !== -1) {
    ordersData.forEach(row => {
      const orderUsername = orderUsernameIndex !== -1 ? row[orderUsernameIndex] : '';
      const orderCustomerName = customerNameIndex !== -1 ? row[customerNameIndex] : '';
      
      if ((orderUsername && orderUsername.toLowerCase() === username.toLowerCase()) ||
          (orderCustomerName && orderCustomerName.toLowerCase() === username.toLowerCase())) {
        try {
          const items = JSON.parse(row[itemsIndex]);
          items.forEach(item => {
            // Track frequency
            if (!frequentItems[item.id]) {
              frequentItems[item.id] = {
                id: item.id,
                name: item.name,
                count: 0
              };
            }
            frequentItems[item.id].count += item.quantity;
            
            // Add to history
            const existingItem = purchaseHistory.find(p => p.id === item.id);
            if (existingItem) {
              existingItem.timesPurchased = (existingItem.timesPurchased || 1) + 1;
            } else {
              purchaseHistory.push({
                id: item.id,
                name: item.name,
                timesPurchased: 1
              });
            }
          });
        } catch (e) {
          Logger.log(`Error parsing items: ${e.toString()}`);
        }
      }
    });
  }
  
  // Get top 5 most frequent items
  const topItems = Object.values(frequentItems)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  
  // Check if birthday
  const isBirthday = checkIfBirthday(birthday);
  
  return {
    username: username,
    loyaltyPoints: loyaltyPoints,
    tier: tier,
    totalSpent: totalSpent,
    orderCount: orderCount,
    currentStreak: currentStreak,
    longestStreak: longestStreak,
    birthday: birthday,
    isBirthday: isBirthday,
    achievements: achievements,
    purchaseHistory: purchaseHistory,
    favoriteItems: topItems,
    pointsMultiplier: getPointsMultiplier(tier, isBirthday, currentStreak)
  };
}

/**
 * Updates user's birthday.
 */
function updateBirthday(payload) {
  const { username, birthday } = payload;
  if (!username || !birthday) {
    throw new Error("Username and birthday are required.");
  }
  
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Customers');
  const data = sheet.getDataRange().getValues();
  const headers = data.shift();
  const usernameIndex = headers.indexOf('CustomerID');
  const birthdayIndex = headers.indexOf('Birthday');
  
  if (usernameIndex === -1 || birthdayIndex === -1) {
    throw new Error("Required columns not found.");
  }
  
  const rowIndex = data.findIndex(row => 
    row[usernameIndex] && row[usernameIndex].toLowerCase() === username.toLowerCase()
  );
  
  if (rowIndex !== -1) {
    sheet.getRange(rowIndex + 2, birthdayIndex + 1).setValue(birthday);
    return { message: 'Birthday updated successfully!' };
  } else {
    throw new Error("User not found.");
  }
}

/**
 * Checks if today is the user's birthday.
 */
function checkIfBirthday(birthday) {
  if (!birthday) return false;
  
  try {
    const bday = new Date(birthday);
    const today = new Date();
    return bday.getMonth() === today.getMonth() && bday.getDate() === today.getDate();
  } catch (e) {
    return false;
  }
}

/**
 * Calculates points multiplier based on tier, birthday, and streak.
 */
function getPointsMultiplier(tier, isBirthday, streak) {
  let multiplier = 1;
  
  // Tier multiplier
  switch(tier) {
    case 'Silver': multiplier = 1.5; break;
    case 'Gold': multiplier = 2; break;
    case 'Platinum': multiplier = 3; break;
    default: multiplier = 1;
  }
  
  // Birthday bonus
  if (isBirthday) {
    multiplier *= 3;
  }
  
  // Streak bonus (small bonus for keeping streak)
  if (streak >= 4) {
    multiplier *= 1.1; // 10% bonus for 4+ week streak
  }
  
  return multiplier;
}


/**
 * Sends a formatted order notification to a Discord webhook.
 * @param {Object} order The order object from the client.
 */
function sendDiscordNotification(order) {
  if (!DISCORD_WEBHOOK_URL) {
    Logger.log("Discord Webhook URL not set. Skipping notification.");
    return;
  }

  const itemsDescription = order.items.map(item => `• ${item.quantity}x ${item.name} ($${(item.price * item.quantity).toFixed(2)})`).join('\n');
  
  const guestBadge = order.isGuest ? " (Guest)" : "";
  const pointsEarned = order.pointsEarned || 0;
  const tier = order.tier || 'Bronze';

  const embed = {
    title: `🎉 New Order Received! (#${order.orderId})`,
    color: 16766720, // Gold
    fields: [
      { name: "Customer", value: `${order.customerName}${guestBadge} [${tier}]`, inline: true },
      { name: "Grand Total", value: `**$${order.grandTotal.toFixed(2)}**`, inline: true },
      { name: "Items", value: "```" + itemsDescription + "```" },
      { name: "Delivery Method", value: `🚚 ${order.deliveryMethod}`, inline: true },
      { name: "Payment Method", value: `💳 ${order.paymentMethod}`, inline: true },
    ],
    footer: {
      text: `Luxe Snacks | ${new Date(order.timestamp).toLocaleString()}`
    },
    timestamp: new Date(order.timestamp).toISOString()
  };
  
  if (!order.isGuest && pointsEarned > 0) {
    embed.fields.push({ name: "⭐ Points Earned", value: `${pointsEarned} points`, inline: true });
  }
  
  if (order.newAchievements && order.newAchievements.length > 0) {
    embed.fields.push({ name: "🏆 New Achievements", value: order.newAchievements.join(', '), inline: true });
  }
  
  if (order.tip > 0) {
      embed.fields.push({ name: "💰 Tip", value: `$${order.tip.toFixed(2)}`, inline: true });
  }
  if (order.giftInfo && order.giftInfo.recipientName) {
    embed.fields.push({ name: "🎁 Gift For", value: `${order.giftInfo.recipientName}`, inline: false });
    if(order.giftInfo.message) {
        embed.fields.push({ name: "Gift Message", value: `> ${order.giftInfo.message}` });
    }
  }
  if (order.deliveryMethod === 'delivery' && order.deliveryInfo) {
      embed.fields.push({ name: "📍 Delivery Location", value: `${order.deliveryInfo.location} at ${order.deliveryInfo.time} on ${order.deliveryInfo.date}` });
  }

  const payload = {
    username: "Luxe Snacks Notifier",
    avatar_url: "https://i.imgur.com/vCN5YyH.png",
    content: `Hey <@${DISCORD_USER_ID_TO_PING}>, you've got a new order!`,
    embeds: [embed]
  };

  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  try {
    const response = UrlFetchApp.fetch(DISCORD_WEBHOOK_URL, options);
    Logger.log(`Discord response: ${response.getResponseCode()} - ${response.getContentText()}`);
  } catch (error) {
    Logger.log('Error sending to Discord: ' + error.toString());
  }
}


// --- PRODUCT & ORDER FUNCTIONS ---

/**
 * Gets all product data from the 'Inventory' sheet with correct data types.
 */
function getProducts() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Inventory');
  if (sheet.getLastRow() < 2) return [];

  const rangeData = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  const idIndex = headers.indexOf('id');
  const priceIndex = headers.indexOf('price');
  const vendingPriceIndex = headers.indexOf('vendingPrice');
  const stockIndex = headers.indexOf('stock');
  const isNewIndex = headers.indexOf('isNew');

  return rangeData.map(row => {
    let product = {};
    headers.forEach((header, index) => {
      product[header] = row[index];
    });

    // Type coercion
    product.id = idIndex !== -1 ? parseInt(row[idIndex], 10) || 0 : 0;
    product.price = priceIndex !== -1 ? parseFloat(row[priceIndex]) || 0 : 0;
    product.vendingPrice = vendingPriceIndex !== -1 ? parseFloat(row[vendingPriceIndex]) || 0 : 0;
    product.stock = stockIndex !== -1 ? parseInt(row[stockIndex], 10) || 0 : 0;
    product.isNew = isNewIndex !== -1 ? (row[isNewIndex] === true || String(row[isNewIndex]).toLowerCase() === 'true') : false;
    
    return product;
  }).filter(p => p.id > 0); // Filter out empty or invalid rows
}

/**
 * Places a new order and updates inventory/customer data.
 * @param {Object} orderData The order object from the client.
 */
function placeOrder(orderData) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const inventorySheet = ss.getSheetByName('Inventory');
    const ordersSheet = ss.getSheetByName('Orders');
    
    // --- 1. Update Inventory ---
    const inventoryData = inventorySheet.getDataRange().getValues();
    const invHeaders = inventoryData.shift();
    const idIndex = invHeaders.indexOf('id');
    const stockIndex = invHeaders.indexOf('stock');

    orderData.items.forEach(item => {
      const rowIndex = inventoryData.findIndex(row => row[idIndex] == item.id);
      if (rowIndex === -1) throw new Error(`Product ID ${item.id} not found.`);
      
      const productRow = inventoryData[rowIndex];
      let currentStock = parseInt(productRow[stockIndex]);
      if (currentStock < item.quantity) {
        throw new Error(`Not enough stock for ${item.name}. Available: ${currentStock}, Requested: ${item.quantity}.`);
      }
      inventoryData[rowIndex][stockIndex] = currentStock - item.quantity;
    });
    
    inventorySheet.getRange(2, 1, inventoryData.length, invHeaders.length).setValues(inventoryData);

    // --- 2. Update Customer Stats & Award Points (if not guest) ---
    let newAchievements = [];
    if (orderData.username) {
      const customersSheet = ss.getSheetByName('Customers');
      const customersData = customersSheet.getDataRange().getValues();
      const customersHeaders = customersData.shift();
      const usernameIndex = customersHeaders.indexOf('CustomerID');
      const loyaltyPointsIndex = customersHeaders.indexOf('LoyaltyPoints');
      const tierIndex = customersHeaders.indexOf('Tier');
      const totalSpentIndex = customersHeaders.indexOf('TotalSpent');
      const orderCountIndex = customersHeaders.indexOf('OrderCount');
      const currentStreakIndex = customersHeaders.indexOf('CurrentStreak');
      const longestStreakIndex = customersHeaders.indexOf('LongestStreak');
      const lastOrderDateIndex = customersHeaders.indexOf('LastOrderDate');
      const lastStreakDateIndex = customersHeaders.indexOf('LastStreakDate');
      
      if (usernameIndex !== -1) {
        const userRowIndex = customersData.findIndex(row => 
          row[usernameIndex] && row[usernameIndex].toLowerCase() === orderData.username.toLowerCase()
        );
        
        if (userRowIndex !== -1) {
          const userRow = customersData[userRowIndex];
          
          // Update basic stats
          const currentPoints = parseInt(userRow[loyaltyPointsIndex]) || 0;
          const currentTotal = parseFloat(userRow[totalSpentIndex]) || 0;
          const currentOrderCount = parseInt(userRow[orderCountIndex]) || 0;
          const currentStreak = parseInt(userRow[currentStreakIndex]) || 0;
          const longestStreak = parseInt(userRow[longestStreakIndex]) || 0;
          const lastOrderDate = userRow[lastOrderDateIndex];
          const lastStreakDate = userRow[lastStreakDateIndex];
          
          const newTotal = currentTotal + orderData.grandTotal;
          const newOrderCount = currentOrderCount + 1;
          const newPoints = currentPoints + (orderData.pointsEarned || 0);
          
          // Calculate tier
          const newTier = calculateTier(newTotal);
          
          // Update streak
          const streakUpdate = updateStreak(orderData.username, lastOrderDate, lastStreakDate, currentStreak, longestStreak);
          
          // Update customer row
          const rowNum = userRowIndex + 2;
          if (loyaltyPointsIndex !== -1) customersSheet.getRange(rowNum, loyaltyPointsIndex + 1).setValue(newPoints);
          if (totalSpentIndex !== -1) customersSheet.getRange(rowNum, totalSpentIndex + 1).setValue(newTotal);
          if (orderCountIndex !== -1) customersSheet.getRange(rowNum, orderCountIndex + 1).setValue(newOrderCount);
          if (tierIndex !== -1) customersSheet.getRange(rowNum, tierIndex + 1).setValue(newTier);
          if (currentStreakIndex !== -1) customersSheet.getRange(rowNum, currentStreakIndex + 1).setValue(streakUpdate.newStreak);
          if (longestStreakIndex !== -1) customersSheet.getRange(rowNum, longestStreakIndex + 1).setValue(streakUpdate.newLongest);
          if (lastOrderDateIndex !== -1) customersSheet.getRange(rowNum, lastOrderDateIndex + 1).setValue(new Date());
          if (lastStreakDateIndex !== -1 && streakUpdate.updateStreakDate) {
            customersSheet.getRange(rowNum, lastStreakDateIndex + 1).setValue(new Date());
          }
          
          // Check and grant achievements
          newAchievements = checkAndGrantAchievements(orderData.username, {
            orderCount: newOrderCount,
            totalSpent: newTotal,
            currentStreak: streakUpdate.newStreak,
            isGift: orderData.giftInfo && orderData.giftInfo.recipientName,
            orderTotal: orderData.grandTotal,
            items: orderData.items,
            deliveryMethod: orderData.deliveryMethod
          });
          
          orderData.newAchievements = newAchievements;
          orderData.tier = newTier;
        }
      }
    }

    // --- 3. Log the Order ---
    const orderHeaders = ordersSheet.getRange(1, 1, 1, ordersSheet.getLastColumn()).getValues()[0];
    const newOrderRow = orderHeaders.map(header => {
      if (header === 'newAchievements' && newAchievements.length > 0) {
        return JSON.stringify(newAchievements);
      }
      if (header in orderData) {
        const value = orderData[header];
        if (typeof value === 'object' && value !== null) {
          return JSON.stringify(value);
        }
        return value;
      }
      return "";
    });
    ordersSheet.appendRow(newOrderRow);
    
    // --- 4. Send Discord Notification ---
    sendDiscordNotification(orderData);
    
    return { 
      message: 'Order placed successfully!',
      newAchievements: newAchievements,
      pointsEarned: orderData.pointsEarned || 0
    };

  } finally {
    lock.releaseLock();
  }
}

/**
 * Calculates user tier based on total spent.
 */
function calculateTier(totalSpent) {
  if (totalSpent >= 300) return 'Platinum';
  if (totalSpent >= 150) return 'Gold';
  if (totalSpent >= 50) return 'Silver';
  return 'Bronze';
}

/**
 * Updates user's purchase streak.
 */
function updateStreak(username, lastOrderDate, lastStreakDate, currentStreak, longestStreak) {
  const now = new Date();
  
  // If no previous orders, start streak at 1
  if (!lastOrderDate) {
    return {
      newStreak: 1,
      newLongest: Math.max(1, longestStreak),
      updateStreakDate: true
    };
  }
  
  const lastOrder = new Date(lastOrderDate);
  const lastStreakCheck = lastStreakDate ? new Date(lastStreakDate) : lastOrder;
  
  // Get week numbers
  const lastWeek = getWeekNumber(lastStreakCheck);
  const currentWeek = getWeekNumber(now);
  
  // If same week as last streak check, no change
  if (lastWeek === currentWeek) {
    return {
      newStreak: currentStreak,
      newLongest: longestStreak,
      updateStreakDate: false
    };
  }
  
  // If consecutive week, increment
  const weeksDiff = currentWeek - lastWeek;
  if (weeksDiff === 1) {
    const newStreak = currentStreak + 1;
    return {
      newStreak: newStreak,
      newLongest: Math.max(newStreak, longestStreak),
      updateStreakDate: true
    };
  }
  
  // Streak broken, reset to 1
  return {
    newStreak: 1,
    newLongest: longestStreak,
    updateStreakDate: true
  };
}

/**
 * Gets ISO week number.
 */
function getWeekNumber(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

/**
 * Checks and grants achievements based on user activity.
 */
function checkAndGrantAchievements(username, stats) {
  const newAchievements = [];
  
  const achievementChecks = [
    { id: 'first_order', condition: stats.orderCount === 1, name: 'First Steps' },
    { id: 'regular', condition: stats.orderCount === 5, name: 'Regular Customer' },
    { id: 'enthusiast', condition: stats.orderCount === 10, name: 'Snack Enthusiast' },
    { id: 'vip', condition: stats.orderCount === 25, name: 'VIP Member' },
    { id: 'legend', condition: stats.orderCount === 50, name: 'Luxe Legend' },
    { id: 'big_spender', condition: stats.totalSpent >= 100, name: 'Big Spender' },
    { id: 'week_warrior', condition: stats.currentStreak >= 2, name: 'Week Warrior' },
    { id: 'streak_master', condition: stats.currentStreak >= 4, name: 'Streak Master' },
    { id: 'gift_giver', condition: stats.isGift === true, name: 'Gift Giver' },
    { id: 'party_starter', condition: stats.orderTotal >= 50, name: 'Party Starter' }
  ];
  
  achievementChecks.forEach(check => {
    if (check.condition) {
      const granted = grantAchievement(username, check.id);
      if (granted) {
        newAchievements.push(check.name);
      }
    }
  });
  
  return newAchievements;
}

/**
 * Grants an achievement to a user if they don't have it already.
 */
function grantAchievement(username, achievementId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let achievementsSheet = ss.getSheetByName('Achievements');
  
  // Create sheet if it doesn't exist
  if (!achievementsSheet) {
    achievementsSheet = ss.insertSheet('Achievements');
    achievementsSheet.appendRow(['Username', 'AchievementID', 'UnlockedDate', 'Notified']);
  }
  
  const data = achievementsSheet.getDataRange().getValues();
  const headers = data.shift();
  
  // Check if user already has this achievement
  const hasAchievement = data.some(row => 
    row[0] && row[0].toLowerCase() === username.toLowerCase() && row[1] === achievementId
  );
  
  if (hasAchievement) {
    return false; // Already have it
  }
  
  // Grant achievement
  achievementsSheet.appendRow([username, achievementId, new Date(), false]);
  return true;
}

/**
 * Gets all achievements for a user.
 */
function getUserAchievements(username) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const achievementsSheet = ss.getSheetByName('Achievements');
  
  if (!achievementsSheet) return [];
  
  const data = achievementsSheet.getDataRange().getValues();
  const headers = data.shift();
  
  return data
    .filter(row => row[0] && row[0].toLowerCase() === username.toLowerCase())
    .map(row => ({
      id: row[1],
      unlockedDate: row[2],
      notified: row[3]
    }));
}

/**
 * Redeems points for discount.
 */
function redeemPoints(payload) {
  const { username, pointsToRedeem } = payload;
  
  if (!username || !pointsToRedeem || pointsToRedeem <= 0) {
    throw new Error("Invalid redemption request.");
  }
  
  if (pointsToRedeem % REDEMPTION_RATIO !== 0) {
    throw new Error(`Points must be redeemed in multiples of ${REDEMPTION_RATIO}.`);
  }
  
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Customers');
  const data = sheet.getDataRange().getValues();
  const headers = data.shift();
  const usernameIndex = headers.indexOf('CustomerID');
  const loyaltyPointsIndex = headers.indexOf('LoyaltyPoints');
  
  if (usernameIndex === -1 || loyaltyPointsIndex === -1) {
    throw new Error("Required columns not found.");
  }
  
  const userRowIndex = data.findIndex(row => 
    row[usernameIndex] && row[usernameIndex].toLowerCase() === username.toLowerCase()
  );
  
  if (userRowIndex === -1) {
    throw new Error("User not found.");
  }
  
  const currentPoints = parseInt(data[userRowIndex][loyaltyPointsIndex]) || 0;
  
  if (currentPoints < pointsToRedeem) {
    throw new Error("Insufficient points.");
  }
  
  const newPoints = currentPoints - pointsToRedeem;
  const discountAmount = pointsToRedeem / REDEMPTION_RATIO; // 100 points = $1
  
  sheet.getRange(userRowIndex + 2, loyaltyPointsIndex + 1).setValue(newPoints);
  
  return {
    message: 'Points redeemed successfully!',
    newBalance: newPoints,
    discountAmount: discountAmount
  };
}


/**
 * Gets all orders for a specific customer.
 * @param {string} customerName The name of the customer to look up.
 */
function getOrders(customerName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Orders');
  const data = sheet.getDataRange().getValues();
  const headers = data.shift();
  const customerNameIndex = headers.indexOf('customerName');
  const usernameIndex = headers.indexOf('username');

  if (customerNameIndex === -1) throw new Error("'customerName' column not found in Orders sheet.");

  const searchName = customerName.toLowerCase();
  
  return data.filter(row => {
    const rowCustomerName = String(row[customerNameIndex] || '').toLowerCase();
    const rowUsername = usernameIndex !== -1 ? String(row[usernameIndex] || '').toLowerCase() : '';
    
    return rowCustomerName === searchName || rowUsername === searchName;
  }).map(row => {
      let order = {};
      headers.forEach((header, index) => {
        order[header] = row[index];
      });
      return order;
  }).reverse(); // Show most recent first
}

/**
 * Gets leaderboard data - top spenders
 */
function getLeaderboard(payload) {
  const limit = payload && payload.limit ? payload.limit : 10;
  
  const customersSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Customers');
  const data = customersSheet.getDataRange().getValues();
  const headers = data.shift();
  
  const usernameIndex = headers.indexOf('CustomerID');
  const totalSpentIndex = headers.indexOf('TotalSpent');
  const tierIndex = headers.indexOf('Tier');
  const orderCountIndex = headers.indexOf('OrderCount');
  
  if (usernameIndex === -1 || totalSpentIndex === -1) {
    throw new Error("Required columns not found in Customers sheet.");
  }
  
  // Create leaderboard array
  const leaderboard = data
    .filter(row => row[usernameIndex] && row[totalSpentIndex] > 0)
    .map(row => ({
      username: row[usernameIndex],
      totalSpent: parseFloat(row[totalSpentIndex]) || 0,
      tier: tierIndex !== -1 ? row[tierIndex] : 'Bronze',
      orderCount: orderCountIndex !== -1 ? parseInt(row[orderCountIndex]) || 0 : 0
    }))
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, limit);
  
  return leaderboard;
}

/**
 * Gets all data needed for the admin panel.
 */
function getAdminData() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ordersSheet = ss.getSheetByName('Orders');
  const ordersData = ordersSheet.getDataRange().getValues();
  const ordersHeaders = ordersData.shift() || [];

  const allOrders = ordersData.map(row => {
      let order = {};
      ordersHeaders.forEach((header, index) => {
        order[header] = row[index];
      });
      return order;
  }).reverse();

  return {
      orders: allOrders,
      inventory: getProducts()
  };
}

/**
 * Updates the inventory from the admin panel.
 * @param {Array<Object>} updatedInventory The full, updated inventory list.
 */
function updateInventory(updatedInventory) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Inventory');
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  
  // Create a 2D array in the same order as the headers
  const data = updatedInventory.map(product => headers.map(header => product[header]));
  
  // Clear existing content and set new values
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).clearContent();
  }
  if (data.length > 0) {
    sheet.getRange(2, 1, data.length, headers.length).setValues(data);
  }
  
  return { message: 'Inventory updated successfully!' };
}

/**
 * Updates an order's status.
 * @param {string} orderId The ID of the order to update.
 * @param {string} newStatus The new status.
 */
function updateOrderStatus(orderId, newStatus) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Orders');
  const dataRange = sheet.getDataRange();
  const values = dataRange.getValues();
  const headers = values.shift();
  const idIndex = headers.indexOf('orderId');
  const statusIndex = headers.indexOf('status');

  if (idIndex === -1 || statusIndex === -1) {
    throw new Error("orderId or status column not found in Orders sheet.");
  }

  const rowIndex = values.findIndex(row => String(row[idIndex]) === String(orderId));

  if (rowIndex !== -1) {
    sheet.getRange(rowIndex + 2, statusIndex + 1).setValue(newStatus);
    
    if (newStatus === 'cancelled') {
      try {
        const items = JSON.parse(values[rowIndex][headers.indexOf('items')]);
        restoreStock(items);
      } catch(e) {
        Logger.log(`Could not parse items to restock for order ${orderId}: ${e.toString()}`)
      }
    }
    
    return { message: `Order ${orderId} status updated to ${newStatus}.` };
  } else {
    throw new Error(`Order ID ${orderId} not found.`);
  }
}

/**
 * Helper function to restore stock for cancelled orders.
 * @param {Array<Object>} items The items from the cancelled order.
 */
function restoreStock(items) {
  if (!items || !Array.isArray(items)) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  
  try {
    const inventorySheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Inventory');
    const dataRange = inventorySheet.getDataRange();
    const inventoryData = dataRange.getValues();
    const invHeaders = inventoryData.shift();
    const idIndex = invHeaders.indexOf('id');
    const stockIndex = invHeaders.indexOf('stock');

    if (idIndex === -1 || stockIndex === -1) return;

    let updated = false;
    items.forEach(item => {
      const rowIndex = inventoryData.findIndex(row => row[idIndex] == item.id);
      if (rowIndex !== -1) {
        inventoryData[rowIndex][stockIndex] = parseInt(inventoryData[rowIndex][stockIndex]) + item.quantity;
        updated = true;
      }
    });

    if (updated) {
       inventorySheet.getRange(2, 1, inventoryData.length, invHeaders.length).setValues(inventoryData);
    }
  } finally {
    lock.releaseLock();
  }
}
