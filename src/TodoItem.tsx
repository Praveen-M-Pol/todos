import { useState } from 'react';
import type { Todo } from './types';
import { dueLabel, dueState } from './dates';
import { CalendarIcon, CheckIcon, PencilIcon, TrashIcon } from './icons';

interface TodoItemProps {
  todo: Todo;
  /** View-only: no ticking, editing or deleting. */
  readOnly?: boolean;
  onUpdate: (id: string, changes: Partial<Omit<Todo, 'id'>>) => void;
  onDelete: (id: string) => void;
}

export default function TodoItem({ todo, readOnly = false, onUpdate, onDelete }: TodoItemProps) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(todo.title);
  const [draftDue, setDraftDue] = useState(todo.dueDate ?? '');

  function startEditing() {
    if (readOnly) return;
    setDraftTitle(todo.title);
    setDraftDue(todo.dueDate ?? '');
    setEditing(true);
  }

  function save() {
    const title = draftTitle.trim();
    if (!title) return; // keep editing until there's a title
    const dueDate = draftDue || undefined;
    if (title !== todo.title || dueDate !== todo.dueDate) {
      onUpdate(todo.id, { title, dueDate });
    }
    setEditing(false);
  }

  const state = todo.dueDate ? dueState(todo.dueDate) : null;

  if (editing) {
    return (
      <li className="item editing">
        <form
          className="edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
        >
          <input
            className="field"
            autoFocus
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            aria-label="Todo title"
          />
          <input
            className="field date"
            type="date"
            value={draftDue}
            onChange={(e) => setDraftDue(e.target.value)}
            aria-label="Due date"
          />
          {draftDue && (
            <button type="button" className="ghost small" onClick={() => setDraftDue('')}>
              No date
            </button>
          )}
          <button type="submit" className="btn small" disabled={!draftTitle.trim()}>
            Save
          </button>
          <button type="button" className="ghost small" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className={`item ${todo.completed ? 'done' : ''} ${state && !todo.completed ? `due-${state}` : ''}`}>
      <button
        className={`check ${todo.completed ? 'checked' : ''}`}
        onClick={() => onUpdate(todo.id, { completed: !todo.completed })}
        aria-label={todo.completed ? 'Mark as not done' : 'Mark as done'}
        aria-pressed={todo.completed}
        disabled={readOnly}
      >
        <CheckIcon />
      </button>

      <div className="content" onDoubleClick={startEditing}>
        <span className="title">{todo.title}</span>
        {todo.dueDate && (
          <span className={`badge ${todo.completed ? 'muted' : state}`}>
            <CalendarIcon />
            {dueLabel(todo.dueDate)}
          </span>
        )}
      </div>

      {!readOnly && (
        <div className="actions">
          <button className="icon-btn" onClick={startEditing} aria-label="Edit" title="Edit">
            <PencilIcon />
          </button>
          <button
            className="icon-btn danger"
            onClick={() => onDelete(todo.id)}
            aria-label="Delete"
            title="Delete"
          >
            <TrashIcon />
          </button>
        </div>
      )}
    </li>
  );
}
