const Wishlist = require('../models/Wishlist.model');
const Product = require('../models/Product.model');

exports.getMyWishlist = async (req, res, next) => {
    try {
        let wishlist = await Wishlist.findOne({ user: req.user._id });
        if (!wishlist) {
            wishlist = await Wishlist.create({ user: req.user._id, products: [] });
        }
        res.status(200).json({ success: true, wishlist });
    } catch (error) {
        next(error);
    }
};

exports.addToWishlist = async (req, res, next) => {
    try {
        const { productId } = req.params;

        if (!productId.match(/^[0-9a-fA-F]{24}$/)) {
            return res.status(400).json({ success: false, message: 'Invalid product ID' });
        }

        const product = await Product.findById(productId);
        if (!product || !product.isActive) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }

        let wishlist = await Wishlist.findOne({ user: req.user._id });
        if (!wishlist) {
            wishlist = await Wishlist.create({ user: req.user._id, products: [productId] });
        } else {
            if (wishlist.products.some(p => p._id?.toString() === productId || p.toString() === productId)) {
                return res.status(400).json({ success: false, message: 'Product already in wishlist' });
            }
            wishlist.products.push(productId);
            await wishlist.save();
        }

        wishlist = await Wishlist.findOne({ user: req.user._id }).populate('products');
        res.status(200).json({ success: true, message: 'Product added to wishlist', wishlist });
    } catch (error) {
        next(error);
    }
};

exports.removeFromWishlist = async (req, res, next) => {
    try {
        const { productId } = req.params;

        if (!productId.match(/^[0-9a-fA-F]{24}$/)) {
            return res.status(400).json({ success: false, message: 'Invalid product ID' });
        }

        const wishlist = await Wishlist.findOne({ user: req.user._id });
        if (!wishlist) {
            return res.status(404).json({ success: false, message: 'Wishlist not found' });
        }

        const initialLength = wishlist.products.length;
        wishlist.products = wishlist.products.filter(
            p => p._id?.toString() !== productId && p.toString() !== productId
        );

        if (wishlist.products.length === initialLength) {
            return res.status(404).json({ success: false, message: 'Product not in wishlist' });
        }

        await wishlist.save();
        res.status(200).json({ success: true, message: 'Product removed from wishlist', wishlist });
    } catch (error) {
        next(error);
    }
};

exports.clearWishlist = async (req, res, next) => {
    try {
        const wishlist = await Wishlist.findOne({ user: req.user._id });
        if (!wishlist) {
            return res.status(404).json({ success: false, message: 'Wishlist not found' });
        }

        wishlist.products = [];
        await wishlist.save();

        res.status(200).json({ success: true, message: 'Wishlist cleared', wishlist });
    } catch (error) {
        next(error);
    }
};