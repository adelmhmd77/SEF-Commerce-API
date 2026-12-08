const mongoose = require('mongoose');
const Order = require('../models/Order.model');
const Product = require('../models/Product.model');
const Cart = require('../models/Cart.model');
const { createOrderSchema } = require('../validation/order.validation');
const { sendOrderStatusEmail } = require('../utils/sendEmail'); // Task 5B
// const { sendOrderConfirmationEmail } = require('../services/email.service'); // TODO: enable when Task 6 is merged

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const FREE_SHIPPING_THRESHOLD = 1000;
const SHIPPING_FEE = 50;
const TAX_RATE = 0.14;

// استبدلها بالـ error class بتاعة Phase 1 لو موجودة
const httpError = (statusCode, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

exports.createOrder = async (req, res, next) => {
  let session;
  try {
    const { error, value } = createOrderSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) {
      throw httpError(400, error.details.map((d) => d.message).join(', '));
    }

    const { shippingAddress, paymentMethod, customerNote } = value;
    const user = req.user;

    session = await mongoose.startSession();
    let order;

    await session.withTransaction(async () => {
      order = null; // لو الـ callback اتعاد بسبب transient error

      const cart = await Cart.findOne({ user: user._id }).session(session);
      if (!cart || cart.items.length === 0) {
        throw httpError(400, 'Cart is empty');
      }

      // كل منتج لازم يكون لسه موجود و active
      const ids = cart.items.map((i) => i.product);
      const products = await Product.find({ _id: { $in: ids } }).session(session);
      const byId = new Map(products.map((p) => [p._id.toString(), p]));

      for (const item of cart.items) {
        const p = byId.get(item.product.toString());
        if (!p || !p.isActive) {
          throw httpError(400, `Product "${item.name}" is no longer available`);
        }
      }

      // Snapshot من الكارت (الـ stock اتحجز في Task 3A، مفيش خصم هنا)
      const items = cart.items.map((i) => ({
        product: i.product,
        name: i.name,
        image: i.image,
        price: i.price,
        quantity: i.quantity,
      }));

      const subtotal = round2(items.reduce((s, i) => s + i.price * i.quantity, 0));
      const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
      const tax = round2(subtotal * TAX_RATE);
      const discount = round2(cart.discountAmount || 0);
      const totalPrice = round2(Math.max(0, subtotal + shippingFee + tax - discount));

      const [created] = await Order.create(
        [
          {
            user: user._id,
            items,
            shippingAddress,
            paymentMethod,
            customerNote,
            subtotal,
            shippingFee,
            tax,
            discount,
            totalPrice,
            status: 'pending',
            paymentStatus: 'pending',
          },
        ],
        { session }
      );
      order = created;

      // تفريغ الكارت والكوبون بدون إرجاع الـ stock
      cart.items = [];
      cart.coupon = null;
      cart.discountAmount = 0;
      await cart.save({ session });
    });

    // بعد الـ commit: فشل الإيميل ميفشلش الأوردر
    try {
      // TODO: enable when Task 6 is merged
      // await sendOrderConfirmationEmail(order, user);
    } catch (emailErr) {
      console.error('Order confirmation email failed:', emailErr.message);
    }

    return res.status(201).json({ success: true, data: order });
  } catch (err) {
    return next(err);
  } finally {
    if (session) await session.endSession();
  }
};

// ==================== Task 5B: Customer orders & cancel (Kirollos) ====================
const CANCELLABLE_STATUSES = ['pending', 'confirmed'];

// Restores stock for every item. Runs inside the caller's transaction. Used by Task 7.
const restoreOrderStock = async (order, session) => {
  if (!order?.items?.length) return;
  const ops = order.items.map((item) => ({
    updateOne: {
      filter: { _id: item.product },
      update: { $inc: { stock: item.quantity } },
    },
  }));
  await Product.bulkWrite(ops, { session });
};

// GET /api/orders/my?page=1&limit=10&status=pending
const getMyOrders = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const { status } = req.query;
    const filter = { user: req.user._id };

    if (status) {
      const allowed = Order.schema.path('status').enumValues;
      if (!allowed.includes(status)) {
        throw httpError(400, `Invalid status. Allowed: ${allowed.join(', ')}`);
      }
      filter.status = status;
    }

    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Order.countDocuments(filter),
    ]);

    return res.status(200).json({ orders, page, pages: Math.ceil(total / limit), total });
  } catch (err) {
    return next(err);
  }
};

// GET /api/orders/my/:id
const getMyOrderById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid order id');

    // Filtering by user => another user's order is just "not found"
    const order = await Order.findOne({ _id: id, user: req.user._id }).lean();
    if (!order) throw httpError(404, 'Order not found');

    return res.status(200).json({ success: true, data: order });
  } catch (err) {
    return next(err);
  }
};

// PATCH /api/orders/my/:id/cancel
const cancelMyOrder = async (req, res, next) => {
  let session;
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid order id');

    session = await mongoose.startSession();
    let order;

    await session.withTransaction(async () => {
      order = await Order.findOne({ _id: id, user: req.user._id }).session(session);
      if (!order) throw httpError(404, 'Order not found');

      if (!CANCELLABLE_STATUSES.includes(order.status)) {
        throw httpError(400, `Order cannot be cancelled when its status is "${order.status}"`);
      }

      await restoreOrderStock(order, session);
      order.status = 'cancelled';
      order.cancelledAt = new Date();
      await order.save({ session });
    });

    // After commit: email failure must not undo the cancel
    try {
      await sendOrderStatusEmail(order, req.user);
    } catch (emailErr) {
      console.error('Order status email failed:', emailErr.message);
    }

    return res.status(200).json({ success: true, data: order });
  } catch (err) {
    return next(err);
  } finally {
    if (session) await session.endSession();
  }
};

module.exports.restoreOrderStock = restoreOrderStock;
module.exports.getMyOrders = getMyOrders;
module.exports.getMyOrderById = getMyOrderById;
module.exports.cancelMyOrder = cancelMyOrder;
// ==================== End Task 5B ====================
