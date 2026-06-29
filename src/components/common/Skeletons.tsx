import React from "react";

// Individual Report Card Skeleton matching ReportCard.tsx visually
export function ReportCardSkeleton() {
  return (
    <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-4 animate-pulse">
      {/* Top row: Reporter info & status */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-slate-200" />
          <div className="space-y-1.5">
            <div className="h-3 bg-slate-200 rounded w-24" />
            <div className="h-2 bg-slate-100 rounded w-16" />
          </div>
        </div>
        <div className="h-6 bg-slate-200 rounded-full w-24" />
      </div>

      {/* Main image / text layout */}
      <div className="flex gap-4">
        {/* Thumbnail representation */}
        <div className="w-20 h-20 bg-slate-200 rounded-2xl shrink-0" />
        
        {/* Title, description, address */}
        <div className="flex-1 space-y-3 py-1">
          <div className="h-4 bg-slate-200 rounded w-4/5" />
          <div className="space-y-2">
            <div className="h-2.5 bg-slate-100 rounded w-full" />
            <div className="h-2.5 bg-slate-100 rounded w-5/6" />
          </div>
          <div className="h-2.5 bg-slate-100 rounded w-1/2 mt-1" />
        </div>
      </div>

      {/* Footer statistics (votes, comments) */}
      <div className="flex items-center gap-4 pt-3 border-t border-slate-100">
        <div className="h-4 bg-slate-100 rounded-lg w-12" />
        <div className="h-4 bg-slate-100 rounded-lg w-12" />
        <div className="ml-auto h-4 bg-slate-100 rounded-lg w-16" />
      </div>
    </div>
  );
}

// Group container for a feed of report cards
export function ReportFeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, idx) => (
        <ReportCardSkeleton key={idx} />
      ))}
    </div>
  );
}

// Dashboard card skeleton matching authority tasks list in Dashboard.tsx
export function DashboardCardSkeleton() {
  return (
    <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-4 animate-pulse">
      {/* Category, ID, status indicator */}
      <div className="flex justify-between items-start gap-3">
        <div className="space-y-2 flex-1">
          <div className="h-4 bg-slate-200 rounded-md w-32" />
          <div className="h-5 bg-slate-200 rounded-lg w-4/5 mt-2" />
          <div className="h-3 bg-slate-100 rounded-md w-3/5" />
        </div>
        <div className="h-6 bg-slate-200 rounded-full w-20 shrink-0" />
      </div>

      {/* Status Action Buttons Area */}
      <div className="flex gap-2 pt-3 border-t border-slate-100">
        <div className="h-9 bg-slate-100 rounded-xl flex-1" />
      </div>
    </div>
  );
}

export function DashboardFeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, idx) => (
        <DashboardCardSkeleton key={idx} />
      ))}
    </div>
  );
}

// Complete Analytics Screen Skeleton
export function AnalyticsSkeleton() {
  return (
    <div className="max-w-lg mx-auto p-4 space-y-4 animate-pulse">
      {/* Top 4 KPI Metrics Grid */}
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm flex items-center gap-3">
            <div className="bg-slate-100 p-3.5 rounded-2xl border border-slate-100 w-11 h-11 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-2.5 bg-slate-200 rounded w-16" />
              <div className="h-4 bg-slate-200 rounded w-12" />
            </div>
          </div>
        ))}
      </div>

      {/* Category breakdown bars card */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
        <div className="space-y-2">
          <div className="h-4 bg-slate-200 rounded w-1/2" />
          <div className="h-2.5 bg-slate-100 rounded w-2/3" />
        </div>

        <div className="space-y-4 pt-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="flex justify-between items-center">
                <div className="h-3 bg-slate-200 rounded w-28" />
                <div className="h-3 bg-slate-200 rounded w-10" />
              </div>
              <div className="h-2.5 w-full bg-slate-100 border border-slate-100 rounded-full" />
            </div>
          ))}
        </div>
      </div>

      {/* Resolution Speed index card */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="space-y-2">
          <div className="h-4 bg-slate-200 rounded w-1/2" />
          <div className="h-2.5 bg-slate-100 rounded w-2/3" />
        </div>

        {/* 5-day columns placeholder */}
        <div className="h-40 flex items-end gap-3.5 px-4 pt-4 border-b border-slate-200">
          {[
            "h-[30%]",
            "h-[65%]",
            "h-[50%]",
            "h-[90%]",
            "h-[75%]"
          ].map((height, idx) => (
            <div key={idx} className="flex-1 flex flex-col items-center gap-2">
              <div className={`w-full bg-slate-200 rounded-t-xl ${height}`} />
              <div className="h-2 bg-slate-200 rounded w-8 mt-1" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
