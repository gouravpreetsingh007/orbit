import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    icon: { type: String, default: '💸', maxlength: 16 },
    color: { type: String, default: '#8b5cf6', match: /^#[0-9a-fA-F]{6}$/ },
    budget: { type: Number, default: 0, min: 0 },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

categorySchema.index({ user: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export const Category = mongoose.model('Category', categorySchema);

export const DEFAULT_CATEGORIES = [
  { name: 'Food & Dining', icon: '🍜', color: '#f97316' },
  { name: 'Groceries', icon: '🛒', color: '#22c55e' },
  { name: 'Transport', icon: '🚕', color: '#eab308' },
  { name: 'Shopping', icon: '🛍️', color: '#ec4899' },
  { name: 'Bills & Utilities', icon: '💡', color: '#06b6d4' },
  { name: 'Rent', icon: '🏠', color: '#6366f1' },
  { name: 'Entertainment', icon: '🎬', color: '#a855f7' },
  { name: 'Health', icon: '💊', color: '#ef4444' },
  { name: 'Travel', icon: '✈️', color: '#0ea5e9' },
  { name: 'Education', icon: '📚', color: '#14b8a6' },
  { name: 'Subscriptions', icon: '🔁', color: '#8b5cf6' },
  { name: 'Other', icon: '✨', color: '#64748b' },
];

export async function seedDefaultCategories(userId) {
  const docs = DEFAULT_CATEGORIES.map((c) => ({ ...c, user: userId, isDefault: true }));
  return Category.insertMany(docs);
}
