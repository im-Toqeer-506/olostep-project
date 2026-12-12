import { Schema, model } from 'mongoose';
const schema = new Schema({ searchJobId: { type: Schema.Types.ObjectId, ref: 'SearchJob', required: true, index: true }, businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true }, relevanceScore: { type: Number, min: 0, max: 100, required: true }, relevanceExplanation: { type: String, required: true } }, { timestamps: true });
schema.index({ searchJobId: 1, businessId: 1 }, { unique: true });
export const SearchResultModel = model('SearchResult', schema);
