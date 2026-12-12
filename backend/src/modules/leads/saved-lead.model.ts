import { Schema, model } from 'mongoose';
const schema = new Schema({ businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true }, note: { type: String, default: null }, tags: { type: [String], default: [] } }, { timestamps: true });
export const SavedLeadModel = model('SavedLead', schema);
