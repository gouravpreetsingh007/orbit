import mongoose from 'mongoose';

export const INCOME_SOURCES = ['salary', 'freelance', 'business', 'investment', 'rental', 'gift', 'refund', 'other'];

const incomeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true, default: Date.now },
    source: { type: String, enum: INCOME_SOURCES, default: 'salary' },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    recurring: { type: mongoose.Schema.Types.ObjectId, ref: 'Recurring', default: null },
    importKey: { type: String, default: null },
  },
  { timestamps: true },
);

incomeSchema.index({ user: 1, date: -1 });
incomeSchema.index({ user: 1, importKey: 1 }, { sparse: true });

export const Income = mongoose.model('Income', incomeSchema);
