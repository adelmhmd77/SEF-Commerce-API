const express = require('express');
const router = express.Router();
const {
  getAdminOrders,
  getAdminOrderById,
  updateOrderStatus,
  getAdminCarts,
  getAdminWishlists,
  getWishlistStats,
} = require('../controllers/admin.controller');
const { getAdminDashboard } = require('../controllers/dashboard.controller');
const { protect } = require('../middleware/auth.middleware');
const { adminOnly } = require('../middleware/role.middleware');

router.use(protect, adminOnly);

router.get('/orders', getAdminOrders);
router.get('/orders/:id', getAdminOrderById);
router.patch('/orders/:id/status', updateOrderStatus);

router.get('/carts', getAdminCarts);
router.get('/wishlists', getAdminWishlists);
router.get('/wishlists/stats', getWishlistStats);
router.get('/dashboard', getAdminDashboard);

module.exports = router;