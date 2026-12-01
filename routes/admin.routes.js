const express = require('express');
const router = express.Router();
const {
  getAdminOrders,
  getAdminOrderById,
  updateOrderStatus,
  getAdminCarts,
  getAdminWishlists,
  getWishlistStats
} = require('../controllers/admin.controller');
const { protect, adminOnly } = require('../middlewares/auth.middleware');
const { restrictTo } = require("../middleware/role.middleware"); 
router.use(protect, adminOnly);

router.get('/orders/admin', getAdminOrders);
router.get('/orders/admin/:id', getAdminOrderById);
router.patch('/orders/admin/:id/status', updateOrderStatus);

router.get('/orders/admin/carts', getAdminCarts);
router.get('/Wishlists/admin/all', getAdminWishlists);
router.get('/whishlist/admin/state', getWishlistStats);
router.get("/orders/admin/dashboard", protect, restrictTo("admin"), getAdminDashboard);
module.exports = router;