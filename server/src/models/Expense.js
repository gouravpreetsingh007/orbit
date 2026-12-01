import mongoose from 'mongoose';

export const PAYMENT_METHODS = ['card', 'upi', 'cash', 'bank', 'wallet', 'other'];

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true }, // stored file name (GridFS "invoices" bucket)
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const expenseSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true, default: Date.now },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    merchant: { type: String, trim: true, maxlength: 80, default: '' },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'card' },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    tags: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
    attachments: [attachmentSchema],
    recurring: { type: mongoose.Schema.Types.ObjectId, ref: 'Recurring', default: null },
    importKey: { type: String, default: null },
  },
  { timestamps: true },
);

expenseSchema.index({ user: 1, date: -1 });
expenseSchema.index({ user: 1, category: 1, date: -1 });
expenseSchema.index({ user: 1, importKey: 1 }, { sparse: true });
expenseSchema.index({ title: 'text', merchant: 'text', notes: 'text', tags: 'text' });

export const Expense = mongoose.model('Expense', expenseSchema);
