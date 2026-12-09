const mongoose = require("mongoose");
const Product = require("../models/Product.model.js");

const {
  uploadToCloudinary,
  deleteFromCloudinary,
} = require("../utils/uploadToCloudinary");

const REVIEW_MODERATOR_ROLES = ["admin"];

const SEARCH_SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  rating: { averageRating: -1 },
  name: { name: 1 },
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const exactIgnoreCase = (value) =>
  new RegExp(`^${escapeRegex(value)}$`, "i");

const taskError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// تحويل tags سواء وصلت Array أو نص مفصول بفواصل
const parseTags = (tags) => {
  if (Array.isArray(tags)) {
    return tags.map((tag) => String(tag).trim()).filter(Boolean);
  }

  if (typeof tags === "string") {
    return tags.split(",").map((tag) => tag.trim()).filter(Boolean);
  }

  return [];
};

// تحويل deleteImages سواء وصلت JSON string أو Array
const parseDeleteImages = (value) => {
  if (!value) return [];

  let images = value;

  if (typeof value === "string") {
    try {
      images = JSON.parse(value);
    } catch {
      throw taskError(400, "deleteImages must be a valid JSON array");
    }
  }

  if (
    !Array.isArray(images) ||
    !images.every((id) => typeof id === "string" && id.trim())
  ) {
    throw taskError(
      400,
      "deleteImages must be an array of public_id strings"
    );
  }

  return [...new Set(images)];
};

// POST /products - إنشاء منتج
const createProduct = async (req, res, next) => {
  const uploadedImages = [];
  let productCreated = false;

  try {
    if (!req.files?.length) {
      throw taskError(400, "At least one product image is required");
    }

    for (const file of req.files) {
      const image = await uploadToCloudinary(file.buffer);
      uploadedImages.push({
        public_id: image.public_id,
        url: image.url,
      });
    }

    const product = await Product.create({
      name: req.body.name,
      shortDescription: req.body.shortDescription,
      description: req.body.description,
      price: req.body.price,
      discountPrice: req.body.discountPrice ?? 0,
      stock: req.body.stock,
      sku: req.body.sku || undefined,
      category: req.body.category,
      subcategory: req.body.subcategory || undefined,
      brand: req.body.brand || undefined,
      tags: parseTags(req.body.tags),
      featured: req.body.featured ?? false,
      isActive: req.body.isActive ?? true,
      images: uploadedImages,
      createdBy: req.user._id,
    });

    productCreated = true;

    return res.status(201).json({
      success: true,
      data: { product },
    });
  } catch (error) {
    if (!productCreated) {
      const cleanupResults = await Promise.allSettled(
        uploadedImages.map((image) => deleteFromCloudinary(image.public_id))
      );

      cleanupResults
        .filter((result) => result.status === "rejected")
        .forEach((result) =>
          console.error("Image cleanup failed:", result.reason?.message)
        );
    }

    return next(error);
  }
};

// PUT /products/update/:id - تحديث المنتج
const updateProduct = async (req, res, next) => {
  const uploadedImages = [];
  let productSaved = false;

  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        status: "fail",
        data: { msg: "Product not found" },
      });
    }

    const deleteImages = parseDeleteImages(req.body.deleteImages);
    const productImageIds = product.images.map((image) => image.public_id);

    const invalidImage = deleteImages.some(
      (id) => !productImageIds.includes(id)
    );

    if (invalidImage) {
      return res.status(400).json({
        status: "fail",
        data: { msg: "Invalid image public_id" },
      });
    }

    const remainingImages = product.images.length - deleteImages.length;
    const newImagesCount = req.files?.length || 0;

    if (remainingImages + newImagesCount < 1) {
      return res.status(400).json({
        status: "fail",
        data: { msg: "Product must have at least one image" },
      });
    }

    for (const file of req.files || []) {
      const result = await uploadToCloudinary(file.buffer);
      uploadedImages.push({
        public_id: result.public_id,
        url: result.url,
      });
    }

    product.images = product.images.filter(
      (image) => !deleteImages.includes(image.public_id)
    );
    product.images.push(...uploadedImages);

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

    if (req.body.tags !== undefined) {
      product.tags = parseTags(req.body.tags);
    }

    await product.save();
    productSaved = true;

    // حذف الصور القديمة من Cloudinary بعد نجاح حفظ المنتج
    const deleteResults = await Promise.allSettled(
      deleteImages.map((publicId) => deleteFromCloudinary(publicId))
    );

    const cleanupWarning = deleteResults.some(
      (result) => result.status === "rejected"
    );

    return res.status(200).json({
      status: "success",
      data: { product },
      cleanupWarning,
    });
  } catch (error) {
    if (!productSaved) {
      const cleanupResults = await Promise.allSettled(
        uploadedImages.map((image) => deleteFromCloudinary(image.public_id))
      );

      cleanupResults
        .filter((result) => result.status === "rejected")
        .forEach((result) =>
          console.error("Rollback failed:", result.reason?.message)
        );
    }

    return next(error);
  }
};

// DELETE /products/:id - حذف المنتج
const deleteProduct = async (req, res, next) => {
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
      imageIds.map((id) => deleteFromCloudinary(id))
    );

    const failedDeletes = results.filter(
      (result) => result.status === "rejected"
    );

    return res.status(200).json({
      status: "success",
      data: {
        msg: "Product deleted successfully",
        cleanupWarning: failedDeletes.length > 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

// GET /products/search - البحث والفلترة والترتيب
const searchProducts = async (req, res, next) => {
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
      Number(minPrice) > Number(maxPrice)
    ) {
      return res.status(400).json({
        success: false,
        message: "minPrice cannot be greater than maxPrice",
      });
    }

    const filter = { isActive: true };

    if (q) filter.$text = { $search: q };
    if (category) filter.category = category.trim().toLowerCase();

    if (subcategory) {
      filter.subcategory = subcategory.trim().toLowerCase();
    }

    if (brand) filter.brand = exactIgnoreCase(brand);

    if (tags) {
      const tagList = parseTags(tags);
      if (tagList.length) {
        filter.tags = { $in: tagList.map(exactIgnoreCase) };
      }
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};
      if (minPrice !== undefined) filter.price.$gte = Number(minPrice);
      if (maxPrice !== undefined) filter.price.$lte = Number(maxPrice);
    }

    const pageNumber = Math.max(Number.parseInt(page, 10) || 1, 1);
    const pageLimit = Math.max(Number.parseInt(limit, 10) || 10, 1);

    const sortSpec = {};
    if (q) sortSpec.score = { $meta: "textScore" };

    Object.assign(
      sortSpec,
      SEARCH_SORT_OPTIONS[sort] || (q ? {} : SEARCH_SORT_OPTIONS.newest)
    );

    sortSpec._id = 1;

    const projection = { reviews: 0 };
    if (q) projection.score = { $meta: "textScore" };

    const [products, total] = await Promise.all([
      Product.find(filter, projection)
        .sort(sortSpec)
        .skip((pageNumber - 1) * pageLimit)
        .limit(pageLimit),
      Product.countDocuments(filter),
    ]);

    return res.status(200).json({
      products,
      page: pageNumber,
      pages: Math.ceil(total / pageLimit),
      total,
    });
  } catch (error) {
    return next(error);
  }
};

// GET /products/:id - جلب منتج واحد
const getProductById = async (req, res, next) => {
  try {
    const product = await Product.findOne({
      _id: req.params.id,
      isActive: true,
    }).populate("reviews.user", "username avatar");

    if (!product) {
      throw taskError(404, "Product not found");
    }

    return res.status(200).json({
      success: true,
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

// POST /products/:id/reviews - إضافة تقييم
const addReview = async (req, res, next) => {
  let session;

  try {
    session = await mongoose.startSession();
    let product;
    let review;

    await session.withTransaction(async () => {
      product = await Product.findById(req.params.id).session(session);

      if (!product) {
        throw taskError(404, "Product not found");
      }

      const alreadyReviewed = product.reviews.some(
        (item) => String(item.user) === String(req.user._id)
      );

      if (alreadyReviewed) {
        throw taskError(400, "You have already reviewed this product");
      }

      product.reviews.push({
        user: req.user._id,
        rating: req.body.rating,
        comment: req.body.comment,
      });

      review = product.reviews[product.reviews.length - 1];
      product.calcAverageRating();

      await product.save({ session });
    });

    return res.status(201).json({
      success: true,
      message: "Review added",
      review,
      averageRating: product.averageRating,
      numReviews: product.numReviews,
    });
  } catch (error) {
    return next(error);
  } finally {
    if (session) await session.endSession();
  }
};

// DELETE /products/:id/reviews/:rid - حذف تقييم
const deleteReview = async (req, res, next) => {
  let session;

  try {
    session = await mongoose.startSession();
    let product;

    await session.withTransaction(async () => {
      product = await Product.findById(req.params.id).session(session);

      if (!product) {
        throw taskError(404, "Product not found");
      }

      const review = product.reviews.id(req.params.rid);

      if (!review) {
        throw taskError(404, "Review not found");
      }

      const isAuthor = String(review.user) === String(req.user._id);
      const isModerator = REVIEW_MODERATOR_ROLES.includes(req.user.role);

      if (!isAuthor && !isModerator) {
        throw taskError(403, "You are not allowed to delete this review");
      }

      product.reviews.pull(review._id);
      product.calcAverageRating();

      await product.save({ session });
    });

    return res.status(200).json({
      success: true,
      message: "Review deleted",
      averageRating: product.averageRating,
      numReviews: product.numReviews,
    });
  } catch (error) {
    return next(error);
  } finally {
    if (session) await session.endSession();
  }
};

// GET /products/:id/reviews - جلب تقييمات المنتج
const getProductReviews = async (req, res, next) => {
  try {
    const product = await Product.findOne({
      _id: req.params.id,
      isActive: true,
    })
      .select("reviews averageRating numReviews")
      .populate("reviews.user", "username avatar");

    if (!product) {
      throw taskError(404, "Product not found");
    }

    const reviews = [...product.reviews].sort(
      (left, right) => right.createdAt - left.createdAt
    );

    return res.status(200).json({
      success: true,
      averageRating: product.averageRating,
      numReviews: product.numReviews,
      reviews,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createProduct,
  updateProduct,
  deleteProduct,
  searchProducts,
  getProductById,
  addReview,
  deleteReview,
  getProductReviews,
};