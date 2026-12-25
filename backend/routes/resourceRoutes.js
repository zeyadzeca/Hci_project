const express = require("express");
const auth = require("../middleware/auth");
const { goal, report, setting, notification, schedule } = require("../controllers/resourceController");

function guarded(setup) {
  const router = express.Router();
  router.use(auth);
  setup(router);
  return router;
}

module.exports = {
  goals: guarded((r) => {
    r.get("/", goal.list);
    r.get("/:id/contributions", goal.contributions);
    r.get("/:id", goal.get);
    r.post("/", goal.create);
    r.put("/:id", goal.update);
    r.delete("/:id", goal.remove);
    r.post("/:id/contributions", goal.contribute);
  }),
  reports: guarded((r) => {
    r.get("/overview", report.overview);
    r.get("/cash-flow", report.cashFlow);
    r.get("/categories", report.categories);
    r.get("/budget-performance", report.budgets);
    r.get("/savings", report.savings);
    r.get("/export.csv", report.csv);
    r.get("/export.html", report.html);
  }),
  settings: guarded((r) => {
    r.get("/profile", setting.profile);
    r.put("/profile", setting.updateProfile);
    r.put("/password", setting.password);
    r.put("/preferences", setting.preferences);
  }),
  profile: guarded((r) => {
    r.put("/", setting.legacyProfile);
  }),
  notifications: guarded((r) => {
    r.get("/", notification.list);
    r.patch("/read-all", notification.readAll);
    r.patch("/:id/read", notification.read);
    r.delete("/:id", notification.remove);
  }),
  recurring: guarded((r) => {
    r.get("/runs", schedule.history);
    r.get("/", schedule.list);
    r.put("/:kind/:id", schedule.update);
    r.patch("/:kind/:id", schedule.setActive);
  }),
};
