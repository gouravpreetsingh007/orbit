import mongoose from 'mongoose';

/**
 * A friend link between two Orbit accounts.
 * `from` sent the request to `to` (or to `toEmail`, if that person has no account yet).
 * Each side picks the name they use for the other in their own records (`fromAlias` / `toAlias`),
 * so "Rahul" in your loans can be matched to Rahul's account.
 * Friends only ever see records that name them, never anything else.
 */
const friendshipSchema = new mongoose.Schema(
  {
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    toEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    status: { type: String, enum: ['pending', 'accepted'], default: 'pending' },
    fromAlias: { type: String, trim: true, maxlength: 60, required: true }, // what `from` calls `to`
    toAlias: { type: String, trim: true, maxlength: 60, default: '' }, // what `to` calls `from`
    acceptedAt: { type: Date, default: null },
    // Last time each side nudged the other about money owed (limits nudges to one a day).
    fromNudgedAt: { type: Date, default: null },
    toNudgedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

friendshipSchema.index({ from: 1, toEmail: 1 }, { unique: true });

export const Friendship = mongoose.model('Friendship', friendshipSchema);
