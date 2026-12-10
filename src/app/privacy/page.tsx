export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-12 text-slate-900 sm:px-10">
      <article className="mx-auto max-w-2xl rounded-3xl bg-white p-7 shadow-sm sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-emerald-700">대동여지도</p>
        <h1 className="mt-3 text-3xl font-semibold">개인정보 처리 및 위치정보 안내</h1>
        <p className="mt-4 text-sm leading-7 text-slate-600">최종 수정일: 2026년 9월 17일</p>

        <section className="mt-8 space-y-6 text-sm leading-7 text-slate-700">
          <div><h2 className="font-semibold text-slate-950">1. 수집하는 정보</h2><p>회원 인증 정보, 사용자가 등록한 시설 정보, 피드백 결과를 처리합니다. 게스트는 익명 식별 쿠키를 사용합니다.</p></div>
          <div><h2 className="font-semibold text-slate-950">2. 위치 정보</h2><p>위치는 시설 등록과 방문 피드백의 거리 검증에만 사용합니다. 이동 경로와 원본 GPS 좌표는 저장하지 않고, 검증 결과에 필요한 거리와 GPS 정확도만 저장합니다.</p></div>
          <div><h2 className="font-semibold text-slate-950">3. 사진</h2><p>사용자가 선택한 시설 사진은 마커 정보와 함께 저장됩니다. 사진에 포함된 위치 메타데이터는 업로드 전에 제거하는 것을 권장합니다.</p></div>
          <div><h2 className="font-semibold text-slate-950">4. 이용 목적</h2><p>지도 제공, 시설 검증 통계, 중복 및 악의적 요청 제한, 신고 처리를 위해 사용합니다.</p></div>
          <div><h2 className="font-semibold text-slate-950">5. 보관 및 삭제</h2><p>삭제된 마커와 상태 이력은 통계와 어뷰징 대응을 위해 보존될 수 있습니다. 계정 및 데이터 삭제 요청은 운영자 문의를 통해 처리합니다.</p></div>
          <div><h2 className="font-semibold text-slate-950">6. 문의</h2><p>서비스 운영 주체와 문의 이메일은 정식 출시 전에 확정해 이 문서에 추가합니다.</p></div>
        </section>
      </article>
    </main>
  );
}
