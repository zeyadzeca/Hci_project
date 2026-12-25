/*
  FINORA demo seed — BudgetTrackerDB
  Safe to run more than once. Inserts only missing demo rows.
  Does not create users, passwords, or overwrite existing rows.

  1. Apply database/BudgetTrackerDB_SQLServer.sql
  2. Apply database/migrations/001_password_reset_and_job_runs.sql
  3. From backend/: node --env-file=.env scripts/create-demo-user.js
     Account: demo@finora.local / DemoPass123! (or DEMO_PASSWORD)
  4. Run this script in SSMS against BudgetTrackerDB.
*/
USE BudgetTrackerDB;
GO
SET XACT_ABORT ON;
SET NOCOUNT ON;
BEGIN TRY
  BEGIN TRAN;

  DECLARE @uid BIGINT = (SELECT UserID FROM dbo.Users WHERE NormalizedEmail = N'demo@finora.local' AND IsActive = 1);
  IF @uid IS NULL
    THROW 51000, 'Register demo@finora.local first with backend/scripts/create-demo-user.js. This script does not insert passwords.', 1;

  DECLARE @salary BIGINT = (SELECT TOP 1 CategoryID FROM dbo.Categories WHERE UserID IS NULL AND CategoryName = N'Salary' AND CategoryType = 'INCOME');
  DECLARE @freelance BIGINT = (SELECT TOP 1 CategoryID FROM dbo.Categories WHERE UserID IS NULL AND CategoryName = N'Freelance' AND CategoryType = 'INCOME');
  DECLARE @food BIGINT = (SELECT TOP 1 CategoryID FROM dbo.Categories WHERE UserID IS NULL AND CategoryName = N'Food' AND CategoryType = 'EXPENSE');
  DECLARE @transport BIGINT = (SELECT TOP 1 CategoryID FROM dbo.Categories WHERE UserID IS NULL AND CategoryName = N'Transportation' AND CategoryType = 'EXPENSE');
  DECLARE @housing BIGINT = (SELECT TOP 1 CategoryID FROM dbo.Categories WHERE UserID IS NULL AND CategoryName = N'Housing' AND CategoryType = 'EXPENSE');
  DECLARE @fun BIGINT = (SELECT TOP 1 CategoryID FROM dbo.Categories WHERE UserID IS NULL AND CategoryName = N'Entertainment' AND CategoryType = 'EXPENSE');
  DECLARE @bills BIGINT = (SELECT TOP 1 CategoryID FROM dbo.Categories WHERE UserID IS NULL AND CategoryName = N'Bills' AND CategoryType = 'EXPENSE');
  IF @salary IS NULL OR @food IS NULL OR @housing IS NULL
    THROW 51001, 'System categories are missing. Run BudgetTrackerDB_SQLServer.sql first.', 1;

  INSERT dbo.Income (UserID, CategoryID, Title, Amount, IncomeDate, Notes)
  SELECT @uid, v.CategoryID, v.Title, v.Amount, v.IncomeDate, v.Notes
  FROM (VALUES
    (@salary, N'Demo: Monthly salary', CAST(28500.00 AS DECIMAL(19,2)), CAST('2026-09-01' AS DATE), N'September payroll'),
    (@salary, N'Demo: Monthly salary', CAST(28500.00 AS DECIMAL(19,2)), CAST('2026-10-01' AS DATE), N'October payroll'),
    (@salary, N'Demo: Monthly salary', CAST(28500.00 AS DECIMAL(19,2)), CAST('2026-11-01' AS DATE), N'November payroll'),
    (@salary, N'Demo: Monthly salary', CAST(28500.00 AS DECIMAL(19,2)), CAST('2026-12-01' AS DATE), N'December payroll'),
    (@freelance, N'Demo: Design contract', CAST(6400.00 AS DECIMAL(19,2)), CAST('2026-10-18' AS DATE), N'Brand refresh'),
    (@freelance, N'Demo: Design contract', CAST(4200.00 AS DECIMAL(19,2)), CAST('2026-12-08' AS DATE), N'Landing page')
  ) v(CategoryID, Title, Amount, IncomeDate, Notes)
  WHERE NOT EXISTS (
    SELECT 1 FROM dbo.Income i WHERE i.UserID = @uid AND i.Title = v.Title AND i.IncomeDate = v.IncomeDate AND i.Amount = v.Amount
  );

  INSERT dbo.Expenses (UserID, CategoryID, Title, Amount, ExpenseDate, Notes)
  SELECT @uid, v.CategoryID, v.Title, v.Amount, v.ExpenseDate, v.Notes
  FROM (VALUES
    (@housing, N'Demo: Apartment rent', CAST(8000.00 AS DECIMAL(19,2)), CAST('2026-12-01' AS DATE), N'Zamalek rent'),
    (@housing, N'Demo: Apartment rent', CAST(8000.00 AS DECIMAL(19,2)), CAST('2026-11-01' AS DATE), N'Zamalek rent'),
    (@food, N'Demo: Groceries', CAST(4200.00 AS DECIMAL(19,2)), CAST('2026-12-06' AS DATE), N'Carrefour and market'),
    (@food, N'Demo: Groceries', CAST(3900.00 AS DECIMAL(19,2)), CAST('2026-11-07' AS DATE), N'Weekly shops'),
    (@transport, N'Demo: Metro and fuel', CAST(1800.00 AS DECIMAL(19,2)), CAST('2026-12-10' AS DATE), N'Above the transport budget'),
    (@transport, N'Demo: Metro and fuel', CAST(950.00 AS DECIMAL(19,2)), CAST('2026-11-12' AS DATE), N'Commuting'),
    (@fun, N'Demo: Cinema', CAST(450.00 AS DECIMAL(19,2)), CAST('2026-12-14' AS DATE), N'Under the entertainment budget'),
    (@bills, N'Demo: Electricity', CAST(620.00 AS DECIMAL(19,2)), CAST('2026-12-04' AS DATE), N'December bill'),
    (@bills, N'Demo: Internet', CAST(450.00 AS DECIMAL(19,2)), CAST('2026-11-03' AS DATE), N'Fiber')
  ) v(CategoryID, Title, Amount, ExpenseDate, Notes)
  WHERE NOT EXISTS (
    SELECT 1 FROM dbo.Expenses e WHERE e.UserID = @uid AND e.Title = v.Title AND e.ExpenseDate = v.ExpenseDate AND e.Amount = v.Amount
  );

  INSERT dbo.Budgets (UserID, CategoryID, BudgetAmount, BudgetMonth, BudgetYear)
  SELECT @uid, v.CategoryID, v.Amount, v.BudgetMonth, 2026
  FROM (VALUES
    (@food, CAST(5000.00 AS DECIMAL(19,2)), CAST(12 AS TINYINT)),
    (@housing, CAST(8000.00 AS DECIMAL(19,2)), CAST(12 AS TINYINT)),
    (@transport, CAST(1500.00 AS DECIMAL(19,2)), CAST(12 AS TINYINT)),
    (@fun, CAST(2000.00 AS DECIMAL(19,2)), CAST(12 AS TINYINT)),
    (@food, CAST(4500.00 AS DECIMAL(19,2)), CAST(11 AS TINYINT))
  ) v(CategoryID, Amount, BudgetMonth)
  WHERE NOT EXISTS (
    SELECT 1 FROM dbo.Budgets b
    WHERE b.UserID = @uid AND b.CategoryID = v.CategoryID AND b.BudgetMonth = v.BudgetMonth AND b.BudgetYear = 2026
  );

  INSERT dbo.Goals (UserID, Title, Description, TargetAmount, Deadline, GoalStatus)
  SELECT @uid, v.Title, v.Description, v.TargetAmount, v.Deadline, v.GoalStatus
  FROM (VALUES
    (N'Demo: Emergency fund', N'Six weeks of expenses', CAST(50000.00 AS DECIMAL(19,2)), CAST('2027-06-30' AS DATE), 'ACTIVE'),
    (N'Demo: New laptop', N'Replacement for work', CAST(25000.00 AS DECIMAL(19,2)), CAST('2026-11-30' AS DATE), 'COMPLETED')
  ) v(Title, Description, TargetAmount, Deadline, GoalStatus)
  WHERE NOT EXISTS (SELECT 1 FROM dbo.Goals g WHERE g.UserID = @uid AND g.Title = v.Title);

  INSERT dbo.GoalContributions (GoalID, UserID, Amount, ContributionDate, Notes)
  SELECT g.GoalID, @uid, v.Amount, v.ContributionDate, v.Notes
  FROM dbo.Goals g
  JOIN (VALUES
    (N'Demo: Emergency fund', CAST(8000.00 AS DECIMAL(19,2)), CAST('2026-10-15' AS DATE), N'October transfer'),
    (N'Demo: Emergency fund', CAST(7000.00 AS DECIMAL(19,2)), CAST('2026-12-02' AS DATE), N'December transfer'),
    (N'Demo: New laptop', CAST(15000.00 AS DECIMAL(19,2)), CAST('2026-09-20' AS DATE), N'First payment'),
    (N'Demo: New laptop', CAST(10000.00 AS DECIMAL(19,2)), CAST('2026-11-20' AS DATE), N'Final payment')
  ) v(Title, Amount, ContributionDate, Notes) ON v.Title = g.Title
  WHERE g.UserID = @uid
    AND NOT EXISTS (
      SELECT 1 FROM dbo.GoalContributions gc
      WHERE gc.GoalID = g.GoalID AND gc.UserID = @uid AND gc.ContributionDate = v.ContributionDate AND gc.Amount = v.Amount
    );

  INSERT dbo.RecurringIncome (UserID, CategoryID, Title, Amount, Frequency, StartDate, NextOccurrence)
  SELECT @uid, @salary, N'Demo: Salary schedule', CAST(28500.00 AS DECIMAL(19,2)), 'MONTHLY', '2026-09-01', '2027-01-01'
  WHERE NOT EXISTS (SELECT 1 FROM dbo.RecurringIncome r WHERE r.UserID = @uid AND r.Title = N'Demo: Salary schedule');

  INSERT dbo.RecurringExpenses (UserID, CategoryID, Title, Amount, Frequency, StartDate, NextOccurrence)
  SELECT @uid, @housing, N'Demo: Rent schedule', CAST(8000.00 AS DECIMAL(19,2)), 'MONTHLY', '2026-09-01', '2027-01-01'
  WHERE NOT EXISTS (SELECT 1 FROM dbo.RecurringExpenses r WHERE r.UserID = @uid AND r.Title = N'Demo: Rent schedule');

  INSERT dbo.Notifications (UserID, Title, Message, NotificationType, IsRead)
  SELECT @uid, v.Title, v.Message, v.NotificationType, v.IsRead
  FROM (VALUES
    (N'Demo: Housing budget reached', N'Housing is at the monthly limit.', 'BUDGET_EXCEEDED', CAST(0 AS BIT)),
    (N'Demo: Transport budget exceeded', N'Transportation is over the monthly limit.', 'BUDGET_EXCEEDED', CAST(0 AS BIT)),
    (N'Demo: Laptop goal funded', N'Demo: New laptop is fully funded.', 'GOAL_ACHIEVED', CAST(1 AS BIT))
  ) v(Title, Message, NotificationType, IsRead)
  WHERE NOT EXISTS (SELECT 1 FROM dbo.Notifications n WHERE n.UserID = @uid AND n.Title = v.Title);

  COMMIT;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK;
  THROW;
END CATCH;
GO
