// Keyword hints used to guess a category from free text. Matching is done
// against the category *name* the user has, so custom categories still win
// when their name appears in the message.
export const CATEGORY_HINTS = {
  'Food & Dining': ['food', 'lunch', 'dinner', 'breakfast', 'brunch', 'restaurant', 'cafe', 'coffee', 'starbucks', 'pizza', 'burger', 'biryani', 'swiggy', 'zomato', 'dominos', 'kfc', 'mcdonald', 'snack', 'tea', 'chai', 'dessert', 'ice cream', 'bar', 'beer', 'drinks', 'meal', 'takeout', 'dine', 'momos', 'sushi'],
  Groceries: ['grocery', 'groceries', 'vegetables', 'veggies', 'fruits', 'milk', 'bread', 'eggs', 'blinkit', 'zepto', 'bigbasket', 'instamart', 'supermarket', 'dmart', 'kirana', 'rice', 'atta'],
  Transport: ['uber', 'ola', 'rapido', 'cab', 'taxi', 'auto', 'metro', 'bus', 'train ticket', 'fuel', 'petrol', 'diesel', 'parking', 'toll', 'fastag', 'commute', 'ride', 'bike service', 'car service'],
  Shopping: ['amazon', 'flipkart', 'myntra', 'ajio', 'clothes', 'shirt', 'jeans', 'shoes', 'sneakers', 'dress', 'jacket', 'watch', 'headphones', 'earbuds', 'phone', 'iphone', 'ipad', 'macbook', 'tv', 'television', 'camera', 'console', 'laptop', 'keyboard', 'mouse', 'gadget', 'mall', 'shopping', 'bag', 'perfume', 'furniture', 'decor', 'gift'],
  'Bills & Utilities': ['electricity', 'bill', 'water bill', 'gas', 'wifi', 'internet', 'broadband', 'recharge', 'mobile', 'postpaid', 'dth', 'utility', 'maintenance', 'insurance', 'emi', 'loan', 'credit card bill'],
  Rent: ['rent', 'landlord', 'pg', 'hostel', 'lease', 'deposit'],
  Entertainment: ['movie', 'movies', 'cinema', 'pvr', 'inox', 'concert', 'game', 'games', 'gaming', 'gta', 'playstation', 'ps5', 'xbox', 'steam', 'nintendo', 'bowling', 'party', 'club', 'event', 'tickets', 'bookmyshow', 'show', 'theatre', 'arcade'],
  Health: ['medicine', 'medicines', 'pharmacy', 'doctor', 'hospital', 'clinic', 'dentist', 'checkup', 'gym', 'protein', 'supplements', 'yoga', 'therapy', 'lab test', 'apollo', 'pharmeasy', '1mg'],
  Travel: ['flight', 'flights', 'hotel', 'airbnb', 'trip', 'vacation', 'holiday', 'booking', 'makemytrip', 'goibibo', 'irctc', 'visa', 'resort', 'hostel stay', 'luggage'],
  Education: ['course', 'udemy', 'coursera', 'book', 'books', 'tuition', 'fees', 'college', 'school', 'exam', 'certification', 'class', 'classes', 'stationery', 'notebook'],
  Subscriptions: ['netflix', 'spotify', 'prime', 'hotstar', 'youtube premium', 'subscription', 'icloud', 'google one', 'chatgpt', 'claude', 'apple music', 'disney', 'membership', 'saas', 'notion'],
};

export const PAYMENT_HINTS = {
  upi: ['upi', 'gpay', 'google pay', 'phonepe', 'paytm', 'bhim'],
  cash: ['cash'],
  card: ['card', 'credit card', 'debit card', 'visa', 'mastercard', 'amex', 'rupay'],
  bank: ['bank transfer', 'neft', 'imps', 'rtgs', 'net banking', 'netbanking'],
  wallet: ['wallet', 'amazon pay', 'mobikwik'],
};
