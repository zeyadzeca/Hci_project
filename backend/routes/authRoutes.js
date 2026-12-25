const express = require("express");
const auth = require("../middleware/auth");
const { rateLimit } = require("../middleware/rateLimit");
const { validate } = require("../middleware/validation");
const c = require("../controllers/authController");

const router = express.Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 25 });

router.post("/register", authLimit, c.register);
router.post("/login", authLimit, validate(c.authBody), c.login);
router.post("/logout", auth, c.logout);
router.get("/me", auth, c.me);
router.post("/forgot-password", authLimit, c.forgotPassword);
router.post("/reset-password", authLimit, c.resetPassword);

module.exports = router;
