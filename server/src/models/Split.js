import mongoose from 'mongoose';

const shareSchema = new mongoose.Schema(
  {
    person: { type: String, required: true, trim: true, maxlength: 60 }, // "me" = the user
    amount: { type: Number, required: true, min: 0 },
    settled: { type: Boolean, default: false },
    settledAt: { type: Date, default: null },
  },
  { _id: true },
);

/** A shared bill. `paidBy` is "me" or a friend's name; each share is what that person owes for it. */
const splitSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    total: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true, default: Date.now },
    paidBy: { type: String, required: true, trim: true, maxlength: 60, default: 'me' },
    shares: [shareSchema],
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    expense: { type: mongoose.Schema.Types.ObjectId, ref: 'Expense', default: null }, // my share, logged as an expense
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { timestamps: true },
);

export const Split = mongoose.model('Split', splitSchema);
