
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

  if (!Array.isArray(images) ||
      !images.every((id) => typeof id === "string" && id.trim())) {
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
    const productImageIds = product.images.map(
      (image) => image.public_id
    );

    const invalidImage = deleteImages.some(
      (id) => !productImageIds.includes(id)
    );

    if (invalidImage) {
      return res.status(400).json({
        status: "fail",
        data: { msg: "Invalid image public_id" },
      });
    }

    // التأكد من وجود صورة واحدة على الأقل بعد التعديل
    const remainingImages =
      product.images.length - deleteImages.length;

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
      (image) => !deleteImages.includes(image.public_id)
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

    const statusCode =
      error.message.includes("deleteImages") ? 400 : 400;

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

    const imageIds = product.images.map(
      (image) => image.public_id
    );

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
    return res.status(500).json({
      status: "error",
      data: { msg: error.message },
    });
  }
};

module.exports = {
  updateProduct,
  deleteProduct,
};
