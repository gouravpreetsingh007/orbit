import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    currency: { type: String, default: 'INR', maxlength: 3 },
    monthlyBudget: { type: Number, default: 0, min: 0 },
    avatarColor: { type: String, default: '#8b5cf6' },
  },
  { timestamps: true },
);

userSchema.pre('save', async function hash(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 11);
  next();
});

userSchema.methods.comparePassword = function compare(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toJSON = function toJSON() {
  const { password, __v, ...rest } = this.toObject();
  return rest;
};

export const User = mongoose.model('User', userSchema);
