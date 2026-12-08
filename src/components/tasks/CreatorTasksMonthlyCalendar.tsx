"use client";

import { useMemo } from "react";
import { Calendar as CalendarIcon, RefreshCw } from "lucide-react";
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

interface CreatorTasksMonthlyCalendarProps {
  anchorDate: Date;
  monthGridDays: Date[];
  tasks: Task[];
  submissionsByTaskId: Record<string, TaskSubmission[]>;
  companiesMap: Record<string, Company>;
  servicesMap: Record<string, ServiceDepartment>;
  tiersMap: Record<string, ServiceTier>;
  payrollTasksMap?: Record<string, Record<string, unknown>>;
  loading?: boolean;
  onSelectTask: (task: Task) => void;
}

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function CreatorTasksMonthlyCalendar({
  anchorDate,
  monthGridDays,
  tasks,
  submissionsByTaskId,
  companiesMap,
  servicesMap,
  tiersMap,
  payrollTasksMap,
  loading = false,
  onSelectTask,
}: CreatorTasksMonthlyCalendarProps) {
  const todayKey = toDateKey(new Date());
  const activeMonth = anchorDate.getMonth();
  const activeYear = anchorDate.getFullYear();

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

  // Mobile agenda list: days in the active month that have tasks, sorted chronologically
  const mobileMonthDaysWithTasks = useMemo(() => {
    return monthGridDays
      .filter((day) => {
        if (day.getMonth() !== activeMonth || day.getFullYear() !== activeYear) {
          return false;
        }
        const key = toDateKey(day);
        return (tasksByDate.get(key)?.length ?? 0) > 0;
      })
      .map((day) => {
        const key = toDateKey(day);
        return {
          day,
          dateKey: key,
          dayTasks: tasksByDate.get(key) || [],
        };
      });
  }, [monthGridDays, activeMonth, activeYear, tasksByDate]);

  if (loading) {
    return (
      <div className="rounded-3xl bg-bg-surface border border-border-subtle p-14 text-center text-gray-400 shadow-sm">
        <RefreshCw className="w-5 h-5 animate-spin text-[#8CC63F] mx-auto mb-2" />
        <p className="text-xs font-medium">Loading your task calendar...</p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Day-List View (< 768px) */}
      <div className="md:hidden space-y-3">
        {mobileMonthDaysWithTasks.length === 0 ? (
          <div className="rounded-2xl bg-bg-surface border border-border-subtle p-8 text-center space-y-2 shadow-xs">
            <CalendarIcon className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto" />
            <p className="text-xs font-bold text-text-primary">
              No tasks due in this month
            </p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Switch months above, check Weekly Board, or adjust your filters.
            </p>
          </div>
        ) : (
          mobileMonthDaysWithTasks.map(({ day, dateKey, dayTasks }) => {
            const isToday = dateKey === todayKey;
            const dayTitle = day.toLocaleDateString("en-US", {
              weekday: "long",
              month: "short",
              day: "numeric",
            });

            return (
              <div
                key={`mobile-month-${dateKey}`}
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
                  {dayTasks.map((task) => (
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
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop & Tablet 7-Column Monthly Calendar Grid (>= 768px) */}
      <div className="hidden md:block rounded-3xl bg-bg-surface/95 backdrop-blur-md border border-border-subtle shadow-sm overflow-hidden">
        <div className="w-full max-w-full overflow-x-auto">
          <div className="min-w-[760px] lg:min-w-0">
            {/* Weekday Headers */}
            <div className="grid grid-cols-7 border-b border-border-subtle bg-bg-app/60">
              {WEEKDAY_HEADERS.map((label) => (
                <div
                  key={label}
                  className="py-3 px-3 text-center text-[11px] font-extrabold uppercase tracking-widest text-gray-500 dark:text-gray-400 border-r last:border-r-0 border-border-subtle"
                >
                  {label}
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7">
              {monthGridDays.map((day) => {
                const dateKey = toDateKey(day);
                const isCurrentMonth = day.getMonth() === activeMonth;
                const isToday = dateKey === todayKey;
                const dayTasks = tasksByDate.get(dateKey) || [];

                return (
                  <div
                    key={dateKey}
                    className={`min-h-[132px] xl:min-h-[150px] p-2 border-r border-b border-border-subtle transition-colors flex flex-col gap-1.5 ${
                      !isCurrentMonth
                        ? "bg-bg-app/40 opacity-55"
                        : isToday
                        ? "bg-[#8CC63F]/[0.07]"
                        : ""
                    }`}
                  >
                    {/* Day Number Header */}
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-extrabold ${
                          isToday
                            ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                            : "text-text-primary"
                        }`}
                      >
                        {day.getDate()}
                      </span>

                      {dayTasks.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-bg-app border border-border-subtle text-[10px] font-mono font-bold text-gray-500 dark:text-gray-400">
                          {dayTasks.length}
                        </span>
                      )}
                    </div>

                    {/* Plotted Task Cards */}
                    <div className="space-y-1.5">
                      {dayTasks.map((task) => (
                        <CreatorCalendarTaskCard
                          key={task.id}
                          task={task}
                          submissions={submissionsByTaskId[task.id]}
                          companiesMap={companiesMap}
                          servicesMap={servicesMap}
                          tiersMap={tiersMap}
                          payrollTasksMap={payrollTasksMap}
                          compact
                          onSelect={onSelectTask}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
