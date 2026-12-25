const { sql, query } = require("./db");

function list(uid) {
  return query(
    `SELECT NotificationID id, Title title, Message text, NotificationType type, IsRead isRead, CreatedAt createdAt
     FROM dbo.Notifications WHERE UserID=@uid ORDER BY CreatedAt DESC`,
    [["uid", sql.BigInt, uid]]
  );
}

function markRead(uid, id) {
  return query(
    "UPDATE dbo.Notifications SET IsRead=1 WHERE NotificationID=@id AND UserID=@uid",
    [
      ["id", sql.BigInt, id],
      ["uid", sql.BigInt, uid],
    ]
  );
}

function markAll(uid) {
  return query("UPDATE dbo.Notifications SET IsRead=1 WHERE UserID=@uid AND IsRead=0", [["uid", sql.BigInt, uid]]);
}

function remove(uid, id) {
  return query(
    "DELETE dbo.Notifications WHERE NotificationID=@id AND UserID=@uid",
    [
      ["id", sql.BigInt, id],
      ["uid", sql.BigInt, uid],
    ]
  );
}

function insert(executor, userId, title, message, type, entityType, entityId) {
  return query(
    `INSERT dbo.Notifications(UserID,Title,Message,NotificationType,RelatedEntityType,RelatedEntityID)
     SELECT @uid,@title,@message,@type,@etype,@eid
     WHERE EXISTS (SELECT 1 FROM dbo.Users WHERE UserID=@uid AND NotificationsEnabled=1)
       AND NOT EXISTS (
         SELECT 1 FROM dbo.Notifications
         WHERE UserID=@uid AND NotificationType=@type AND IsRead=0
           AND ((@etype IS NULL AND RelatedEntityType IS NULL) OR RelatedEntityType=@etype)
           AND ((@eid IS NULL AND RelatedEntityID IS NULL) OR RelatedEntityID=@eid)
       )`,
    [
      ["uid", sql.BigInt, userId],
      ["title", sql.NVarChar(150), title],
      ["message", sql.NVarChar(1000), message],
      ["type", sql.VarChar(40), type],
      ["etype", sql.VarChar(30), entityType],
      ["eid", sql.BigInt, entityId],
    ],
    executor
  );
}

module.exports = { list, markRead, markAll, remove, insert };
