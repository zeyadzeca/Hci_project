/*
    Budget Tracking Website - SQL Server Database
    Target: SQL Server 2019+ (also compatible with SQL Server 2022)
    Backend: Node.js + Express
    Default currency: EGP

    Run this script in SQL Server Management Studio (SSMS) or Azure Data Studio.
    It creates a database named BudgetTrackerDB.

    Design notes:
    - Monetary values use DECIMAL(19,2), never FLOAT/REAL.
    - Financial records are retained; avoid cascading deletes.
    - Every user-owned record carries UserID.
    - API/service layer must verify ownership and category type.
    - Recurring schedules are separate from generated transactions.
    - Goal saved totals are calculated from GoalContributions.
*/

USE master;
GO

IF DB_ID(N'BudgetTrackerDB') IS NULL
BEGIN
    CREATE DATABASE BudgetTrackerDB;
END;
GO

USE BudgetTrackerDB;
GO

/* =========================================================
   1. USERS
   ========================================================= */
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users
    (
        UserID              BIGINT IDENTITY(1,1) NOT NULL,
        FullName            NVARCHAR(100) NOT NULL,
        Email               NVARCHAR(254) NOT NULL,
        NormalizedEmail     AS LOWER(LTRIM(RTRIM(Email))) PERSISTED,
        PasswordHash        NVARCHAR(255) NOT NULL,
        CurrencyCode        CHAR(3) NOT NULL CONSTRAINT DF_Users_Currency DEFAULT ('EGP'),
        Theme               VARCHAR(20) NOT NULL CONSTRAINT DF_Users_Theme DEFAULT ('light'),
        LanguageCode        VARCHAR(10) NOT NULL CONSTRAINT DF_Users_Language DEFAULT ('en'),
        NotificationsEnabled BIT NOT NULL CONSTRAINT DF_Users_Notifications DEFAULT (1),
        IsActive            BIT NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT (1),
        CreatedAt           DATETIME2(0) NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt           DATETIME2(0) NOT NULL CONSTRAINT DF_Users_UpdatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_Users PRIMARY KEY CLUSTERED (UserID),
        CONSTRAINT CK_Users_FullName CHECK (LEN(LTRIM(RTRIM(FullName))) > 0),
        CONSTRAINT CK_Users_Email CHECK (Email LIKE '%_@_%._%'),
        CONSTRAINT CK_Users_Currency CHECK (CurrencyCode LIKE '[A-Z][A-Z][A-Z]'),
        CONSTRAINT CK_Users_Theme CHECK (Theme IN ('light', 'dark', 'system'))
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Users_NormalizedEmail' AND object_id = OBJECT_ID(N'dbo.Users'))
    CREATE UNIQUE INDEX UX_Users_NormalizedEmail ON dbo.Users(NormalizedEmail);
GO

/* =========================================================
   2. CATEGORIES
   UserID NULL means a system-wide category.
   CategoryType is INCOME or EXPENSE.
   ========================================================= */
IF OBJECT_ID(N'dbo.Categories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Categories
    (
        CategoryID     BIGINT IDENTITY(1,1) NOT NULL,
        UserID         BIGINT NULL,
        CategoryName   NVARCHAR(80) NOT NULL,
        CategoryType   VARCHAR(10) NOT NULL,
        IconName       VARCHAR(50) NULL,
        ColorHex       CHAR(7) NULL,
        IsSystem       BIT NOT NULL CONSTRAINT DF_Categories_IsSystem DEFAULT (0),
        IsActive       BIT NOT NULL CONSTRAINT DF_Categories_IsActive DEFAULT (1),
        CreatedAt      DATETIME2(0) NOT NULL CONSTRAINT DF_Categories_CreatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_Categories PRIMARY KEY CLUSTERED (CategoryID),
        CONSTRAINT FK_Categories_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID),
        CONSTRAINT CK_Categories_Type CHECK (CategoryType IN ('INCOME', 'EXPENSE')),
        CONSTRAINT CK_Categories_SystemOwner CHECK
            ((IsSystem = 1 AND UserID IS NULL) OR (IsSystem = 0 AND UserID IS NOT NULL)),
        CONSTRAINT CK_Categories_Name CHECK (LEN(LTRIM(RTRIM(CategoryName))) > 0),
        CONSTRAINT CK_Categories_Color CHECK (ColorHex IS NULL OR ColorHex LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]')
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Categories_System_Name_Type' AND object_id = OBJECT_ID(N'dbo.Categories'))
BEGIN
    CREATE UNIQUE INDEX UX_Categories_System_Name_Type
    ON dbo.Categories(CategoryType, CategoryName)
    WHERE UserID IS NULL;
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Categories_User_Name_Type' AND object_id = OBJECT_ID(N'dbo.Categories'))
BEGIN
    CREATE UNIQUE INDEX UX_Categories_User_Name_Type
    ON dbo.Categories(UserID, CategoryType, CategoryName)
    WHERE UserID IS NOT NULL;
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Categories_User_Type_Active' AND object_id = OBJECT_ID(N'dbo.Categories'))
BEGIN
    CREATE INDEX IX_Categories_User_Type_Active
    ON dbo.Categories(UserID, CategoryType, IsActive);
END;
GO

/* =========================================================
   3. BUDGETS
   One category budget per user per month/year.
   Spent amount is calculated from Expenses, not stored.
   ========================================================= */
IF OBJECT_ID(N'dbo.Budgets', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Budgets
    (
        BudgetID       BIGINT IDENTITY(1,1) NOT NULL,
        UserID         BIGINT NOT NULL,
        CategoryID     BIGINT NOT NULL,
        BudgetAmount   DECIMAL(19,2) NOT NULL,
        BudgetMonth    TINYINT NOT NULL,
        BudgetYear     SMALLINT NOT NULL,
        CreatedAt      DATETIME2(0) NOT NULL CONSTRAINT DF_Budgets_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt      DATETIME2(0) NOT NULL CONSTRAINT DF_Budgets_UpdatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_Budgets PRIMARY KEY CLUSTERED (BudgetID),
        CONSTRAINT FK_Budgets_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID),
        CONSTRAINT FK_Budgets_Categories FOREIGN KEY (CategoryID) REFERENCES dbo.Categories(CategoryID),
        CONSTRAINT UQ_Budgets_User_Category_Period UNIQUE (UserID, CategoryID, BudgetYear, BudgetMonth),
        CONSTRAINT CK_Budgets_Amount CHECK (BudgetAmount > 0),
        CONSTRAINT CK_Budgets_Month CHECK (BudgetMonth BETWEEN 1 AND 12),
        CONSTRAINT CK_Budgets_Year CHECK (BudgetYear BETWEEN 2000 AND 2100)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Budgets_User_Period' AND object_id = OBJECT_ID(N'dbo.Budgets'))
BEGIN
    CREATE INDEX IX_Budgets_User_Period
    ON dbo.Budgets(UserID, BudgetYear, BudgetMonth);
END;
GO

/* =========================================================
   4. RECURRING EXPENSE SCHEDULES
   A schedule is not itself an expense transaction.
   A background worker creates actual Expenses rows.
   ========================================================= */
IF OBJECT_ID(N'dbo.RecurringExpenses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RecurringExpenses
    (
        RecurringExpenseID BIGINT IDENTITY(1,1) NOT NULL,
        UserID             BIGINT NOT NULL,
        CategoryID         BIGINT NOT NULL,
        Title              NVARCHAR(150) NOT NULL,
        Amount             DECIMAL(19,2) NOT NULL,
        Frequency          VARCHAR(10) NOT NULL,
        IntervalValue      INT NOT NULL CONSTRAINT DF_RecurringExpenses_Interval DEFAULT (1),
        StartDate          DATE NOT NULL,
        EndDate            DATE NULL,
        NextOccurrence     DATE NOT NULL,
        IsActive           BIT NOT NULL CONSTRAINT DF_RecurringExpenses_IsActive DEFAULT (1),
        CreatedAt          DATETIME2(0) NOT NULL CONSTRAINT DF_RecurringExpenses_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt          DATETIME2(0) NOT NULL CONSTRAINT DF_RecurringExpenses_UpdatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_RecurringExpenses PRIMARY KEY CLUSTERED (RecurringExpenseID),
        CONSTRAINT UQ_RecurringExpenses_ID_User UNIQUE (RecurringExpenseID, UserID),
        CONSTRAINT FK_RecurringExpenses_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID),
        CONSTRAINT FK_RecurringExpenses_Categories FOREIGN KEY (CategoryID) REFERENCES dbo.Categories(CategoryID),
        CONSTRAINT CK_RecurringExpenses_Amount CHECK (Amount > 0),
        CONSTRAINT CK_RecurringExpenses_Frequency CHECK (Frequency IN ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY')),
        CONSTRAINT CK_RecurringExpenses_Interval CHECK (IntervalValue >= 1),
        CONSTRAINT CK_RecurringExpenses_Dates CHECK (EndDate IS NULL OR EndDate >= StartDate),
        CONSTRAINT CK_RecurringExpenses_Title CHECK (LEN(LTRIM(RTRIM(Title))) > 0)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_RecurringExpenses_Due' AND object_id = OBJECT_ID(N'dbo.RecurringExpenses'))
BEGIN
    CREATE INDEX IX_RecurringExpenses_Due
    ON dbo.RecurringExpenses(IsActive, NextOccurrence)
    INCLUDE (UserID, CategoryID, Amount, Frequency, IntervalValue, EndDate);
END;
GO

/* =========================================================
   5. EXPENSES
   RecurringExpenseID is NULL for manually entered expenses.
   ========================================================= */
IF OBJECT_ID(N'dbo.Expenses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Expenses
    (
        ExpenseID          BIGINT IDENTITY(1,1) NOT NULL,
        UserID             BIGINT NOT NULL,
        CategoryID         BIGINT NOT NULL,
        RecurringExpenseID BIGINT NULL,
        Title              NVARCHAR(150) NOT NULL,
        Amount             DECIMAL(19,2) NOT NULL,
        ExpenseDate        DATE NOT NULL,
        Notes              NVARCHAR(1000) NULL,
        CreatedAt          DATETIME2(0) NOT NULL CONSTRAINT DF_Expenses_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt          DATETIME2(0) NOT NULL CONSTRAINT DF_Expenses_UpdatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_Expenses PRIMARY KEY CLUSTERED (ExpenseID),
        CONSTRAINT FK_Expenses_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID),
        CONSTRAINT FK_Expenses_Categories FOREIGN KEY (CategoryID) REFERENCES dbo.Categories(CategoryID),
        CONSTRAINT FK_Expenses_Recurring_User FOREIGN KEY (RecurringExpenseID, UserID)
            REFERENCES dbo.RecurringExpenses(RecurringExpenseID, UserID),
        CONSTRAINT CK_Expenses_Amount CHECK (Amount > 0),
        CONSTRAINT CK_Expenses_Title CHECK (LEN(LTRIM(RTRIM(Title))) > 0)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Expenses_User_Date' AND object_id = OBJECT_ID(N'dbo.Expenses'))
BEGIN
    CREATE INDEX IX_Expenses_User_Date
    ON dbo.Expenses(UserID, ExpenseDate DESC)
    INCLUDE (CategoryID, Amount, Title);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Expenses_User_Category_Date' AND object_id = OBJECT_ID(N'dbo.Expenses'))
BEGIN
    CREATE INDEX IX_Expenses_User_Category_Date
    ON dbo.Expenses(UserID, CategoryID, ExpenseDate DESC)
    INCLUDE (Amount);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Expenses_Recurring_Occurrence' AND object_id = OBJECT_ID(N'dbo.Expenses'))
BEGIN
    CREATE UNIQUE INDEX UX_Expenses_Recurring_Occurrence
    ON dbo.Expenses(RecurringExpenseID, ExpenseDate)
    WHERE RecurringExpenseID IS NOT NULL;
END;
GO

/* =========================================================
   6. RECURRING INCOME SCHEDULES
   ========================================================= */
IF OBJECT_ID(N'dbo.RecurringIncome', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RecurringIncome
    (
        RecurringIncomeID BIGINT IDENTITY(1,1) NOT NULL,
        UserID            BIGINT NOT NULL,
        CategoryID        BIGINT NOT NULL,
        Title             NVARCHAR(150) NOT NULL,
        Amount            DECIMAL(19,2) NOT NULL,
        Frequency         VARCHAR(10) NOT NULL,
        IntervalValue     INT NOT NULL CONSTRAINT DF_RecurringIncome_Interval DEFAULT (1),
        StartDate         DATE NOT NULL,
        EndDate           DATE NULL,
        NextOccurrence    DATE NOT NULL,
        IsActive          BIT NOT NULL CONSTRAINT DF_RecurringIncome_IsActive DEFAULT (1),
        CreatedAt         DATETIME2(0) NOT NULL CONSTRAINT DF_RecurringIncome_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt         DATETIME2(0) NOT NULL CONSTRAINT DF_RecurringIncome_UpdatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_RecurringIncome PRIMARY KEY CLUSTERED (RecurringIncomeID),
        CONSTRAINT UQ_RecurringIncome_ID_User UNIQUE (RecurringIncomeID, UserID),
        CONSTRAINT FK_RecurringIncome_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID),
        CONSTRAINT FK_RecurringIncome_Categories FOREIGN KEY (CategoryID) REFERENCES dbo.Categories(CategoryID),
        CONSTRAINT CK_RecurringIncome_Amount CHECK (Amount > 0),
        CONSTRAINT CK_RecurringIncome_Frequency CHECK (Frequency IN ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY')),
        CONSTRAINT CK_RecurringIncome_Interval CHECK (IntervalValue >= 1),
        CONSTRAINT CK_RecurringIncome_Dates CHECK (EndDate IS NULL OR EndDate >= StartDate),
        CONSTRAINT CK_RecurringIncome_Title CHECK (LEN(LTRIM(RTRIM(Title))) > 0)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_RecurringIncome_Due' AND object_id = OBJECT_ID(N'dbo.RecurringIncome'))
BEGIN
    CREATE INDEX IX_RecurringIncome_Due
    ON dbo.RecurringIncome(IsActive, NextOccurrence)
    INCLUDE (UserID, CategoryID, Amount, Frequency, IntervalValue, EndDate);
END;
GO

/* =========================================================
   7. INCOME
   ========================================================= */
IF OBJECT_ID(N'dbo.Income', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Income
    (
        IncomeID          BIGINT IDENTITY(1,1) NOT NULL,
        UserID            BIGINT NOT NULL,
        CategoryID        BIGINT NOT NULL,
        RecurringIncomeID BIGINT NULL,
        Title             NVARCHAR(150) NOT NULL,
        Amount            DECIMAL(19,2) NOT NULL,
        IncomeDate        DATE NOT NULL,
        Notes             NVARCHAR(1000) NULL,
        CreatedAt         DATETIME2(0) NOT NULL CONSTRAINT DF_Income_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt         DATETIME2(0) NOT NULL CONSTRAINT DF_Income_UpdatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_Income PRIMARY KEY CLUSTERED (IncomeID),
        CONSTRAINT FK_Income_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID),
        CONSTRAINT FK_Income_Categories FOREIGN KEY (CategoryID) REFERENCES dbo.Categories(CategoryID),
        CONSTRAINT FK_Income_Recurring_User FOREIGN KEY (RecurringIncomeID, UserID)
            REFERENCES dbo.RecurringIncome(RecurringIncomeID, UserID),
        CONSTRAINT CK_Income_Amount CHECK (Amount > 0),
        CONSTRAINT CK_Income_Title CHECK (LEN(LTRIM(RTRIM(Title))) > 0)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Income_User_Date' AND object_id = OBJECT_ID(N'dbo.Income'))
BEGIN
    CREATE INDEX IX_Income_User_Date
    ON dbo.Income(UserID, IncomeDate DESC)
    INCLUDE (CategoryID, Amount, Title);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Income_User_Category_Date' AND object_id = OBJECT_ID(N'dbo.Income'))
BEGIN
    CREATE INDEX IX_Income_User_Category_Date
    ON dbo.Income(UserID, CategoryID, IncomeDate DESC)
    INCLUDE (Amount);
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Income_Recurring_Occurrence' AND object_id = OBJECT_ID(N'dbo.Income'))
BEGIN
    CREATE UNIQUE INDEX UX_Income_Recurring_Occurrence
    ON dbo.Income(RecurringIncomeID, IncomeDate)
    WHERE RecurringIncomeID IS NOT NULL;
END;
GO

/* =========================================================
   8. GOALS
   SavedAmount is intentionally NOT stored.
   It is calculated from GoalContributions.
   ========================================================= */
IF OBJECT_ID(N'dbo.Goals', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Goals
    (
        GoalID       BIGINT IDENTITY(1,1) NOT NULL,
        UserID       BIGINT NOT NULL,
        Title        NVARCHAR(150) NOT NULL,
        Description  NVARCHAR(1000) NULL,
        TargetAmount DECIMAL(19,2) NOT NULL,
        Deadline     DATE NULL,
        GoalStatus   VARCHAR(12) NOT NULL CONSTRAINT DF_Goals_Status DEFAULT ('ACTIVE'),
        CreatedAt    DATETIME2(0) NOT NULL CONSTRAINT DF_Goals_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedAt    DATETIME2(0) NOT NULL CONSTRAINT DF_Goals_UpdatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_Goals PRIMARY KEY CLUSTERED (GoalID),
        CONSTRAINT UQ_Goals_ID_User UNIQUE (GoalID, UserID),
        CONSTRAINT FK_Goals_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID),
        CONSTRAINT CK_Goals_Target CHECK (TargetAmount > 0),
        CONSTRAINT CK_Goals_Status CHECK (GoalStatus IN ('ACTIVE', 'COMPLETED', 'PAUSED')),
        CONSTRAINT CK_Goals_Title CHECK (LEN(LTRIM(RTRIM(Title))) > 0)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Goals_User_Status' AND object_id = OBJECT_ID(N'dbo.Goals'))
BEGIN
    CREATE INDEX IX_Goals_User_Status
    ON dbo.Goals(UserID, GoalStatus, Deadline);
END;
GO

/* =========================================================
   9. GOAL CONTRIBUTIONS
   Composite FK ensures contribution user matches goal owner.
   ========================================================= */
IF OBJECT_ID(N'dbo.GoalContributions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.GoalContributions
    (
        ContributionID   BIGINT IDENTITY(1,1) NOT NULL,
        GoalID           BIGINT NOT NULL,
        UserID           BIGINT NOT NULL,
        Amount           DECIMAL(19,2) NOT NULL,
        ContributionDate DATE NOT NULL,
        Notes            NVARCHAR(500) NULL,
        CreatedAt        DATETIME2(0) NOT NULL CONSTRAINT DF_GoalContributions_CreatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_GoalContributions PRIMARY KEY CLUSTERED (ContributionID),
        CONSTRAINT FK_GoalContributions_Goal_User FOREIGN KEY (GoalID, UserID)
            REFERENCES dbo.Goals(GoalID, UserID),
        CONSTRAINT CK_GoalContributions_Amount CHECK (Amount > 0)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_GoalContributions_User_Goal_Date' AND object_id = OBJECT_ID(N'dbo.GoalContributions'))
BEGIN
    CREATE INDEX IX_GoalContributions_User_Goal_Date
    ON dbo.GoalContributions(UserID, GoalID, ContributionDate);
END;
GO

/* =========================================================
   10. NOTIFICATIONS
   ========================================================= */
IF OBJECT_ID(N'dbo.Notifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Notifications
    (
        NotificationID BIGINT IDENTITY(1,1) NOT NULL,
        UserID         BIGINT NOT NULL,
        Title          NVARCHAR(150) NOT NULL,
        Message        NVARCHAR(1000) NOT NULL,
        NotificationType VARCHAR(40) NOT NULL,
        RelatedEntityType VARCHAR(30) NULL,
        RelatedEntityID BIGINT NULL,
        IsRead         BIT NOT NULL CONSTRAINT DF_Notifications_IsRead DEFAULT (0),
        CreatedAt      DATETIME2(0) NOT NULL CONSTRAINT DF_Notifications_CreatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_Notifications PRIMARY KEY CLUSTERED (NotificationID),
        CONSTRAINT FK_Notifications_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID),
        CONSTRAINT CK_Notifications_Type CHECK
            (NotificationType IN ('BUDGET_WARNING', 'BUDGET_EXCEEDED', 'GOAL_ACHIEVED', 'GOAL_REMINDER', 'RECURRING_TRANSACTION', 'GENERAL'))
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Notifications_User_Read_Created' AND object_id = OBJECT_ID(N'dbo.Notifications'))
BEGIN
    CREATE INDEX IX_Notifications_User_Read_Created
    ON dbo.Notifications(UserID, IsRead, CreatedAt DESC);
END;
GO

/* =========================================================
   11. ACTIVITY LOG (optional but useful)
   ========================================================= */
IF OBJECT_ID(N'dbo.ActivityLogs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ActivityLogs
    (
        ActivityID   BIGINT IDENTITY(1,1) NOT NULL,
        UserID       BIGINT NOT NULL,
        Action       VARCHAR(60) NOT NULL,
        Description  NVARCHAR(1000) NULL,
        EntityType   VARCHAR(40) NULL,
        EntityID     BIGINT NULL,
        CreatedAt    DATETIME2(0) NOT NULL CONSTRAINT DF_ActivityLogs_CreatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_ActivityLogs PRIMARY KEY CLUSTERED (ActivityID),
        CONSTRAINT FK_ActivityLogs_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ActivityLogs_User_Created' AND object_id = OBJECT_ID(N'dbo.ActivityLogs'))
BEGIN
    CREATE INDEX IX_ActivityLogs_User_Created
    ON dbo.ActivityLogs(UserID, CreatedAt DESC);
END;
GO

/* =========================================================
   12. SEED DEFAULT SYSTEM CATEGORIES
   Safe to run more than once.
   ========================================================= */
;WITH DefaultCategories AS
(
    SELECT *
    FROM (VALUES
        (N'Food',             'EXPENSE', 'utensils',       '#F59E0B'),
        (N'Transportation',   'EXPENSE', 'car',            '#3B82F6'),
        (N'Shopping',         'EXPENSE', 'shopping-bag',   '#EC4899'),
        (N'Housing',          'EXPENSE', 'house',          '#8B5CF6'),
        (N'Healthcare',       'EXPENSE', 'heart-pulse',    '#EF4444'),
        (N'Entertainment',    'EXPENSE', 'film',           '#06B6D4'),
        (N'Education',        'EXPENSE', 'graduation-cap', '#14B8A6'),
        (N'Bills',            'EXPENSE', 'receipt',        '#64748B'),
        (N'Other Expense',    'EXPENSE', 'circle-help',    '#6B7280'),
        (N'Salary',           'INCOME',  'briefcase',       '#16A34A'),
        (N'Freelance',        'INCOME',  'laptop',          '#0D9488'),
        (N'Business',         'INCOME',  'building',        '#2563EB'),
        (N'Investments',      'INCOME',  'chart-no-axes-combined', '#7C3AED'),
        (N'Gifts',            'INCOME',  'gift',            '#DB2777'),
        (N'Other Income',     'INCOME',  'circle-plus',     '#6B7280')
    ) AS V(CategoryName, CategoryType, IconName, ColorHex)
)
INSERT INTO dbo.Categories (UserID, CategoryName, CategoryType, IconName, ColorHex, IsSystem, IsActive)
SELECT NULL, D.CategoryName, D.CategoryType, D.IconName, D.ColorHex, 1, 1
FROM DefaultCategories D
WHERE NOT EXISTS
(
    SELECT 1
    FROM dbo.Categories C
    WHERE C.UserID IS NULL
      AND C.CategoryType = D.CategoryType
      AND C.CategoryName = D.CategoryName
);
GO

/* =========================================================
   13. REPORTING VIEW: GOAL PROGRESS
   ========================================================= */
CREATE OR ALTER VIEW dbo.vw_GoalProgress
AS
SELECT
    G.GoalID,
    G.UserID,
    G.Title,
    G.TargetAmount,
    CAST(COALESCE(SUM(GC.Amount), 0) AS DECIMAL(19,2)) AS SavedAmount,
    CAST(
        CASE
            WHEN G.TargetAmount = 0 THEN 0
            ELSE COALESCE(SUM(GC.Amount), 0) * 100.0 / G.TargetAmount
        END
        AS DECIMAL(7,2)
    ) AS ProgressPercentage,
    G.Deadline,
    G.GoalStatus
FROM dbo.Goals G
LEFT JOIN dbo.GoalContributions GC ON GC.GoalID = G.GoalID
GROUP BY G.GoalID, G.UserID, G.Title, G.TargetAmount, G.Deadline, G.GoalStatus;
GO

/* =========================================================
   14. QUICK VERIFICATION
   ========================================================= */
SELECT TABLE_SCHEMA, TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_TYPE = 'BASE TABLE'
ORDER BY TABLE_NAME;
GO

SELECT CategoryID, CategoryName, CategoryType, IconName, ColorHex
FROM dbo.Categories
WHERE UserID IS NULL
ORDER BY CategoryType, CategoryName;
GO
