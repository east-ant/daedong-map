"use client";

import { useEffect, useState } from "react";

type Report = {
  id: string;
  marker_id: string;
  reason: string;
  memo: string | null;
  status: string;
  category_name: string;
  marker_status: string;
  created_at: string;
};

export default function AdminPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    fetch("/api/admin/reports")
      .then(async (response) => {
        if (response.status === 403) {
          setForbidden(true);
          return;
        }
        const data = await response.json() as { reports: Report[] };
        setReports(data.reports);
      })
      .catch(() => setForbidden(true));
  }, []);

  async function updateMarker(markerId: string, action: "remove" | "restore") {
    await fetch(`/api/admin/markers/${markerId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    setReports((current) => current.map((report) => report.marker_id === markerId ? { ...report, marker_status: action === "remove" ? "removed" : "pending" } : report));
  }

  if (forbidden) return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-700">관리자 권한이 필요합니다.</main>;

  return (
    <main className="min-h-screen bg-slate-50 p-6 text-slate-950 sm:p-10">
      <div className="mx-auto max-w-4xl">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-emerald-700">대동여지도 Admin</p>
        <h1 className="mt-3 text-3xl font-semibold">신고 관리</h1>
        <div className="mt-8 space-y-3">
          {reports.length === 0 && <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">접수된 신고가 없습니다.</p>}
          {reports.map((report) => (
            <article key={report.id} className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-semibold">{report.category_name}</p><p className="mt-1 text-xs text-slate-500">사유: {report.reason} · 상태: {report.marker_status}</p></div>
                <div className="flex gap-2">
                  <button onClick={() => void updateMarker(report.marker_id, "remove")} className="rounded-full bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">강제 삭제</button>
                  <button onClick={() => void updateMarker(report.marker_id, "restore")} className="rounded-full bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">복구</button>
                </div>
              </div>
              {report.memo && <p className="mt-3 text-sm text-slate-600">{report.memo}</p>}
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
