import { Schema, model, type InferSchemaType } from 'mongoose';

const locationSchema = new Schema({ type: { type: String, enum: ['Point'], required: true }, coordinates: { type: [Number], required: true } }, { _id: false });
const businessSchema = new Schema({
  name: { type: String, required: true, trim: true }, normalizedName: { type: String, required: true, index: true },
  category: { type: String, default: null, index: true }, originalCategory: { type: String, default: null }, description: { type: String, default: null },
  address: { type: String, default: null }, city: { type: String, default: 'Lahore', index: true }, area: { type: String, default: null, index: true },
  phone: { type: String, default: null, index: true }, website: { type: String, default: null }, location: { type: locationSchema, default: null },
  verificationStatus: { type: String, enum: ['unverified', 'source_supported'], default: 'unverified' }, dataCompleteness: { type: Number, min: 0, max: 100, default: 0 },
  firstDiscoveredAt: { type: Date, required: true }, lastScrapedAt: { type: Date, required: true }
}, { timestamps: true });
businessSchema.index({ location: '2dsphere' }, { sparse: true });
businessSchema.index({ normalizedName: 1, address: 1 });
export type Business = InferSchemaType<typeof businessSchema>;
export const BusinessModel = model('Business', businessSchema);
