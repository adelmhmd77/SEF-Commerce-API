const Product = require("../models/Product.model.js");

const {
  uploadToCloudinary,
  deleteFromCloudinary,
} = require("../utils/uploadToCloudinary");

// تحويل deleteImages سواء وصلت JSON string أو Array
const parseDeleteImages = (value) => {
  if (!value) return [];

  let images = value;

  if (typeof value === "string") {
    try {
      images = JSON.parse(value);
    } catch {
      throw new Error("deleteImages must be a valid JSON array");
    }
  }

  if (
    !Array.isArray(images) ||
    !images.every((id) => typeof id === "string" && id.trim())
  ) {
    throw new Error("deleteImages must be an array of public_id strings");
  }

  return [...new Set(images)];
};

// تحديث المنتج
const updateProduct = async (req, res) => {
  let uploadedImages = [];
  let productSaved = false;

  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        status: "fail",
        data: { msg: "Product not found" },
      });
    }

    // الصور المطلوب حذفها
    const deleteImages = parseDeleteImages(req.body.deleteImages);

    // التأكد أن الصور تخص المنتج
    const productImageIds = product.images.map((image) => image.public_id);

    const invalidImage = deleteImages.some(
      (id) => !productImageIds.includes(id),
    );

    if (invalidImage) {
      return res.status(400).json({
        status: "fail",
        data: { msg: "Invalid image public_id" },
      });
    }

    // التأكد من وجود صورة واحدة على الأقل بعد التعديل
    const remainingImages = product.images.length - deleteImages.length;

    const newImagesCount = req.files?.length || 0;

    if (remainingImages + newImagesCount < 1) {
      return res.status(400).json({
        status: "fail",
        data: { msg: "Product must have at least one image" },
      });
    }

    // رفع الصور الجديدة إلى Cloudinary
    if (req.files?.length) {
      for (const file of req.files) {
        const result = await uploadToCloudinary(file.buffer);

        uploadedImages.push({
          public_id: result.public_id,
          url: result.url,
        });
      }
    }

    // تعديل الصور الموجودة في المنتج
    product.images = product.images.filter(
      (image) => !deleteImages.includes(image.public_id),
    );

    // إضافة الصور الجديدة
    product.images.push(...uploadedImages);

    // الحقول المسموح بتعديلها
    const allowedFields = [
      "name",
      "shortDescription",
      "description",
      "price",
      "discountPrice",
      "stock",
      "sku",
      "category",
      "subcategory",
      "brand",
      "featured",
      "isActive",
      "tags",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        product[field] = req.body[field];
      }
    });

    // تحويل tags لو وصلت كنص مفصول بفواصل
    if (typeof req.body.tags === "string") {
      product.tags = req.body.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
    }

    // حفظ التعديلات وتشغيل save hooks
    await product.save();
    productSaved = true;

    // حذف الصور القديمة من Cloudinary بعد نجاح الحفظ
    for (const public_id of deleteImages) {
      await deleteFromCloudinary(public_id);
    }

    return res.status(200).json({
      status: "success",
      data: { product },
    });
  } catch (error) {
    // حذف الصور الجديدة لو عملية الحفظ فشلت
    if (!productSaved) {
      for (const image of uploadedImages) {
        try {
          await deleteFromCloudinary(image.public_id);
        } catch (cleanupError) {
          console.error("Rollback failed:", cleanupError.message);
        }
      }
    }

    const statusCode = error.message.includes("deleteImages") ? 400 : 400;

    return res.status(statusCode).json({
      status: "error",
      data: { msg: error.message },
    });
  }
};

// حذف المنتج
const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        status: "fail",
        data: { msg: "Product not found" },
      });
    }

    const imageIds = product.images.map((image) => image.public_id);

    await Product.findByIdAndDelete(req.params.id);

    const results = await Promise.allSettled(
      imageIds.map((id) => deleteFromCloudinary(id)),
    );

    const failedDeletes = results.filter(
      (result) => result.status === "rejected",
    );

    return res.status(200).json({
      status: "success",
      data: {
        msg: "Product deleted successfully",
        cleanupWarning: failedDeletes.length > 0,
      },
    });
  } catch (error) {
    return res.status(500).json({
      status: "error",
      data: { msg: error.message },
    });
  }
};

// TASK 2 : search, filter, sort and reviews
const REVIEW_MODERATOR_ROLES = ["admin"];
const SEARCH_SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  rating: { averageRating: -1 },
  name: { name: 1 },
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const exactIgnoreCase = (text) => new RegExp(`^${escapeRegex(text)}$`, "i");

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
        message: "minPrice cannot be greater than maxPrice",
      });
    }

    // 1) Filter
    const filter = { isActive: true };

    if (q) filter.$text = { $search: q };
    if (category) filter.category = category.trim().toLowerCase();
    if (subcategory) filter.subcategory = subcategory.trim().toLowerCase();
    if (brand) filter.brand = exactIgnoreCase(brand);

    if (tags) {
      const tagList = tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
      if (tagList.length) filter.tags = { $in: tagList.map(exactIgnoreCase) };
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};
      if (minPrice !== undefined) filter.price.$gte = minPrice;
      if (maxPrice !== undefined) filter.price.$lte = maxPrice;
    }

    // 2) Sort
    const sortSpec = {};
    if (q) sortSpec.score = { $meta: "textScore" };
    if (sort) Object.assign(sortSpec, SEARCH_SORT_OPTIONS[sort]);
    else if (!q) Object.assign(sortSpec, SEARCH_SORT_OPTIONS.newest);
    sortSpec._id = 1;

    // 3) Projection
    const projection = { reviews: 0 };
    if (q) projection.score = { $meta: "textScore" };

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
      { _id: id, "reviews.user": { $ne: req.user._id } },
      { $push: { reviews: { user: req.user._id, rating, comment } } },
      { new: true, runValidators: true },
    );

    if (!product) {
      const exists = await Product.exists({ _id: id });
      if (!exists) {
        return res
          .status(404)
          .json({ success: false, message: "Product not found" });
      }
      return res.status(400).json({
        success: false,
        message: "You have already reviewed this product",
      });
    }

    await refreshRating(product);

    const review = product.reviews[product.reviews.length - 1];

    return res.status(201).json({
      success: true,
      message: "Review added",
      review,
      averageRating: product.averageRating,
      numReviews: product.numReviews,
    });
  } catch (err) {
    return next(err);
  }
};

// DELETE /products/:id/reviews/:rid
exports.deleteReview = async (req, res, next) => {
  try {
    const { id, rid } = req.params;

    const product = await Product.findById(id);
    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
    }

    const review = product.reviews.id(rid);
    if (!review) {
      return res
        .status(404)
        .json({ success: false, message: "Review not found" });
    }

    const isAuthor = String(review.user) === String(req.user._id);
    const isModerator = REVIEW_MODERATOR_ROLES.includes(req.user.role);
    if (!isAuthor && !isModerator) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to delete this review",
      });
    }

    product.reviews.pull(review._id);
    await refreshRating(product);

    return res.status(200).json({
      success: true,
      message: "Review deleted",
      averageRating: product.averageRating,
      numReviews: product.numReviews,
    });
  } catch (err) {
    return next(err);
  }
};

// GET /products/:id/reviews
exports.getProductReviews = async (req, res, next) => {
  try {
    const product = await Product.findOne({
      _id: req.params.id,
      isActive: true,
    })
      .select("reviews averageRating numReviews")
      .populate("reviews.user", "username avatar");

    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: "Product not found" });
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

exports.updateProduct = updateProduct;
exports.deleteProduct = deleteProduct;