const User = require("../models/User.model.js");
const { API_ASSIGNABLE_ROLES } = require("../utils/roles");

// تعديل يوزر (whitelist: مفيش role ولا isVerified)
exports.updateUser = async (req, res, next) => {
  try {
    const { username, phone, avatar, addresses } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { username, phone, avatar, addresses },
      { new: true, runValidators: true }
    );
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};

// تغيير الدور (للـ Admin): customer أو admin بس
exports.updateUserRole = async (req, res, next) => {
  try {
    const role = String(req.body.role || "").toLowerCase();
    if (!API_ASSIGNABLE_ROLES.includes(role)) {
      return res.status(400).json({ success: false, message: "Invalid role" });
    }
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: "User not found" });
    if (target.role === "owner") {
      return res.status(403).json({ success: false, message: "Owner account cannot be modified" });
    }
    target.role = role;
    await target.save();
    res.json({ success: true, data: { id: target._id, role: target.role } });
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const allowedUpdates = ['username', 'phone', 'avatar']
    const updates = {}

    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field]
      }
    })

    const updateUser = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password')

    if (!updateUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      })
    }

    res.status(200).json({
      success: true,
      data: updateUser
    })
  } catch (err) {
    next(err)
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("+password");
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const currentPasswordMatches = await user.comparePassword(req.body.currentPassword);
    if (!currentPasswordMatches) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    if (req.body.currentPassword === req.body.newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from current password",
      });
    }

    user.password = req.body.newPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (err) {
    next(err);
  }
};

// add user
exports.addUser = async (req, res, next) => {
  try {
    const { username, email, password, role, phone } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ success: false, message: "Email already exists" });
    }

    const newUser = new User({
      username,
      email,
      password,
      role: role || 'customer',
      phone,
      isVerified: true
    });

    await newUser.save();

    const userResponse = newUser.toObject();
    delete userResponse.password;

    res.status(201).json({
      success: true,
      data: { user: userResponse }
    });
  } catch (err) {
    next(err);
  }
};

// getallusers
exports.getAllUsers = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, role, q } = req.query;
    const filter = {};

    if (role) filter.role = role;
    if (q) {
      filter.$or = [
        { username: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } }
      ];
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const users = await User.find(filter)
      .select('-password')
      .skip(skip)
      .limit(parseInt(limit));

    const total = await User.countDocuments(filter);

    res.status(200).json({
      success: true,
      results: users.length,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit))
      },
      data: { users }
    });
  } catch (err) {
    next(err);
  }
};

// get one user by id
exports.getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    res.status(200).json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
};

// delet one user
exports.deleteUser = async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ success: false, message: "Admin cannot delete their own account" });
    }

    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    
    res.json({ success: true, message: "User deleted" });
  } catch (err) {
    next(err);
  }
};