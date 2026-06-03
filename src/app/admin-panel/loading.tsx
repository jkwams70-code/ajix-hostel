export default function AdminPanelLoading() {
  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-screen-2xl mx-auto space-y-6">
        <div className="h-10 w-72 rounded-xl bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={`admin-kpi-loading-${index}`}
              className="h-32 rounded-2xl bg-white border border-slate-100 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="h-72 rounded-2xl bg-white border border-slate-100 animate-pulse" />
          <div className="h-72 rounded-2xl bg-white border border-slate-100 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
