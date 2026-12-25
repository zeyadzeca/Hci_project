const { sql, query } = require("./db");

function list(uid, type) {
  return query(
    `SELECT CategoryID id, CategoryName name, CategoryType type, IconName icon, ColorHex color
     FROM dbo.Categories
     WHERE IsActive=1 AND (UserID=@uid OR UserID IS NULL) AND (@type IS NULL OR CategoryType=@type)
     ORDER BY CategoryType, CategoryName`,
    [
      ["uid", sql.BigInt, uid],
      ["type", sql.VarChar(10), type || null],
    ]
  );
}

function findOwned(uid, name, type, executor) {
  return query(
    `SELECT TOP 1 CategoryID FROM dbo.Categories
     WHERE CategoryType=@type AND IsActive=1 AND CategoryName=@name AND (UserID=@user OR UserID IS NULL)
     ORDER BY CASE WHEN UserID=@user THEN 0 ELSE 1 END`,
    [
      ["user", sql.BigInt, uid],
      ["name", sql.NVarChar(80), name],
      ["type", sql.VarChar(10), type],
    ],
    executor
  );
}

module.exports = { list, findOwned };
