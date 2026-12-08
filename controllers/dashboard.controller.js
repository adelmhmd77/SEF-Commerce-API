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

const getMonthGrowth = (currentMonthRevenue, previousMonthRevenue) => {
  if (!previousMonthRevenue || previousMonthRevenue === 0) {
    return null;
  }
  const growth = ((currentMonthRevenue - previousMonthRevenue) / previousMonthRevenue) * 100;
  return Math.round(growth * 10) / 10;
};

const getAdminDashboard = async (req, res, next) => {
  try {
    const now = new Date();

    // Month boundaries
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const startOfPreviousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    // Last 7 days start (UTC)
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const sevenDaysAgo = new Date(todayUtc);
    sevenDaysAgo.setUTCDate(todayUtc.getUTCDate() - 6);

    const [
      revenueSummaryResult,
      ordersByStatusResult,
      topProducts,
      dailyRevenueResult,
      recentOrders,
      totalCustomers,
    ] = await Promise.all([
      // Paid revenue summary
      Order.aggregate([
        { $match: { paymentStatus: 'paid' } },
        {
          $facet: {
            total: [
              { $group: { _id: null, total: { $sum: '$totalPrice' } } },
            ],
            currentMonth: [
              {
                $match: {
                  createdAt: { $gte: startOfCurrentMonth, $lt: startOfNextMonth },
                },
              },
              { $group: { _id: null, total: { $sum: '$totalPrice' } } },
            ],
            previousMonth: [
              {
                $match: {
                  createdAt: { $gte: startOfPreviousMonth, $lt: startOfCurrentMonth },
                },
              },
              { $group: { _id: null, total: { $sum: '$totalPrice' } } },
            ],
          },
        },
      ]),

      // Orders count by status
      Order.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),

      // Top 5 products
      Order.aggregate([
        {
          $match: {
            status: { $nin: ['cancelled', 'returned'] },
          },
        },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.product',
            name: { $first: '$items.name' },
            image: { $first: '$items.image' },
            unitsSold: { $sum: '$items.quantity' },
            revenue: {
              $sum: { $multiply: ['$items.price', '$items.quantity'] },
            },
          },
        },
        { $sort: { unitsSold: -1, revenue: -1 } },
        { $limit: 5 },
        {
          $project: {
            _id: 0,
            productId: '$_id',
            name: 1,
            image: 1,
            unitsSold: 1,
            revenue: 1,
          },
        },
      ]),

      // Daily revenue aggregation
      Order.aggregate([
        {
          $match: {
            createdAt: { $gte: sevenDaysAgo },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
            },
            ordersCount: { $sum: 1 },
            revenue: {
              $sum: {
                $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalPrice', 0],
              },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Recent 5 orders
      Order.find()
        .populate('user', 'username email')
        .sort({ createdAt: -1 })
        .limit(5),

      // Total customers count
      User.countDocuments({ role: 'customer' }),
    ]);

    // Format revenue metrics
    const facet = revenueSummaryResult[0] || {};
    const totalRevenue = facet.total?.[0]?.total || 0;
    const currentMonthRevenue = facet.currentMonth?.[0]?.total || 0;
    const previousMonthRevenue = facet.previousMonth?.[0]?.total || 0;
    const growthPercentage = getMonthGrowth(currentMonthRevenue, previousMonthRevenue);

    // Fill missing statuses
    const ordersCountMap = new Map(
      ordersByStatusResult.map((item) => [item._id, item.count])
    );
    const orders = ORDER_STATUSES.reduce((acc, status) => {
      acc[status] = ordersCountMap.get(status) || 0;
      return acc;
    }, {});

    // Fill missing days
    const dailyMap = new Map(
      dailyRevenueResult.map((item) => [
        item._id,
        { revenue: item.revenue, orders: item.ordersCount },
      ])
    );

    const dailyRevenue = [];
    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(sevenDaysAgo);
      dayDate.setUTCDate(sevenDaysAgo.getUTCDate() + i);
      const dateKey = dayDate.toISOString().slice(0, 10);
      const existing = dailyMap.get(dateKey);

      dailyRevenue.push({
        date: dateKey,
        revenue: existing ? existing.revenue : 0,
        orders: existing ? existing.orders : 0,
      });
    }

    return res.status(200).json({
      revenue: {
        total: totalRevenue,
        currentMonth: currentMonthRevenue,
        previousMonth: previousMonthRevenue,
        growth: growthPercentage,
      },
      orders,
      topProducts,
      dailyRevenue,
      recentOrders,
      totalCustomers,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAdminDashboard,
};