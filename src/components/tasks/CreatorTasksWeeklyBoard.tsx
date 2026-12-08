"use client";

import { useMemo } from "react";
import { RefreshCw } from "lucide-react";
import {
  Company,
  ServiceDepartment,
  ServiceTier,
  Task,
  TaskSubmission,
} from "@/types/api.types";
import { toDateKey } from "@/utils/scheduleHelpers";
import { getTaskDueDateKey } from "@/utils/workspaceHelpers";
import CreatorCalendarTaskCard from "./CreatorCalendarTaskCard";

interface CreatorTasksWeeklyBoardProps {
  weekDays: Date[];
  tasks: Task[];
  submissionsByTaskId: Record<string, TaskSubmission[]>;
  companiesMap: Record<string, Company>;
  servicesMap: Record<string, ServiceDepartment>;
  tiersMap: Record<string, ServiceTier>;
  payrollTasksMap?: Record<string, Record<string, unknown>>;
  loading?: boolean;
  onSelectTask: (task: Task) => void;
}

export default function CreatorTasksWeeklyBoard({
  weekDays,
  tasks,
  submissionsByTaskId,
  companiesMap,
  servicesMap,
  tiersMap,
  payrollTasksMap,
  loading = false,
  onSelectTask,
}: CreatorTasksWeeklyBoardProps) {
  const todayKey = toDateKey(new Date());

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      const key = getTaskDueDateKey(task);
      if (!key) continue;
      const list = map.get(key) || [];
      list.push(task);
      map.set(key, list);
    }
    return map;
  }, [tasks]);

  if (loading) {
    return (
      <div className="rounded-3xl bg-bg-surface border border-border-subtle p-14 text-center text-gray-400 shadow-sm">
        <RefreshCw className="w-5 h-5 animate-spin text-[#8CC63F] mx-auto mb-2" />
        <p className="text-xs font-medium">Loading your weekly deadline board...</p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Day-by-Day Stacked View (< 768px) */}
      <div className="md:hidden space-y-3">
        {weekDays.map((day) => {
          const dateKey = toDateKey(day);
          const isToday = dateKey === todayKey;
          const dayTasks = tasksByDate.get(dateKey) || [];
          const dayTitle = day.toLocaleDateString("en-US", {
            weekday: "long",
            month: "short",
            day: "numeric",
          });

          return (
            <div
              key={`mobile-week-${dateKey}`}
              className={`rounded-2xl bg-bg-surface border overflow-hidden shadow-xs ${
                isToday ? "border-[#8CC63F]" : "border-border-subtle"
              }`}
            >
              <div
                className={`px-4 py-3 border-b border-border-subtle flex items-center justify-between ${
                  isToday ? "bg-[#8CC63F]/10" : "bg-bg-app/60"
                }`}
              >
                <span className="text-xs font-extrabold text-text-primary">
                  {dayTitle}
                </span>
                <div className="flex items-center gap-1.5">
                  {isToday && (
                    <span className="px-2 py-0.5 rounded-full bg-[#0B3B24] text-[#8CC63F] text-[10px] font-extrabold uppercase">
                      Today
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-bg-surface border border-border-subtle text-[10px] font-mono font-bold text-gray-500 dark:text-gray-300">
                    {dayTasks.length}
                  </span>
                </div>
              </div>

              <div className="p-3 space-y-2.5">
                {dayTasks.length === 0 ? (
                  <p className="text-[11px] text-gray-400 italic text-center py-2">
                    No tasks due
                  </p>
                ) : (
                  dayTasks.map((task) => (
                    <CreatorCalendarTaskCard
                      key={task.id}
                      task={task}
                      submissions={submissionsByTaskId[task.id]}
                      companiesMap={companiesMap}
                      servicesMap={servicesMap}
                      tiersMap={tiersMap}
                      payrollTasksMap={payrollTasksMap}
                      onSelect={onSelectTask}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop & Tablet 7-Column Weekly Deadline Grid (>= 768px) */}
      <div className="hidden md:block rounded-3xl bg-bg-surface/95 backdrop-blur-md border border-border-subtle shadow-sm overflow-hidden">
        <div className="w-full max-w-full overflow-x-auto">
          <div className="min-w-[820px] lg:min-w-0 grid grid-cols-7 divide-x divide-border-subtle">
            {weekDays.map((day) => {
              const dateKey = toDateKey(day);
              const isToday = dateKey === todayKey;
              const dayTasks = tasksByDate.get(dateKey) || [];
              const weekdayLabel = day.toLocaleDateString("en-US", {
                weekday: "short",
              });
              const dateNum = day.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              });

              return (
                <div
                  key={`week-col-${dateKey}`}
                  className={`min-h-[340px] flex flex-col ${
                    isToday ? "bg-[#8CC63F]/[0.05]" : ""
                  }`}
                >
                  {/* Day Column Header */}
                  <div
                    className={`p-3 border-b border-border-subtle flex items-center justify-between gap-1 ${
                      isToday ? "bg-[#8CC63F]/10" : "bg-bg-app/60"
                    }`}
                  >
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                        {weekdayLabel}
                      </span>
                      <span className="text-xs font-extrabold text-text-primary">
                        {dateNum}
                      </span>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                        isToday
                          ? "bg-[#0B3B24] text-[#8CC63F]"
                          : "bg-bg-surface border border-border-subtle text-gray-500 dark:text-gray-300"
                      }`}
                    >
                      {dayTasks.length}
                    </span>
                  </div>

                  {/* Day Tasks */}
                  <div className="p-2 space-y-2 flex-1">
                    {dayTasks.length === 0 ? (
                      <div className="h-full min-h-[120px] flex items-center justify-center">
                        <span className="text-[11px] text-gray-400/70 italic">
                          No deadlines
                        </span>
                      </div>
                    ) : (
                      dayTasks.map((task) => (
                        <CreatorCalendarTaskCard
                          key={task.id}
                          task={task}
                          submissions={submissionsByTaskId[task.id]}
                          companiesMap={companiesMap}
                          servicesMap={servicesMap}
                          tiersMap={tiersMap}
                          payrollTasksMap={payrollTasksMap}
                          onSelect={onSelectTask}
                        />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
