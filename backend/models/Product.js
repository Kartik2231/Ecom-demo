import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    title: { type: String, required: true },
    image: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    oldPrice: { type: Number, required: true, min: 0 },
    description: { type: String, required: true },
    offerNumber: { type: Number, default: null },
  },
  { timestamps: true },
);

export default mongoose.model('Product', productSchema);
