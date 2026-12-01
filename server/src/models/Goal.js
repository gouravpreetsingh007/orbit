import mongoose from 'mongoose';

const contributionSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true }, // negative = withdrawal
    date: { type: Date, required: true, default: Date.now },
    note: { type: String, trim: true, maxlength: 200, default: '' },
  },
  { _id: true },
);

const goalSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    icon: { type: String, default: '🎯', maxlength: 16 },
    color: { type: String, default: '#8b5cf6', match: /^#[0-9a-fA-F]{6}$/ },
    target: { type: Number, required: true, min: 1 },
    deadline: { type: Date, default: null },
    contributions: [contributionSchema],
    achievedAt: { type: Date, default: null },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

goalSchema.virtual('saved').get(function saved() {
  return Math.max(0, Math.round((this.contributions || []).reduce((s, c) => s + c.amount, 0) * 100) / 100);
});

export const Goal = mongoose.model('Goal', goalSchema);
