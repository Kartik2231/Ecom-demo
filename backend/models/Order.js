import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    sessionId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    customer: {
      email: { type: String, required: true },
      firstName: { type: String, required: true },
      lastName: { type: String, required: true },
      address1: { type: String, required: true },
      address2: { type: String, required: true },
      country: { type: String, required: true },
      region: { type: String, required: true },
      postalCode: { type: String, required: true },
      company: { type: String, default: '' },
      phone: { type: String, required: true },
      additionalInfo: { type: String, default: '' },
    },
    items: [
      {
        productId: { type: String, required: true },
        name: { type: String, required: true },
        image: { type: String, required: true },
        price: { type: Number, required: true, min: 0 },
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
    couponCode: { type: String, default: '' },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, required: true, min: 0 },
    shipping: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['placed', 'cancelled'], default: 'placed' },
    paymentStatus: { type: String, enum: ['pending', 'paid'], default: 'pending' },
    cancellationReason: {
      type: String,
      enum: ['defective', 'missing_item', 'not_as_described', 'wrong_item'],
    },
    resolution: { type: String, enum: ['replacement', 'refund', 'exchange'] },
    cancelledAt: { type: Date },
  },
  { timestamps: true },
);

export default mongoose.model('Order', orderSchema);
