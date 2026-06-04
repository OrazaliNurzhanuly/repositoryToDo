import { useState, useEffect, useRef } from "react";
import "./App.css";

const STORAGE_KEY = "todo_tasks_v2";

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function parseDate(str) {
  if (!str) return null;
  const parts = str.split(".");
  if (parts.length !== 3) return null;
  const [dd, mm, yyyy] = parts;
  if (mm.length !== 2 || yyyy.length !== 4) return null;
  const d = new Date(`${yyyy}-${mm}-${dd}`);
  return isNaN(d.getTime()) ? null : d;
}

function parseTime(str) {
  if (!str) return null;
  const match = str.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = parseInt(match[1]);
  const m = parseInt(match[2]);
  if (h > 23 || m > 59) return null;
  return { h, m };
}

function getDeadlineLabel(dateStr, timeStr) {
  if (!dateStr) return null;
  const taskDate = parseDate(dateStr);
  if (!taskDate) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const taskDay = new Date(taskDate.getFullYear(), taskDate.getMonth(), taskDate.getDate());
  let deadlineMs = taskDay.getTime();
  if (timeStr) {
    const t = parseTime(timeStr);
    if (t) deadlineMs = new Date(taskDate.getFullYear(), taskDate.getMonth(), taskDate.getDate(), t.h, t.m).getTime();
  }
  if (deadlineMs < now.getTime()) return { label: "Просрочено", type: "overdue" };
  const diff = Math.round((taskDay - today) / 86400000);
  if (diff === 0) return { label: "Сегодня", type: "today" };
  if (diff === 1) return { label: "Завтра", type: "tomorrow" };
  if (diff === 2) return { label: "Послезавтра", type: "soon" };
  return { label: `Через ${diff} дн.`, type: "future" };
}

function highlight(text, words) {
  if (!words || words.length === 0) return text;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, i) =>
    regex.test(part) ? <mark key={i} className="hl">{part}</mark> : part
  );
}

function matchesSearch(task, query) {
  if (!query.trim()) return true;
  const words = query.trim().split(/\s+/).filter(Boolean).map((w) => w.toLowerCase());
  const texts = [
    task.title.toLowerCase(),
    ...(task.subtasks || []).map((s) => s.text.toLowerCase()),
    task.date || "",
    task.time || "",
  ];
  const combined = texts.join(" ");
  return words.every((w) => combined.includes(w));
}

function getSearchWords(query) {
  if (!query.trim()) return [];
  return query.trim().split(/\s+/).filter(Boolean);
}

export default function App() {
  const [tasks, setTasks] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  });

  const [tab, setTab] = useState("active");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editTask, setEditTask] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }, [tasks]);

  const activeTasks = tasks.filter((t) => !t.done);
  const doneTasks = tasks.filter((t) => t.done);
  const shownTasks = (tab === "active" ? activeTasks : doneTasks).filter((t) =>
    matchesSearch(t, search)
  );
  const words = getSearchWords(search);

  function saveTask(data) {
    if (editTask) {
      setTasks((prev) => prev.map((t) => (t.id === editTask.id ? { ...t, ...data } : t)));
    } else {
      setTasks((prev) => [...prev, { id: generateId(), done: false, subtasks: [], ...data }]);
    }
    setModalOpen(false);
    setEditTask(null);
  }

  function toggleDone(task) {
    if (!task.done) {
      const hasOpen = (task.subtasks || []).some((s) => !s.done);
      if (hasOpen) return;
    }
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t)));
  }

  function deleteTask(id) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setDeleteConfirm(null);
  }

  return (
    <div className="app">
      <div className="header">
        <h1>Список задач</h1>
        <button className="btn-primary" onClick={() => { setEditTask(null); setModalOpen(true); }}>
          + Новая задача
        </button>
      </div>

      <div className="controls">
        <div className="tabs">
          <button className={`tab ${tab === "active" ? "active" : ""}`} onClick={() => setTab("active")}>
            Активные ({activeTasks.length})
          </button>
          <button className={`tab ${tab === "done" ? "active" : ""}`} onClick={() => setTab("done")}>
            Выполненные ({doneTasks.length})
          </button>
        </div>
        <input
          className="search-input"
          placeholder="Поиск..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="task-list">
        {shownTasks.length === 0 && (
          <div className="empty">
            {search ? "Ничего не найдено" : tab === "active" ? "Нет активных задач" : "Нет выполненных задач"}
          </div>
        )}
        {shownTasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            words={words}
            onToggle={() => toggleDone(task)}
            onEdit={() => { setEditTask(task); setModalOpen(true); }}
            onDelete={() => setDeleteConfirm(task.id)}
          />
        ))}
      </div>

      {modalOpen && (
        <TaskModal
          task={editTask}
          onSave={saveTask}
          onClose={() => { setModalOpen(false); setEditTask(null); }}
        />
      )}
      {deleteConfirm && (
        <ConfirmModal
          onConfirm={() => deleteTask(deleteConfirm)}
          onCancel={() => setDeleteConfirm(null)}
        />
      )}
    </div>
  );
}

function TaskCard({ task, words, onToggle, onEdit, onDelete }) {
  const [expanded, setExpanded] = useState(false);
  const dl = getDeadlineLabel(task.date, task.time);
  const hasOpen = (task.subtasks || []).some((s) => !s.done);
  const cantComplete = !task.done && hasOpen;
  const doneCount = (task.subtasks || []).filter((s) => s.done).length;
  const totalCount = (task.subtasks || []).length;

  return (
    <div className={`task-card ${task.done ? "task-done" : ""}`}>
      <div className="task-top">
        <button
          className={`check ${task.done ? "checked" : ""} ${cantComplete ? "blocked" : ""}`}
          onClick={onToggle}
          title={cantComplete ? "Сначала завершите все подзадачи" : ""}
        >
          {task.done && "✓"}
        </button>

        <div className="task-body">
          <div className="task-title">
            {highlight(task.title, words)}
            {dl && <span className={`deadline-badge ${dl.type}`}>{dl.label}</span>}
          </div>

          {(task.date || task.time) && (
            <div className="task-meta">
              {task.date && <span className="meta-item">📅 {highlight(task.date, words)}</span>}
              {task.time && <span className="meta-item">⏰ {highlight(task.time, words)}</span>}
            </div>
          )}

          {totalCount > 0 && (
            <div className="subtask-row" onClick={() => setExpanded((e) => !e)}>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${(doneCount / totalCount) * 100}%` }} />
              </div>
              <span className="sub-count">{doneCount}/{totalCount} подзадач {expanded ? "▲" : "▼"}</span>
            </div>
          )}

          {expanded && (
            <div className="subtask-list">
              {task.subtasks.map((s) => (
                <div key={s.id} className={`subtask-item ${s.done ? "sub-done" : ""}`}>
                  {highlight(s.text, words)}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="task-actions">
          <button className="action-btn" onClick={onEdit}>Изменить</button>
          <button className="action-btn del" onClick={onDelete}>Удалить</button>
        </div>
      </div>
    </div>
  );
}

function TaskModal({ task, onSave, onClose }) {
  const [title, setTitle] = useState(task?.title || "");
  const [date, setDate] = useState(task?.date || "");
  const [time, setTime] = useState(task?.time || "");
  const [subtasks, setSubtasks] = useState(task?.subtasks?.map((s) => ({ ...s })) || []);
  const [errors, setErrors] = useState({});
  const titleRef = useRef();

  useEffect(() => { titleRef.current?.focus(); }, []);

  function addSubtask() {
    setSubtasks((prev) => [...prev, { id: Date.now().toString(), text: "", done: false }]);
  }
  function removeSubtask(id) { setSubtasks((prev) => prev.filter((s) => s.id !== id)); }
  function updateSubtask(id, text) { setSubtasks((prev) => prev.map((s) => s.id === id ? { ...s, text } : s)); }

  function validate() {
    const e = {};
    if (!title.trim()) e.title = "Название не может быть пустым";
    if (date) {
      const parsed = parseDate(date);
      if (!parsed) { e.date = "Формат: ДД.ММ.ГГГГ"; }
      else {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const taskDay = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
        if (taskDay < today) e.date = "Дата не может быть в прошлом";
      }
    }
    if (time) {
      if (!parseTime(time)) e.time = "Формат: ЧЧ:ММ";
      else if (date && !e.date) {
        const parsed = parseDate(date);
        const t = parseTime(time);
        const deadline = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), t.h, t.m);
        if (deadline <= new Date()) e.time = "Это время уже прошло";
      }
    }
    if (time && !date) e.date = "Укажите дату";
    if (subtasks.find((s) => !s.text.trim())) e.subtasks = "Подзадача не может быть пустой";
    return e;
  }

  function handleSave() {
    const e = validate();
    if (Object.keys(e).length > 0) { setErrors(e); return; }
    onSave({ title: title.trim(), date, time, subtasks });
  }

  return (
    <div className="modal-overlay" onClick={(ev) => { if (ev.target === ev.currentTarget) onClose(); }}>
      <div className="modal">
        <div className="modal-header">
          <h2>{task ? "Редактировать задачу" : "Новая задача"}</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label>Название *</label>
            <input ref={titleRef} className={errors.title ? "err" : ""} value={title}
              onChange={(e) => { setTitle(e.target.value); setErrors((p) => ({ ...p, title: "" })); }}
              placeholder="Название задачи" />
            {errors.title && <span className="err-msg">{errors.title}</span>}
          </div>

          <div className="field-row">
            <div className="field">
              <label>Дата (необязательно)</label>
              <input className={errors.date ? "err" : ""} value={date}
                onChange={(e) => { setDate(e.target.value); setErrors((p) => ({ ...p, date: "" })); }}
                placeholder="ДД.ММ.ГГГГ" />
              {errors.date && <span className="err-msg">{errors.date}</span>}
            </div>
            <div className="field">
              <label>Время (необязательно)</label>
              <input className={errors.time ? "err" : ""} value={time}
                onChange={(e) => { setTime(e.target.value); setErrors((p) => ({ ...p, time: "" })); }}
                placeholder="ЧЧ:ММ" />
              {errors.time && <span className="err-msg">{errors.time}</span>}
            </div>
          </div>

          <div className="field">
            <div className="subtask-header">
              <label>Подзадачи</label>
              <button className="btn-add-sub" onClick={addSubtask}>+ Добавить</button>
            </div>
            {errors.subtasks && <span className="err-msg">{errors.subtasks}</span>}
            <div className="subtask-fields">
              {subtasks.length === 0 && <p className="no-subtasks">Нет подзадач</p>}
              {subtasks.map((s, i) => (
                <div key={s.id} className="subtask-field-row">
                  <span className="sub-num">{i + 1}.</span>
                  <input value={s.text}
                    onChange={(e) => { updateSubtask(s.id, e.target.value); setErrors((p) => ({ ...p, subtasks: "" })); }}
                    placeholder={`Подзадача ${i + 1}`} />
                  <button className="remove-sub" onClick={() => removeSubtask(s.id)}>×</button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-cancel" onClick={onClose}>Отмена</button>
          <button className="btn-save" onClick={handleSave}>{task ? "Сохранить" : "Создать"}</button>
        </div>
      </div>
    </div>
  );
}

function ConfirmModal({ onConfirm, onCancel }) {
  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h2>Удалить задачу?</h2>
          <button className="modal-close" onClick={onCancel}>×</button>
        </div>
        <div className="modal-body">
          <p className="confirm-text">Задача будет удалена навсегда. Продолжить?</p>
        </div>
        <div className="modal-footer">
          <button className="btn-cancel" onClick={onCancel}>Отмена</button>
          <button className="btn-danger" onClick={onConfirm}>Удалить</button>
        </div>
      </div>
    </div>
  );
}
