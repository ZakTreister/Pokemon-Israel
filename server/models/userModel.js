import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { mediaSchema } from '../services/storage/mediaMetadata.js';

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters long'],
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  username: {
    type: String,
    required: [true, 'Username is required'],
    unique: true,
    trim: true,
    minlength: [3, 'Username must be at least 3 characters long'],
    maxlength: [30, 'Username cannot exceed 30 characters']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters long']
  },
  role: {
    type: String,
    enum: ['player', 'judge', 'admin', 'content_editor'],
    default: 'player',
  },
  apiTokenHash: { type: String, select: false },
  apiTokenSuffix: { type: String, default: null },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  photoMedia: { type: mediaSchema, default: null },
  player: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Player',
    default: null,
  },
}, {
  timestamps: true,
});

userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) {
    return next();
  }
  
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Transform _id to id and remove __v when converting to JSON
userSchema.set('toJSON', {
  transform: function(doc, ret) {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    delete ret.photoMedia;
    delete ret.apiTokenHash;
    delete ret.password; // Never send password in JSON response
    return ret;
  }
});

userSchema.index({ apiTokenHash: 1 }, { unique: true, sparse: true });

// The unique username field already defines its index.

// One-to-one: a User can be linked to at most one Player.
// Only applies when player is non-null; null links are unconstrained.
userSchema.index(
  { player: 1 },
  {
    unique: true,
    partialFilterExpression: { player: { $type: 'objectId' } },
  }
);

const User = mongoose.model('User', userSchema);
export default User;