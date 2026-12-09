const express = require('express');
const { protect } = require('../middleware/auth.middleware');
const {
  createOrder,
  getMyOrders,
  getMyOrderById,
  cancelMyOrder,
} = require('../controllers/order.controller');
const { adminOnly } = require('../middleware/role.middleware');
const { getAdminOrders, getAdminCarts } = require('../controllers/admin.controller');

const router = express.Router();

router.post('/', protect, createOrder);
router.get('/admin', protect, adminOnly, getAdminOrders);
router.get('/admin/carts', protect, adminOnly, getAdminCarts);

// ==================== Task 5B (keep above any /:id route) ====================
router.get('/my', protect, getMyOrders);
router.get('/my/:id', protect, getMyOrderById);
router.patch('/my/:id/cancel', protect, cancelMyOrder);
// ==================== End Task 5B ====================

module.exports = router;
