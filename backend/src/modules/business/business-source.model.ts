import { Schema, model } from 'mongoose';
const schema = new Schema({ businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true }, url: { type: String, required: true }, provider: { type: String, default: 'olostep' }, collectedAt: { type: Date, required: true }, evidence: { type: Schema.Types.Mixed, default: null } }, { timestamps: true });
schema.index({ businessId: 1, url: 1 }, { unique: true });
export const BusinessSourceModel = model('BusinessSource', schema);
