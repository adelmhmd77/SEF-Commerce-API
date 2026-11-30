const Product = require('../models/Product.model');


// TASK 2 : search, filter, sort and reviews
const REVIEW_MODERATOR_ROLES = ['admin'];
const SEARCH_SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  rating: { averageRating: -1 },
  name: { name: 1 },
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactIgnoreCase = (text) => new RegExp(`^${escapeRegex(text)}$`, 'i');

const refreshRating = async (product) => {
  product.calcAverageRating();
  await product.save({ validateModifiedOnly: true });
};

// GET /products/search  (public)
exports.searchProducts = async (req, res, next) => {
  try {
    const {
      q,
      category,
      subcategory,
      brand,
      tags,
      minPrice,
      maxPrice,
      sort,
      page = 1,
      limit = 10,
    } = req.query;

    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      return res.status(400).json({
        success: false,
        message: 'minPrice cannot be greater than maxPrice',
      });
    }

    // 1) Filter: only active products, then add each filter that was sent.
    const filter = { isActive: true };

    if (q) filter.$text = { $search: q }; 
    if (category) filter.category = category.trim().toLowerCase();
    if (subcategory) filter.subcategory = subcategory.trim().toLowerCase();
    if (brand) filter.brand = exactIgnoreCase(brand);

    if (tags) {
      const tagList = tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);
      if (tagList.length) filter.tags = { $in: tagList.map(exactIgnoreCase) };
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};
      if (minPrice !== undefined) filter.price.$gte = minPrice;
      if (maxPrice !== undefined) filter.price.$lte = maxPrice;
    }

    // 2) Sort: an explicit ?sort= wins. With q and no sort, best text match first.
    const sortSpec = sort
      ? { ...SEARCH_SORT_OPTIONS[sort] }
      : q
        ? {}
        : { ...SEARCH_SORT_OPTIONS.newest };
    if (q) sortSpec.score = { $meta: 'textScore' };
    sortSpec._id = 1;

    // 3) Projection: leave the (long) reviews array out of list results;
    const projection = { reviews: 0 };
    if (q) projection.score = { $meta: 'textScore' };

    // 4) Run the page query and the total count together.
    const [products, total] = await Promise.all([
      Product.find(filter, projection)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit),
      Product.countDocuments(filter),
    ]);

    return res.status(200).json({
      products,
      page,
      pages: Math.ceil(total / limit),
      total,
    });
  } catch (err) {
    return next(err);
  }
};

// POST /products/:id/reviews  (protect)
exports.addReview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body; 

    const product = await Product.findOneAndUpdate(
      { _id: id, 'reviews.user': { $ne: req.user._id } },
      { $push: { reviews: { user: req.user._id, rating, comment } } },
      { new: true, runValidators: true }
    );

    if (!product) {
      const exists = await Product.exists({ _id: id, isActive: true });
      if (!exists) {
        return res
          .status(404)
          .json({ success: false, message: 'Product not found' });
      }
      return res.status(400).json({
        success: false,
        message: 'You have already reviewed this product',
      });
    }

    await refreshRating(product);

    const review = product.reviews[product.reviews.length - 1];

    return res.status(201).json({
      success: true,
      message: 'Review added',
      review,
      averageRating: product.averageRating,
      numReviews: product.numReviews,
    });
  } catch (err) {
    return next(err);
  }
};

// DELETE /products/:id/reviews/:rid  (protect; review author or admin)
exports.deleteReview = async (req, res, next) => {
  try {
    const { id, rid } = req.params;

    const product = await Product.findById(id);
    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: 'Product not found' });
    }

    const review = product.reviews.id(rid);
    if (!review) {
      return res
        .status(404)
        .json({ success: false, message: 'Review not found' });
    }

    const isAuthor = String(review.user) === String(req.user._id);
    const isModerator = REVIEW_MODERATOR_ROLES.includes(req.user.role);
    if (!isAuthor && !isModerator) {
      return res.status(403).json({
        success: false,
        message: 'You are not allowed to delete this review',
      });
    }

    product.reviews.pull(review._id);
    await refreshRating(product);

    return res.status(200).json({
      success: true,
      message: 'Review deleted',
      averageRating: product.averageRating,
      numReviews: product.numReviews,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /products/:id/reviews  (public, newest first)
exports.getProductReviews = async (req, res, next) => {
  try {
    const product = await Product.findOne({
      _id: req.params.id,
      isActive: true,
    })
      .select('reviews averageRating numReviews')
      .populate('reviews.user', 'username avatar'); 

    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: 'Product not found' });
    }

    const reviews = [...product.reviews].reverse();

    return res.status(200).json({
      success: true,
      averageRating: product.averageRating,
      numReviews: product.numReviews,
      reviews,
    });
  } catch (err) {
    return next(err);
  }
};

