const express = require('express');
const { protect } = require('../middleware/auth.middleware');
const {
  createOrder,
  getMyOrders,
  getMyOrderById,
  cancelMyOrder,
} = require('../controllers/order.controller');

const router = express.Router();

router.post('/', protect, createOrder);

// ==================== Task 5B (keep above any /:id route) ====================
router.get('/my', protect, getMyOrders);
router.get('/my/:id', protect, getMyOrderById);
router.patch('/my/:id/cancel', protect, cancelMyOrder);
// ==================== End Task 5B ====================

module.exports = router;
