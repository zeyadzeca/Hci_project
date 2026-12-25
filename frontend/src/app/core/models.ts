export interface User {
  id?: number;
  name: string;
  email: string;
  currency?: string;
  theme?: string;
  language?: string;
  notificationsEnabled?: boolean | number;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface RecordItem {
  id: number;
  name: string;
  category: string;
  amount: number;
  date: string;
  note?: string;
  recurring?: boolean;
}

export interface RecurringSchedule {
  id: number;
  kind: 'expenses' | 'income';
  name: string;
  category: string;
  amount: number;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  startDate: string;
  endDate?: string;
  nextOccurrence: string;
  active: boolean;
}

export interface Budget {
  id: number;
  category: string;
  limit: number;
  spent: number;
  remaining?: number;
  utilization?: number;
  warning?: boolean;
  month?: number;
  year?: number;
}

export interface Goal {
  id: number;
  name: string;
  target: number;
  saved: number;
  deadline: string;
  status?: string;
  progress?: number;
  description?: string;
}

export interface Category {
  id: number;
  name: string;
  type: 'INCOME' | 'EXPENSE';
}

export interface NotificationItem {
  id: number;
  title: string;
  text: string;
  type?: string;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardSummary {
  monthlyIncome: number;
  monthlyExpenses: number;
  netSavings: number;
  totalBalance: number;
  period: { month: number; year: number };
}
