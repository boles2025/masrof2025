export interface Category {
  id: string;
  name: string;
  limit: number;
  color: string;
}

export interface Expense {
  id: string;
  categoryId: string;
  amount: number;
  date: string; // ISO string YYYY-MM-DD
  dayName: string;
  notes: string;
  createdAt: number;
}

export interface BudgetSettings {
  totalBudget: number;
}

export interface FiscalPeriod {
  startDate: Date;
  endDate: Date;
  label: string;
}

// Colors for categories
export const CATEGORY_COLORS = [
  '#3b82f6', // Blue
  '#ef4444', // Red
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#84cc16', // Lime
  '#6366f1', // Indigo
  '#14b8a6', // Teal
  '#d946ef', // Fuchsia
];
