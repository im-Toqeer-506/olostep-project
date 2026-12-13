import { Schema, model } from 'mongoose';
import { DEAD_REASONS, SOURCE_KINDS, SOURCE_STATES } from '../../pipeline/classify.js';

const sourceSchema = new Schema({
  cardId: { type: String, required: true },
  url: { type: String, required: true },
  title: { type: String, default: null },
  description: { type: String, default: null },
  kind: { type: String, enum: [...SOURCE_KINDS], default: 'other' },
  state: { type: String, enum: [...SOURCE_STATES], default: 'found' },
  finalUrl: { type: String, default: null },
  statusCode: { type: Number, default: null },
  ms: { type: Number, default: null },
  checkedAt: { type: Date, default: null },
  reason: { type: String, enum: [...DEAD_REASONS], default: null }
}, { _id: false });

const countsSchema = new Schema({
  found: { type: Number, default: 0 },
  official: { type: Number, default: 0 },
  directorySocial: { type: Number, default: 0 },
  other: { type: Number, default: 0 },
  live: { type: Number, default: 0 },
  dead: { type: Number, default: 0 },
  deadNetwork: { type: Number, default: 0 },
  blocked: { type: Number, default: 0 }
}, { _id: false });

const schema = new Schema({
  requestHash: { type: String, required: true, unique: true },
  product: { type: String, required: true },
  city: { type: String, required: true },
  area: { type: String, required: true },
  categories: { type: [String], required: true },
  status: { type: String, enum: ['pending', 'processing', 'completed', 'partially_completed', 'failed'], default: 'pending', index: true },
  attempts: { type: Number, default: 0 },
  error: { type: String, default: null },
  completedAt: { type: Date, default: null },
  sourceDiscovery: { type: Boolean, default: false },
  startedAt: { type: Date, default: null },
  demoNonce: { type: String, default: null },
  counts: { type: countsSchema, default: null },
  sources: { type: [sourceSchema], default: [] }
}, { timestamps: true });

export const SearchJobModel = model('SearchJob', schema);
