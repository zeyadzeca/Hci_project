const { sql, query } = require("./db");

const publicUser = `UserID id, FullName name, Email email, CurrencyCode currency, Theme theme,
  LanguageCode language, NotificationsEnabled notificationsEnabled`;

function insertUser(name, email, hash) {
  return query(
    "INSERT dbo.Users(FullName,Email,PasswordHash) OUTPUT INSERTED.UserID,INSERTED.FullName,INSERTED.Email VALUES(@name,@email,@hash)",
    [
      ["name", sql.NVarChar(100), name],
      ["email", sql.NVarChar(254), email],
      ["hash", sql.NVarChar(255), hash],
    ]
  );
}

function findAuthByEmail(email) {
  return query(
    "SELECT UserID,FullName,Email,PasswordHash FROM dbo.Users WHERE NormalizedEmail=@email AND IsActive=1",
    [["email", sql.NVarChar(254), email]]
  );
}

function findMe(uid) {
  return query(`SELECT ${publicUser} FROM dbo.Users WHERE UserID=@uid AND IsActive=1`, [["uid", sql.BigInt, uid]]);
}

function findProfile(uid) {
  return query(
    `SELECT FullName name, Email email, CurrencyCode currency, Theme theme, LanguageCode language, NotificationsEnabled notificationsEnabled
     FROM dbo.Users WHERE UserID=@uid AND IsActive=1`,
    [["uid", sql.BigInt, uid]]
  );
}

function updateProfile(uid, name, email) {
  return query(
    `UPDATE dbo.Users SET FullName=COALESCE(@name,FullName), Email=COALESCE(@email,Email), UpdatedAt=SYSUTCDATETIME() WHERE UserID=@uid`,
    [
      ["uid", sql.BigInt, uid],
      ["name", sql.NVarChar(100), name],
      ["email", sql.NVarChar(254), email],
    ]
  );
}

function updatePreferences(uid, currency, theme, language, notifications) {
  return query(
    `UPDATE dbo.Users SET CurrencyCode=@currency, Theme=@theme, LanguageCode=@language, NotificationsEnabled=@notifications, UpdatedAt=SYSUTCDATETIME() WHERE UserID=@uid`,
    [
      ["uid", sql.BigInt, uid],
      ["currency", sql.Char(3), currency],
      ["theme", sql.VarChar(20), theme],
      ["language", sql.VarChar(10), language],
      ["notifications", sql.Bit, notifications],
    ]
  );
}

function passwordHash(uid) {
  return query("SELECT PasswordHash FROM dbo.Users WHERE UserID=@uid", [["uid", sql.BigInt, uid]]);
}

function setPassword(uid, hash, executor) {
  return query(
    "UPDATE dbo.Users SET PasswordHash=@hash, UpdatedAt=SYSUTCDATETIME() WHERE UserID=@uid",
    [
      ["uid", sql.BigInt, uid],
      ["hash", sql.NVarChar(255), hash],
    ],
    executor
  );
}

function findResetToken(tokenHash, executor) {
  return query(
    `SELECT TOP 1 TokenID, UserID FROM dbo.PasswordResetTokens
     WHERE TokenHash=@hash AND UsedAt IS NULL AND ExpiresAt > SYSUTCDATETIME()`,
    [["hash", sql.NVarChar(255), tokenHash]],
    executor
  );
}

function consumeResetToken(id, executor) {
  return query(
    "UPDATE dbo.PasswordResetTokens SET UsedAt=SYSUTCDATETIME() WHERE TokenID=@id",
    [["id", sql.BigInt, id]],
    executor
  );
}

module.exports = {
  insertUser,
  findAuthByEmail,
  findMe,
  findProfile,
  updateProfile,
  updatePreferences,
  passwordHash,
  setPassword,
  findResetToken,
  consumeResetToken,
};
