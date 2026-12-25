const { sql, query } = require("./db");

function list(uid) {
  return query(
    `SELECT g.GoalID id, g.Title name, g.Description description, g.TargetAmount target,
            COALESCE((SELECT SUM(gc.Amount) FROM dbo.GoalContributions gc WHERE gc.GoalID=g.GoalID AND gc.UserID=g.UserID),0) saved,
            g.Deadline deadline, g.GoalStatus status
     FROM dbo.Goals g WHERE g.UserID=@uid
     ORDER BY CASE g.GoalStatus WHEN 'ACTIVE' THEN 0 WHEN 'PAUSED' THEN 1 ELSE 2 END, g.Deadline`,
    [["uid", sql.BigInt, uid]]
  );
}

function update(uid, id, row) {
  return query(
    `UPDATE dbo.Goals SET Title=@title,TargetAmount=@target,Deadline=@deadline,Description=@desc,GoalStatus=@status,UpdatedAt=SYSUTCDATETIME()
     WHERE GoalID=@id AND UserID=@uid`,
    [
      ["id", sql.BigInt, id],
      ["uid", sql.BigInt, uid],
      ["title", sql.NVarChar(120), row.title],
      ["target", sql.Decimal(19, 2), row.target],
      ["deadline", sql.Date, row.deadline],
      ["desc", sql.NVarChar(1000), row.description],
      ["status", sql.VarChar(12), row.status],
    ]
  );
}

function insert(uid, row) {
  return query(
    "INSERT dbo.Goals(UserID,Title,TargetAmount,Deadline,Description) OUTPUT INSERTED.GoalID id VALUES(@uid,@title,@target,@deadline,@desc)",
    [
      ["uid", sql.BigInt, uid],
      ["title", sql.NVarChar(120), row.title],
      ["target", sql.Decimal(19, 2), row.target],
      ["deadline", sql.Date, row.deadline],
      ["desc", sql.NVarChar(1000), row.description],
    ]
  );
}

function deleteContributions(uid, id, executor) {
  return query("DELETE dbo.GoalContributions WHERE GoalID=@id AND UserID=@uid", [
    ["id", sql.BigInt, id],
    ["uid", sql.BigInt, uid],
  ], executor);
}

function remove(uid, id, executor) {
  return query("DELETE dbo.Goals WHERE GoalID=@id AND UserID=@uid", [
    ["id", sql.BigInt, id],
    ["uid", sql.BigInt, uid],
  ], executor);
}

function lockActive(uid, id, executor) {
  return query(
    `SELECT GoalID, Title, TargetAmount,
            COALESCE((SELECT SUM(Amount) FROM dbo.GoalContributions WHERE GoalID=@id AND UserID=@uid),0) saved
     FROM dbo.Goals WITH (UPDLOCK,HOLDLOCK) WHERE GoalID=@id AND UserID=@uid AND GoalStatus='ACTIVE'`,
    [
      ["id", sql.BigInt, id],
      ["uid", sql.BigInt, uid],
    ],
    executor
  );
}

function insertContribution(uid, id, row, executor) {
  return query(
    "INSERT dbo.GoalContributions(GoalID,UserID,Amount,ContributionDate,Notes) VALUES(@id,@uid,@amount,@date,@notes)",
    [
      ["id", sql.BigInt, id],
      ["uid", sql.BigInt, uid],
      ["amount", sql.Decimal(19, 2), row.amount],
      ["date", sql.Date, row.date],
      ["notes", sql.NVarChar(500), row.notes],
    ],
    executor
  );
}

function complete(uid, id, executor) {
  return query(
    "UPDATE dbo.Goals SET GoalStatus='COMPLETED', UpdatedAt=SYSUTCDATETIME() WHERE GoalID=@id AND UserID=@uid",
    [
      ["id", sql.BigInt, id],
      ["uid", sql.BigInt, uid],
    ],
    executor
  );
}

function owner(uid, id) {
  return query("SELECT GoalID FROM dbo.Goals WHERE GoalID=@id AND UserID=@uid", [
    ["id", sql.BigInt, id],
    ["uid", sql.BigInt, uid],
  ]);
}

function contributions(uid, id, f) {
  const inputs = [
    ["id", sql.BigInt, id],
    ["uid", sql.BigInt, uid],
    ["gfrom", sql.Date, f?.from || null],
    ["gto", sql.Date, f?.to || null],
    ["gmonth", sql.TinyInt, f?.monthOnly ? f.month : null],
  ];
  return query(
    `SELECT ContributionID id, Amount amount, ContributionDate date, Notes note, CreatedAt createdAt
     FROM dbo.GoalContributions WHERE GoalID=@id AND UserID=@uid
       AND (@gfrom IS NULL OR ContributionDate >= @gfrom)
       AND (@gto IS NULL OR ContributionDate <= @gto)
       AND (@gmonth IS NULL OR MONTH(ContributionDate)=@gmonth)
     ORDER BY ContributionDate DESC, ContributionID DESC`,
    inputs
  );
}

module.exports = {
  list, update, insert, deleteContributions, remove, lockActive, insertContribution, complete, owner, contributions,
};
