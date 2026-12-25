USE BudgetTrackerDB;
GO

IF OBJECT_ID(N'dbo.PasswordResetTokens', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PasswordResetTokens
    (
        TokenID     BIGINT IDENTITY(1,1) NOT NULL,
        UserID      BIGINT NOT NULL,
        TokenHash   NVARCHAR(255) NOT NULL,
        ExpiresAt   DATETIME2(0) NOT NULL,
        UsedAt      DATETIME2(0) NULL,
        CreatedAt   DATETIME2(0) NOT NULL CONSTRAINT DF_PasswordResetTokens_CreatedAt DEFAULT (SYSUTCDATETIME()),

        CONSTRAINT PK_PasswordResetTokens PRIMARY KEY CLUSTERED (TokenID),
        CONSTRAINT FK_PasswordResetTokens_Users FOREIGN KEY (UserID) REFERENCES dbo.Users(UserID)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PasswordResetTokens_User' AND object_id = OBJECT_ID(N'dbo.PasswordResetTokens'))
    CREATE INDEX IX_PasswordResetTokens_User ON dbo.PasswordResetTokens(UserID, ExpiresAt);
GO

IF OBJECT_ID(N'dbo.RecurringJobRuns', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RecurringJobRuns
    (
        RunID          BIGINT IDENTITY(1,1) NOT NULL,
        JobName        VARCHAR(60) NOT NULL,
        StartedAt      DATETIME2(0) NOT NULL CONSTRAINT DF_RecurringJobRuns_StartedAt DEFAULT (SYSUTCDATETIME()),
        FinishedAt     DATETIME2(0) NULL,
        Status         VARCHAR(20) NOT NULL CONSTRAINT DF_RecurringJobRuns_Status DEFAULT ('RUNNING'),
        GeneratedCount INT NOT NULL CONSTRAINT DF_RecurringJobRuns_Generated DEFAULT (0),
        ErrorMessage   NVARCHAR(1000) NULL,

        CONSTRAINT PK_RecurringJobRuns PRIMARY KEY CLUSTERED (RunID),
        CONSTRAINT CK_RecurringJobRuns_Status CHECK (Status IN ('RUNNING', 'SUCCESS', 'FAILED'))
    );
END;
GO
