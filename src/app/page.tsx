"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

export default function Home() {
  const tasks = useQuery(api.tasks.get);
  const addTask = useMutation(api.tasks.add);
  const toggleTask = useMutation(api.tasks.toggle);
  const [text, setText] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText("");
    await addTask({ text: trimmed });
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-6 py-16">
      <header>
        <h1 className="text-3xl font-bold">TaxAtlas</h1>
        <p className="mt-1 text-sm text-gray-500">
          Convex + Next.js starter — data below is live from your local Convex
          deployment.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a task…"
          className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm outline-none focus:border-gray-500 dark:border-gray-700 dark:bg-transparent"
        />
        <button
          type="submit"
          className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
        >
          Add
        </button>
      </form>

      <ul className="flex flex-col gap-2">
        {tasks === undefined && (
          <li className="text-sm text-gray-500">Loading…</li>
        )}
        {tasks?.map((task) => (
          <li key={task._id}>
            <button
              onClick={() => toggleTask({ id: task._id })}
              className="flex w-full items-center gap-3 rounded-md border border-gray-200 px-3 py-2 text-left text-sm hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900"
            >
              <span
                aria-hidden
                className={`flex h-4 w-4 items-center justify-center rounded border text-[10px] ${
                  task.isCompleted
                    ? "border-green-600 bg-green-600 text-white"
                    : "border-gray-400"
                }`}
              >
                {task.isCompleted ? "✓" : ""}
              </span>
              <span className={task.isCompleted ? "text-gray-400 line-through" : ""}>
                {task.text}
              </span>
            </button>
          </li>
        ))}
        {tasks?.length === 0 && (
          <li className="text-sm text-gray-500">No tasks yet — add one above.</li>
        )}
      </ul>
    </main>
  );
}
