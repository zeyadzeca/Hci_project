function validate(check) {
  return (req, _res, next) => {
    try {
      check(req);
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { validate };
