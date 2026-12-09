const Cart = require('../models/Cart.model');
const Product = require('../models/Product.model'); 

const insufficientStock = (res) =>
    res.status(400).json({ success: false, message: 'Insufficient stock' });

const reserveStock = (productId, quantity) =>
    Product.findOneAndUpdate(
        { _id: productId, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { new: true }
    );

const restoreStock = async (productId, quantity) => {
    const result = await Product.updateOne(
        { _id: productId },
        { $inc: { stock: quantity } }
    );

    if (result.matchedCount === 0) {
        throw new Error('Could not restore reserved product stock');
    }
};

const rollbackStock = async (productId, quantity, stockWasReserved) => {
    if (stockWasReserved) {
        await restoreStock(productId, quantity);
        return;
    }

    const product = await reserveStock(productId, quantity);
    if (!product) {
        throw new Error('Could not roll back restored product stock');
    }
};

exports.getOrCreateCart = async (userId) => {
    try {
        return await Cart.findOneAndUpdate(
            { user: userId },
            { $setOnInsert: { user: userId, items: [] } },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );
    } catch (error) {
        if (error.code !== 11000) throw error;

        const cart = await Cart.findOne({ user: userId });
        if (!cart) throw error;
        return cart;
    }
};

exports.getCart = async (req, res, next) => {
    try {
        const cart = await exports.getOrCreateCart(req.user._id);
        return res.status(200).json({ success: true, data: cart });
    } catch (error) {
        return next(error);
    }
};

exports.addItem = async (req, res, next) => {
    const { productId, quantity = 1 } = req.body;
    let reservedQuantity = 0;

    try {
        const product = await Product.findOne({ _id: productId, isActive: true });
        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }

        const reserved = await reserveStock(productId, quantity);
        if (!reserved) return insufficientStock(res);
        reservedQuantity = quantity;

        const cart = await exports.getOrCreateCart(req.user._id);
        const item = cart.items.find(
            (cartItem) => cartItem.product.toString() === productId
        );

        if (item) {
            item.quantity += quantity;
        } else {
            cart.items.push({
                product: product._id,
                name: product.name,
                image: product.images[0].url,
                price: product.discountPrice > 0 ? product.discountPrice : product.price,
                quantity
            });
        }

        await cart.save();
        reservedQuantity = 0;

        return res.status(200).json({ success: true, data: cart });
    } catch (error) {
        if (reservedQuantity > 0) {
            try {
                await restoreStock(productId, reservedQuantity);
            } catch (rollbackError) {
                return next(rollbackError);
            }
        }
        return next(error);
    }
};

exports.updateItem = async (req, res, next) => {
    const { productId, quantity } = req.body;
    let stockAdjustment = 0;

    try {
        const cart = await Cart.findOne({ user: req.user._id });
        const item = cart?.items.find(
            (cartItem) => cartItem.product.toString() === productId
        );
        if (!item) {
            return res.status(404).json({ success: false, message: 'Item not found in cart' });
        }

        const difference = quantity - item.quantity;
        if (difference > 0) {
            const reserved = await reserveStock(productId, difference);
            if (!reserved) return insufficientStock(res);
            stockAdjustment = -difference;
        } else if (difference < 0) {
            await restoreStock(productId, -difference);
            stockAdjustment = -difference;
        }

        if (difference === 0) {
            return res.status(200).json({ success: true, data: cart });
        }

        item.quantity = quantity;
        await cart.save();
        stockAdjustment = 0;

        return res.status(200).json({ success: true, data: cart });
    } catch (error) {
        if (stockAdjustment !== 0) {
            try {
                await rollbackStock(
                    productId,
                    Math.abs(stockAdjustment),
                    stockAdjustment < 0
                );
            } catch (rollbackError) {
                return next(rollbackError);
            }
        }
        return next(error);
    }
};

exports.removeItem = async (req, res, next) => {
    const { productId } = req.params;
    let restoredQuantity = 0;

    try {
        const cart = await Cart.findOne({ user: req.user._id });
        const itemIndex = cart?.items.findIndex(
            (cartItem) => cartItem.product.toString() === productId
        );
        if (itemIndex === undefined || itemIndex < 0) {
            return res.status(404).json({ success: false, message: 'Item not found in cart' });
        }

        const [item] = cart.items.splice(itemIndex, 1);
        await restoreStock(productId, item.quantity);
        restoredQuantity = item.quantity;

        await cart.save();
        restoredQuantity = 0;

        return res.status(200).json({ success: true, data: cart });
    } catch (error) {
        if (restoredQuantity > 0) {
            try {
                await rollbackStock(productId, restoredQuantity, false);
            } catch (rollbackError) {
                return next(rollbackError);
            }
        }
        return next(error);
    }
};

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