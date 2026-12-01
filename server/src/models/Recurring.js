import mongoose from 'mongoose';
import { PAYMENT_METHODS } from './Expense.js';
import { INCOME_SOURCES } from './Income.js';

export const FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'];

const recurringSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['expense', 'income'], default: 'expense' },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, required: true, min: 0 },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    source: { type: String, enum: INCOME_SOURCES, default: 'salary' },
    merchant: { type: String, trim: true, maxlength: 80, default: '' },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'upi' },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    frequency: { type: String, enum: FREQUENCIES, default: 'monthly' },
    interval: { type: Number, default: 1, min: 1, max: 24 },
    startDate: { type: Date, required: true },
    nextDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    active: { type: Boolean, default: true },
    autoLog: { type: Boolean, default: true }, // false = remind only
    remindDays: { type: Number, default: 3, min: 0, max: 30 },
    lastLoggedAt: { type: Date, default: null },
    timesLogged: { type: Number, default: 0 },
  },
  { timestamps: true },
);

recurringSchema.index({ active: 1, nextDate: 1 });

export const Recurring = mongoose.model('Recurring', recurringSchema);
