const Cart = require('../models/Cart.model');
const Product = require('../models/Product.model'); 

const COUPONS = {
    SAVE10: { discountType: 'percentage', discountValue: 10 },
    SAVE20: { discountType: 'percentage', discountValue: 20 },
    SAVE50: { discountType: 'percentage', discountValue: 50 },
    SAVE80: { discountType: 'percentage', discountValue: 80 },
    OFF50:  { discountType: 'fixed', discountValue: 50 } 
};

exports.applyCoupon = async (req, res, next) => {
    try {
        const { code } = req.body;
        
        if (!code) {
            return res.status(400).json({ message: "Coupon code is required" });
        }

        const upperCode = code.toUpperCase();
        const couponData = COUPONS[upperCode];

        if (!couponData) {
            return res.status(400).json({ message: "Invalid coupon code" });
        }
        const cart = await Cart.findOne({ user: req.user._id });
        if (!cart || cart.items.length === 0) {
            return res.status(400).json({ message: "Cart is empty" });
        }

        cart.coupon = {
            code: upperCode,
            discountType: couponData.discountType,
            discountValue: couponData.discountValue
        };

        await cart.save();

        res.status(200).json({ message: "Coupon applied successfully", cart });
    } catch (error) {
        next(error);
    }
};

exports.removeCoupon = async (req, res, next) => {
    try {
        const cart = await Cart.findOne({ user: req.user._id });

        if (!cart || !cart.coupon) {
            return res.status(400).json({ message: "No coupon applied" });
        }

        cart.coupon = undefined;
        await cart.save();

        res.status(200).json({ message: "Coupon removed", cart });
    } catch (error) {
        next(error);
    }
};

exports.clearCart = async (req, res, next) => {
    try {
        const cart = await Cart.findOne({ user: req.user._id });
        
        if (!cart) {
            return res.status(404).json({ message: "Cart not found" });
        }
        if (cart.items.length > 0) {
            const bulkOps = cart.items.map(item => ({
                updateOne: {
                    filter: { _id: item.product },
                    update: { $inc: { stock: item.quantity } } 
                }
            }));
            await Product.bulkWrite(bulkOps);
        }

        cart.items = [];
        cart.coupon = undefined;
        
        await cart.save();

        res.status(200).json({ message: "Cart cleared successfully", cart });
    } catch (error) {
        next(error);
    }
};