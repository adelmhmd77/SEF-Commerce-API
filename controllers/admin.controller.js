const mongoose = require('mongoose');
const Order = require('../models/order.model');
const Cart = require('../models/cart.model');
const Wishlist = require('../models/wishlist.model');
const { restoreOrderStock } = require('../utils/stock.utils'); 
const { sendOrderStatusEmail } = require('../utils/email.utils'); 
const User = require("../models/User.model");

const getAdminOrders = async (req, res, next) => {
  try {
    const { status, paymentStatus, from, to, sort = '-createdAt', page = 1, limit = 10 } = req.query;
    const filter = {};

    if (status) filter.status = status;
    if (paymentStatus) filter.paymentStatus = paymentStatus;

    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = new Date(from);
      if (to) filter.createdAt.$lte = new Date(to);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const orders = await Order.find(filter)
      .populate('user', 'username email')
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Order.countDocuments(filter);

    return res.status(200).json({
      status: 'success',
      results: orders.length,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit))
      },
      data: { orders }
    });
  } catch (err) {
    next(err);
  }
};

//    Get single order by ID with user populated
//   GET /admin/orders/:id
const getAdminOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('user', 'username email');
    if (!order) {
      return res.status(404).json({ status: 'fail', message: 'Order not found' });
    }

    return res.status(200).json({
      status: 'success',
      data: { order }
    });
  } catch (err) {
    next(err);
  }
};

// Update order status with validation rules & side effects
// 
const updateOrderStatus = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { status, adminNote } = req.body;
    const order = await Order.findById(req.params.id).session(session);
    
    if (!order) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ status: 'fail', message: 'Order not found' });
    }

    const currentStatus = order.status;
    let isValidMove = false;

    // Allowed transitions validation
    if (
      (currentStatus === 'pending' && status === 'confirmed') ||
      (currentStatus === 'confirmed' && status === 'processing') ||
      (currentStatus === 'processing' && status === 'shipped') ||
      (currentStatus === 'shipped' && status === 'delivered')
    ) {
      isValidMove = true;
    } else if (
      (['pending', 'confirmed', 'processing'].includes(currentStatus) && status === 'cancelled')
    ) {
      isValidMove = true;
    } else if (
      (currentStatus === 'delivered' && status === 'returned')
    ) {
      isValidMove = true;
    }

    if (!isValidMove) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ status: 'fail', message: 'Invalid status transition' });
    }

    order.status = status;
    if (adminNote) order.adminNote = adminNote;

    // Side effects on specific statuses
    if (status === 'delivered') {
      order.deliveredAt = new Date();
      if (order.paymentMethod === 'cash') {
        order.paymentStatus = 'paid';
        order.paidAt = new Date();
      }
    } else if (status === 'cancelled') {
      order.cancelledAt = new Date();
      await restoreOrderStock(order, session);
    }

    await order.save({ session });
    await session.commitTransaction();
    session.endSession();

    // Populate user for email notification
    await order.populate('user', 'username email');
    await sendOrderStatusEmail(order, order.user);

    return res.status(200).json({
      status: 'success',
      data: { order }
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    next(err);
  }
};

//    Get carts with at least one item, paginated  GET /admin/carts
const getAdminCarts = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const filter = { 'items.0': { $exists: true } }; 

    const carts = await Cart.find(filter)
      .populate('user', 'username email')
      .skip(skip)
      .limit(limit);

    const total = await Cart.countDocuments(filter);

    return res.status(200).json({
      status: 'success',
      results: carts.length,
      pagination: { total, page, pages: Math.ceil(total / limit) },
      data: { carts }
    });
  } catch (err) {
    next(err);
  }
};

//   Get wishlists paginated GET /admin/wishlists
const getAdminWishlists = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const wishlists = await Wishlist.find()
      .populate('user', 'username email')
      .populate('products', 'name price image')
      .skip(skip)
      .limit(limit);

    const total = await Wishlist.countDocuments();

    return res.status(200).json({
      status: 'success',
      results: wishlists.length,
      pagination: { total, page, pages: Math.ceil(total / limit) },
      data: { wishlists }
    });
  } catch (err) {
    next(err);
  }
};

//   Get top 10 most wishlisted products via aggregation GET /admin/wishlists/stats
const getWishlistStats = async (req, res, next) => {
  try {
    const stats = await Wishlist.aggregate([
      { $unwind: '$products' },
      { $group: { _id: '$products', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: '$product' },
      {
        $project: {
          _id: 0,
          product: {
            _id: '$product._id',
            name: '$product.name',
            price: '$product.price',
            image: '$product.image'
          },
          count: 1
        }
      }
    ]);

    return res.status(200).json({
      status: 'success',
      data: { stats }
    });
  } catch (err) {
    next(err);
  }
};
const getAdminDashboard = async (req, res, next) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalAdmins = await User.countDocuments({ role: "admin" });
    const totalCustomers = await User.countDocuments({ role: "customer" });


    res.status(200).json({
      success: true,
      data: {
        stats: {
          totalUsers,
          totalAdmins,
          totalCustomers,
        },
        message: "Welcome to Admin Dashboard",
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAdminOrders,
  getAdminOrderById,
  updateOrderStatus,
  getAdminCarts,
  getAdminWishlists,
  getWishlistStats,
  getAdminDashboard
};