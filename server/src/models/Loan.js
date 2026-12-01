import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true, default: Date.now },
    note: { type: String, trim: true, maxlength: 200, default: '' },
  },
  { _id: true },
);

/** Money lent to someone, or borrowed from someone, with partial repayments. */
const loanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    person: { type: String, required: true, trim: true, maxlength: 60 },
    direction: { type: String, enum: ['lent', 'borrowed'], required: true },
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true, default: Date.now },
    dueDate: { type: Date, default: null },
    reason: { type: String, trim: true, maxlength: 200, default: '' },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    payments: [paymentSchema],
    closedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

loanSchema.virtual('repaid').get(function repaid() {
  return Math.round((this.payments || []).reduce((s, p) => s + p.amount, 0) * 100) / 100;
});
loanSchema.virtual('outstanding').get(function outstanding() {
  return Math.max(0, Math.round((this.amount - this.repaid) * 100) / 100);
});

loanSchema.index({ user: 1, person: 1 });

export const Loan = mongoose.model('Loan', loanSchema);
