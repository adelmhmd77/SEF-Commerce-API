
const Order = require('../models/Order.model');
const User = require('../models/User.model');

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
];

const getAdminDashboard = async (req, res, next) => {
  try {
    const now = new Date();

    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    );

    const startOfLastMonth = new Date(
      now.getFullYear(),
      now.getMonth() - 1,
      1
    );

    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    const last7Days = new Date(startOfToday);
    last7Days.setDate(last7Days.getDate() - 6);

    const [
      revenueResult,
      orderStatusResult,
      topProducts,
      dailyResult,
      recentOrders,
      totalCustomers,
    ] = await Promise.all([

      // 1. Revenue
      Order.aggregate([
        {
          $match: {
            paymentStatus: 'paid',
          },
        },
        {
          $group: {
            _id: null,

            totalRevenue: {
              $sum: '$totalPrice',
            },

            thisMonth: {
              $sum: {
                $cond: [
                  { $gte: ['$createdAt', startOfMonth] },
                  '$totalPrice',
                  0,
                ],
              },
            },

            lastMonth: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gte: ['$createdAt', startOfLastMonth] },
                      { $lt: ['$createdAt', startOfMonth] },
                    ],
                  },
                  '$totalPrice',
                  0,
                ],
              },
            },
          },
        },
      ]),

      // 2. Orders by status
      Order.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),

      // 3. Top 5 products
      Order.aggregate([
        {
          $match: {
            status: {
              $nin: ['cancelled', 'returned'],
            },
          },
        },
        {
          $unwind: '$items',
        },
        {
          $group: {
            _id: '$items.product',
            name: { $first: '$items.name' },
            unitsSold: { $sum: '$items.quantity' },
            revenue: {
              $sum: {
                $multiply: [
                  '$items.price',
                  '$items.quantity',
                ],
              },
            },
          },
        },
        {
          $sort: {
            unitsSold: -1,
          },
        },
        {
          $limit: 5,
        },
        {
          $project: {
            _id: 1,
            name: 1,
            unitsSold: 1,
            revenue: 1,
          },
        },
      ]),

      // 4. Daily revenue and orders
      Order.aggregate([
        {
          $match: {
            createdAt: { $gte: last7Days },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$createdAt',
              },
            },
            orderCount: { $sum: 1 },
            revenue: {
              $sum: {
                $cond: [
                  { $eq: ['$paymentStatus', 'paid'] },
                  '$totalPrice',
                  0,
                ],
              },
            },
          },
        },
        {
          $sort: { _id: 1 },
        },
      ]),

      // 5. Recent orders
      Order.find()
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('user', 'username email'),

      // 6. Total customers
      User.countDocuments({
        role: 'customer',
      }),
    ]);

    // Revenue result
    const revenueData = revenueResult[0] || {
      totalRevenue: 0,
      thisMonth: 0,
      lastMonth: 0,
    };

    const growth =
      revenueData.lastMonth === 0
        ? null
        : Number(
            (
              ((revenueData.thisMonth - revenueData.lastMonth) /
                revenueData.lastMonth) *
              100
            ).toFixed(1)
          );

    // Include statuses with zero orders
    const orders = Object.fromEntries(
      ORDER_STATUSES.map((status) => [status, 0])
    );

    orderStatusResult.forEach((item) => {
      orders[item._id] = item.count;
    });

    // Fill missing days with zero
    const dailyMap = new Map(
      dailyResult.map((item) => [item._id, item])
    );

    const dailyRevenue = [];

    for (let i = 0; i < 7; i++) {
      const date = new Date(last7Days);
      date.setDate(date.getDate() + i);

      const key = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
      ].join('-');

      const dayData = dailyMap.get(key);

      dailyRevenue.push({
        date: key,
        revenue: dayData?.revenue || 0,
        orderCount: dayData?.orderCount || 0,
      });
    }

    return res.status(200).json({
      status: 'success',
      data: {
        revenue: {
          total: revenueData.totalRevenue,
          thisMonth: revenueData.thisMonth,
          lastMonth: revenueData.lastMonth,
          growth,
        },
        orders,
        topProducts,
        dailyRevenue,
        recentOrders,
        totalCustomers,
      },
    });

  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAdminDashboard,
};
