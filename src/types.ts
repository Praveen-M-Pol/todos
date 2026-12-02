export interface Todo {
  id: string;
  title: string;
  completed: boolean;
  createdAt: string;
  /** Optional due date as a calendar day, "YYYY-MM-DD". */
  dueDate?: string;
}

export type Filter = 'all' | 'active' | 'overdue' | 'completed';

export type SortOrder = 'added' | 'due';
