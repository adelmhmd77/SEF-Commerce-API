const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/auth.middleware");
const protectOwnerAccount = require("../middleware/protectOwnerAccount");
const validate = require("../middleware/validate");

const {
  addUser,
  getAllUsers,
  getUserById,
  updateUser,
  updateProfile,
  deleteUser,
  updateUserRole,
  changePassword
} = require("../controllers/user.controller");

const {
  updateProfileSchema,
  addUserSchema,
  changePasswordSchema
} = require("../validation/user.validation");


router.post("/add", protect, protectOwnerAccount, validate(addUserSchema), addUser);
router.get("/all", protect, protectOwnerAccount, getAllUsers);
router.patch("/profile", protect, validate(updateProfileSchema), updateProfile);
router.patch("/change-password", protect, validate(changePasswordSchema), changePassword);
router.get("/:id", protect, protectOwnerAccount, getUserById);
router.patch("/:id", protect, protectOwnerAccount, updateUser);
router.patch("/:id/role", protect, protectOwnerAccount, updateUserRole);
router.delete("/:id", protect, protectOwnerAccount, deleteUser);

module.exports = router;