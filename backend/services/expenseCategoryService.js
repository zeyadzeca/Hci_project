const { connectDB } = require("../config/db");
const { sql, requiredText, badRequest } = require("../utils/helpers");

const COLOR = /^#[0-9A-Fa-f]{6}$/;

function conflict(message) {
  const e = new Error(message);
  e.status = 409;
  e.publicMessage = message;
  return e;
}

function notFound(message) {
  const e = new Error(message);
  e.status = 404;
  return e;
}

const sqlNumber = (err) => err?.number ?? err?.originalError?.number ?? err?.originalError?.info?.number;

function parseId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) badRequest("Invalid category id.");
  return id;
}

function parseCategory(body = {}) {
  const name = requiredText(body.name, "Category name", 80);
  const color = body.color ? String(body.color).trim() : null;
  if (color && !COLOR.test(color)) badRequest("Color must look like #1A2B3C.");
  return { name, color };
}

async function list(uid) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .query(
      `SELECT c.CategoryID id, c.CategoryName name, c.ColorHex color, c.IconName icon,
              CAST(c.IsSystem AS bit) isSystem,
              (SELECT COUNT(*) FROM dbo.Expenses e WHERE e.CategoryID=c.CategoryID AND e.UserID=@uid) expenseCount
       FROM dbo.Categories c
       WHERE c.IsActive=1 AND c.CategoryType='EXPENSE' AND (c.UserID=@uid OR c.UserID IS NULL)
       ORDER BY c.IsSystem DESC, c.CategoryName`
    );
  return r.recordset;
}

async function nameTaken(p, uid, name, exceptId = 0) {
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("name", sql.NVarChar(80), name)
    .input("except", sql.BigInt, exceptId)
    .query(
      `SELECT TOP 1 1 x FROM dbo.Categories
       WHERE CategoryType='EXPENSE' AND IsActive=1 AND CategoryName=@name AND CategoryID<>@except
         AND (UserID=@uid OR UserID IS NULL)`
    );
  return !!r.recordset[0];
}

async function create(uid, body) {
  const { name, color } = parseCategory(body);
  const p = await connectDB();
  if (await nameTaken(p, uid, name)) throw conflict("A category with this name already exists.");

  const hidden = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("name", sql.NVarChar(80), name)
    .input("color", sql.Char(7), color)
    .query(
      `UPDATE dbo.Categories SET IsActive=1, ColorHex=@color
       OUTPUT INSERTED.CategoryID id, INSERTED.CategoryName name, INSERTED.ColorHex color, INSERTED.IconName icon, CAST(INSERTED.IsSystem AS bit) isSystem
       WHERE UserID=@uid AND CategoryType='EXPENSE' AND CategoryName=@name AND IsActive=0 AND IsSystem=0`
    );
  if (hidden.recordset[0]) return { ...hidden.recordset[0], expenseCount: 0 };

  try {
    const r = await p
      .request()
      .input("uid", sql.BigInt, uid)
      .input("name", sql.NVarChar(80), name)
      .input("color", sql.Char(7), color)
      .query(
        `INSERT dbo.Categories(UserID,CategoryName,CategoryType,ColorHex,IsSystem)
         OUTPUT INSERTED.CategoryID id, INSERTED.CategoryName name, INSERTED.ColorHex color, INSERTED.IconName icon, CAST(INSERTED.IsSystem AS bit) isSystem
         VALUES(@uid,@name,'EXPENSE',@color,0)`
      );
    return { ...r.recordset[0], expenseCount: 0 };
  } catch (err) {
    if ([2601, 2627].includes(sqlNumber(err))) throw conflict("A category with this name already exists.");
    throw err;
  }
}

async function update(uid, id, body) {
  const categoryId = parseId(id);
  const { name, color } = parseCategory(body);
  const p = await connectDB();
  if (await nameTaken(p, uid, name, categoryId)) throw conflict("A category with this name already exists.");
  try {
    const r = await p
      .request()
      .input("id", sql.BigInt, categoryId)
      .input("uid", sql.BigInt, uid)
      .input("name", sql.NVarChar(80), name)
      .input("color", sql.Char(7), color)
      .query(
        `UPDATE dbo.Categories SET CategoryName=@name, ColorHex=@color
         OUTPUT INSERTED.CategoryID id, INSERTED.CategoryName name, INSERTED.ColorHex color, INSERTED.IconName icon, CAST(INSERTED.IsSystem AS bit) isSystem
         WHERE CategoryID=@id AND UserID=@uid AND IsSystem=0 AND IsActive=1 AND CategoryType='EXPENSE'`
      );
    if (!r.recordset[0]) throw notFound("Category not found. Default categories cannot be edited.");
    return r.recordset[0];
  } catch (err) {
    if ([2601, 2627].includes(sqlNumber(err))) throw conflict("A category with this name already exists.");
    throw err;
  }
}


async function remove(uid, id) {
  const categoryId = parseId(id);
  const p = await connectDB();
  const own = (q) => q.input("id", sql.BigInt, categoryId).input("uid", sql.BigInt, uid);
  const where = "WHERE CategoryID=@id AND UserID=@uid AND IsSystem=0 AND CategoryType='EXPENSE'";
  try {
    const r = await own(p.request()).query(`DELETE dbo.Categories ${where}`);
    if (!r.rowsAffected[0]) throw notFound("Category not found. Default categories cannot be deleted.");
    return { deleted: true, archived: false };
  } catch (err) {
    if (sqlNumber(err) !== 547) throw err;
    await own(p.request()).query(`UPDATE dbo.Categories SET IsActive=0 ${where}`);
    return { deleted: false, archived: true };
  }
}

module.exports = { list, create, update, remove, parseCategory, parseId };