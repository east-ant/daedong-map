"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type CurrentUser = {
  id: string;
  email: string | null;
  nickname: string | null;
  avatar_url: string | null;
  profile_complete: boolean;
  experience_points: number;
  selected_title_id: string | null;
  selected_title_name: string | null;
  role: "user" | "admin";
} | null;

type UserTitle = { id: string; name: string; category_code: string; required_confirmed_count: number; acquired_at: string | null; owned: boolean; selected: boolean };

const nicknamePattern = /^[A-Za-z0-9가-힣]{2,10}$/;

export default function AuthButton() {
  const [user, setUser] = useState<CurrentUser>(null);
  const [loading, setLoading] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [nickname, setNickname] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [titles, setTitles] = useState<UserTitle[]>([]);
  const [selectedTitleId, setSelectedTitleId] = useState<string | null>(null);
  const [titlePickerOpen, setTitlePickerOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/guest", { method: "POST" }).catch(() => undefined);
    fetch("/api/me")
      .then((response) => response.json() as Promise<{ user: CurrentUser }>)
      .then(({ user: currentUser }) => {
        setUser(currentUser);
        setSelectedTitleId(currentUser?.selected_title_id ?? null);
        if (currentUser && !currentUser.profile_complete) {
          setNickname(currentUser.nickname ?? "");
          setProfileOpen(true);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function login() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.reload();
  }

  async function saveProfile() {
    setProfileError(null);
    if (!nicknamePattern.test(nickname.trim())) {
      setProfileError("닉네임은 한글·영문·숫자 2~10자만 사용할 수 있습니다.");
      return;
    }

    setSaving(true);
    try {
      let avatarPath: string | null = null;
      if (avatarFile) {
        const signResponse = await fetch("/api/uploads/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileName: avatarFile.name, contentType: avatarFile.type, kind: "avatar" }),
        });
        if (!signResponse.ok) throw new Error("프로필 사진 업로드를 준비하지 못했습니다.");
        const signed = await signResponse.json() as { path: string; token: string };
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.storage.from("marker-photos").uploadToSignedUrl(signed.path, signed.token, avatarFile);
        if (error) throw new Error("프로필 사진을 업로드하지 못했습니다.");
        avatarPath = signed.path;
      }

      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: nickname.trim(), avatarPath, selectedTitleId }),
      });
      const data = await response.json() as { profile?: { nickname: string; avatar_path: string | null; avatar_url: string | null }; message?: string };
      if (!response.ok || !data.profile) throw new Error(data.message ?? "프로필을 저장하지 못했습니다.");
      const selectedTitle = titles.find((title) => title.id === selectedTitleId);
      setUser((current) => current ? { ...current, nickname: data.profile!.nickname, avatar_url: data.profile!.avatar_url, profile_complete: true, selected_title_id: selectedTitleId, selected_title_name: selectedTitle?.name ?? null } : current);
      setProfileOpen(false);
      setAvatarFile(null);
      setAvatarPreview(null);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "프로필을 저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  function openOwnedMarkers() {
    setProfileOpen(false);
    window.dispatchEvent(new CustomEvent("our-map-open-owned-markers"));
  }

  async function openProfile() {
    setNickname(user?.nickname ?? "");
    setAvatarPreview(null);
    setProfileError(null);
    setSelectedTitleId(user?.selected_title_id ?? null);
    setProfileOpen(true);
    const response = await fetch("/api/profile");
    if (response.ok) {
      const data = await response.json() as { titles: UserTitle[] };
      setTitles(data.titles);
    }
  }

  if (loading) return <span className="h-10 w-20 animate-pulse rounded-full bg-slate-100" />;
  if (!user) {
    return <button onClick={login} className="glass rounded-full px-4 py-3 text-sm font-bold text-slate-900">Google 로그인</button>;
  }

  const avatar = avatarPreview ?? user.avatar_url;
  const equippedTitle = titles.find((title) => title.id === selectedTitleId);
  const ownedTitles = titles.filter((title) => title.owned && title.id !== selectedTitleId);
  const lockedTitles = titles.filter((title) => !title.owned);
  return (
    <>
      <div className="flex items-center gap-2">
        {user.role === "admin" && <span className="inline-flex h-12 items-center rounded-full border border-amber-300/80 bg-amber-50/85 px-3 text-[11px] font-bold text-amber-700 shadow-sm">관리자 모드</span>}
        <button aria-label="유저 프로필 열기" onClick={() => void openProfile()} className="glass pointer-events-auto flex items-center gap-2 rounded-full px-2 py-2 pr-4 text-sm font-bold text-slate-800">
          {avatar ? <img src={avatar} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-700 text-sm font-bold text-white">{(user.nickname ?? "U").slice(0, 1)}</span>}
          <span className="max-w-24 truncate">{user.nickname ?? "프로필 설정"}</span>
        </button>
      </div>

      {profileOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/25 px-4" onClick={() => user.profile_complete && setProfileOpen(false)}>
          <section className="glass w-full max-w-sm rounded-[2rem] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Profile</p><h2 className="mt-1 text-2xl font-bold">{user.profile_complete ? "내 프로필" : "프로필을 완성해 주세요"}</h2></div>
              {user.profile_complete && <button aria-label="프로필 닫기" onClick={() => setProfileOpen(false)} className="grid h-11 w-11 place-items-center rounded-full bg-[#ff5f57] text-xl leading-none text-white">×</button>}
            </div>
            <label className="mx-auto mt-6 block h-24 w-24 cursor-pointer rounded-full">
              {avatar ? <img src={avatar} alt="프로필 미리보기" className="h-24 w-24 rounded-full object-cover" /> : <span className="grid h-24 w-24 place-items-center rounded-full bg-emerald-700 text-3xl font-bold text-white">{(nickname || "U").slice(0, 1)}</span>}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { const file = event.target.files?.[0] ?? null; setAvatarFile(file); setAvatarPreview(file ? URL.createObjectURL(file) : null); }} />
            </label>
            <p className="mt-3 text-center text-xs text-slate-500">프로필 사진은 선택 사항입니다.</p>
            <p className="mt-3 text-center text-sm font-bold text-emerald-700">경험치 {user.experience_points.toLocaleString()} XP</p>
            <input value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={10} placeholder="닉네임 (한글·영문·숫자 2~10자)" className="mt-5 w-full rounded-xl border border-white/80 bg-white/70 px-4 py-3 text-sm outline-none focus:border-emerald-600" />
            <button type="button" onClick={() => setTitlePickerOpen(true)} className="glass mt-3 flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-bold text-slate-800"><span>칭호 설정</span><span className="font-bold text-emerald-700">{titles.find((title) => title.id === selectedTitleId)?.name ?? "선택 안 함"} ›</span></button>
            {profileError && <p className="mt-2 text-xs font-semibold text-rose-600">{profileError}</p>}
            <button disabled={saving} onClick={() => void saveProfile()} className="mt-4 w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white">{saving ? "저장 중..." : "프로필 저장"}</button>
            {user.profile_complete && <div className="mt-4 grid grid-cols-2 gap-2"><button onClick={openOwnedMarkers} className="glass rounded-xl px-3 py-3 text-sm font-bold text-slate-800">내 제보</button><button onClick={logout} className="rounded-xl bg-red-50 px-3 py-3 text-sm font-bold text-red-600">로그아웃</button></div>}
            <p className="mt-6 text-center text-[11px] font-semibold tracking-[0.12em] text-slate-400">© AUTOPIA</p>
          </section>
        </div>
      )}

      {titlePickerOpen && profileOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/35 px-4" onClick={() => setTitlePickerOpen(false)}>
          <section className="glass w-full max-w-sm rounded-[2rem] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Titles</p><h2 className="mt-1 text-xl font-bold">칭호 설정</h2></div><button aria-label="칭호 설정 닫기" onClick={() => setTitlePickerOpen(false)} className="grid h-11 w-11 place-items-center rounded-full bg-[#ff5f57] text-xl leading-none text-white">×</button></div>
            <div className="mt-5 max-h-[55vh] space-y-4 overflow-y-auto">
              {(equippedTitle || selectedTitleId === null) && <div><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">현재 장착</p>{equippedTitle ? <button type="button" className="flex w-full items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50/80 px-4 py-3 text-left text-emerald-800"><span><b className="block text-sm">{equippedTitle.name}</b><span className="mt-1 block text-[11px]">{equippedTitle.category_code} · 확정 {equippedTitle.required_confirmed_count}개</span></span><span className="text-xs font-bold">장착 중</span></button> : <p className="rounded-xl border border-emerald-300 bg-emerald-50/80 px-4 py-3 text-sm font-bold text-emerald-700">선택 안 함 · 장착 중</p>}</div>}
              <div><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500">보유 칭호</p><div className="space-y-2">{selectedTitleId !== null && <button type="button" onClick={() => { setSelectedTitleId(null); setTitlePickerOpen(false); }} className="flex w-full items-center justify-between rounded-xl bg-white/55 px-4 py-3 text-left text-slate-600"><span className="text-sm font-bold">선택 안 함</span><span className="text-xs font-bold">해제</span></button>}{ownedTitles.map((title) => <button key={title.id} type="button" onClick={() => { setSelectedTitleId(title.id); setTitlePickerOpen(false); }} className="flex w-full items-center justify-between rounded-xl bg-white/70 px-4 py-3 text-left text-slate-800"><span><b className="block text-sm">{title.name}</b><span className="mt-1 block text-[11px]">{title.category_code} · 확정 {title.required_confirmed_count}개</span></span><span className="text-xs font-bold text-emerald-700">장착</span></button>)}</div></div>
              <div><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-400">미획득 칭호</p><div className="space-y-2">{lockedTitles.map((title) => <button key={title.id} type="button" disabled className="flex w-full items-center justify-between rounded-xl bg-slate-200/45 px-4 py-3 text-left text-slate-400"><span><b className="block text-sm">{title.name}</b><span className="mt-1 block text-[11px]">{title.category_code} · 확정 {title.required_confirmed_count}개</span></span><span className="text-xs font-bold">잠김</span></button>)}</div></div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
