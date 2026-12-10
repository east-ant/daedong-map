"use client";

import { startTransition, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import AuthButton from "@/components/auth-button";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Category = {
  code: string;
  name: string;
  color: string;
  icon: string;
};

type MapMarker = {
  id: string;
  category_code: string;
  category_name: string;
  category_color: string;
  category_icon: string;
  status: "pending" | "confirmed";
  description: string | null;
  photo_path: string | null;
  yes_count: number;
  no_count: number;
  is_content_hidden: boolean;
  is_owner: boolean;
  creator_nickname: string | null;
  creator_title: string | null;
  comment_count: number;
  photo_url: string | null;
  recent_yes_ratio: number | null;
  last_feedback_at: string | null;
  lat: number;
  lng: number;
};

type RegistrationLocation = { lat: number; lng: number; accuracy: number };
type OwnedMarker = Pick<MapMarker, "id" | "category_name" | "category_color" | "status" | "description" | "yes_count" | "no_count"> & { created_at: string };
type MarkerComment = { id: string; body: string; nickname: string | null; title: string | null; created_at: string };
type LeaderboardUser = { nickname: string; experience_points: number };

const DEFAULT_CENTER = { lat: 37.5665, lng: 126.978 };
const EMPTY_MARKERS: MapMarker[] = [];
const VISIT_RADIUS_METERS = 50;

function categoryPinPath(categoryCode: string, pending: boolean, selected: boolean): string {
  if (selected) {
    return {
      smoking: "/icons/pin-smoking-selected.png",
      toilet: "/icons/pin-restroom-selected.png",
      trash: "/icons/pin-trash-selected.png",
      water: "/icons/pin-water-selected.png",
      dog_waste_bag: "/icons/pin-dogpoop-selected.png",
      bike_rack: "/icons/pin-bike-selected.png",
    }[categoryCode] ?? categoryPinPath(categoryCode, pending, false);
  }
  if (pending) {
    return {
      smoking: "/icons/pin-smoking-gray.png",
      toilet: "/icons/pin-restroom-gray.png",
      trash: "/icons/pin-trash-gray.png",
      water: "/icons/pin-water-gray.png",
      dog_waste_bag: "/icons/pin-dogpoop-gray.png",
      bike_rack: "/icons/pin-bike-gray.png",
    }[categoryCode] ?? "/icons/map.svg";
  }
  return {
    smoking: "/icons/pin-smoking.png",
    toilet: "/icons/pin-restroom.png",
    trash: "/icons/pin-trash.png",
    water: "/icons/pin-water.png",
    dog_waste_bag: "/icons/pin-dogpoop.png",
    bike_rack: "/icons/pin-bike.png",
  }[categoryCode] ?? "/icons/map.svg";
}

function markerPhotoUrl(path: string | null) {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!baseUrl || !path) return null;
  return `${baseUrl}/storage/v1/object/public/marker-photos/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export default function MapExplorer({ initialLocationConsent }: { initialLocationConsent: boolean | null }) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<KakaoMap | null>(null);
  const markerObjectsRef = useRef<KakaoMarker[]>([]);
  const currentLocationOverlayRef = useRef<KakaoCustomOverlay | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [markers, setMarkers] = useState<MapMarker[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [selectedMarker, setSelectedMarker] = useState<MapMarker | null>(null);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapVersion, setMapVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [registerCategory, setRegisterCategory] = useState("");
  const [registerDescription, setRegisterDescription] = useState("");
  const [registerPhoto, setRegisterPhoto] = useState<File | null>(null);
  const [registerLocation, setRegisterLocation] = useState<RegistrationLocation | null>(null);
  const [registerStatus, setRegisterStatus] = useState<string | null>(null);
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);
  const [feedbackMarker, setFeedbackMarker] = useState<MapMarker | null>(null);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [profileComplete, setProfileComplete] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selectingRegisterLocation, setSelectingRegisterLocation] = useState(false);
  const [locationConsent, setLocationConsent] = useState<boolean | null>(initialLocationConsent);
  const [myMarkersOpen, setMyMarkersOpen] = useState(false);
  const [myMarkers, setMyMarkers] = useState<OwnedMarker[]>([]);
  const [reportMarker, setReportMarker] = useState<MapMarker | null>(null);
  const [reportReason, setReportReason] = useState("not_exist");
  const [reportMessage, setReportMessage] = useState<string | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [adOpen, setAdOpen] = useState(false);
  const [comments, setComments] = useState<MarkerComment[]>([]);
  const [commentBody, setCommentBody] = useState("");
  const [commentError, setCommentError] = useState<string | null>(null);
  const [leaderboardUsers, setLeaderboardUsers] = useState<LeaderboardUser[]>([]);
  const [currentProfile, setCurrentProfile] = useState<{ nickname: string | null; experience_points: number } | null>(null);
  const [coachVisible, setCoachVisible] = useState(true);
  const registerOpenRef = useRef(false);
  const selectingRegisterLocationRef = useRef(false);
  const lastLocationRef = useRef<RegistrationLocation | null>(null);
  const lastLocationAtRef = useRef<number | null>(null);
  const proximityTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const promptedMarkersRef = useRef<Set<string>>(new Set());
  const displayedMarkers = selectedCategories.length === 0 ? EMPTY_MARKERS : markers;

  registerOpenRef.current = registerOpen;
  selectingRegisterLocationRef.current = selectingRegisterLocation;

  useEffect(() => {
    const appKey = process.env.NEXT_PUBLIC_KAKAO_MAP_APP_KEY;
    if (!appKey) {
      startTransition(() => {
        setError("Kakao Maps 키가 설정되지 않았습니다.");
        setLoading(false);
      });
      return;
    }

    const script = document.createElement("script");
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false`;
    script.async = true;
    script.onload = () => setMapLoaded(true);
    script.onerror = () => {
      setLoading(false);
      setError("지도를 불러오지 못했습니다. Kakao Developers의 허용 도메인과 키를 확인해 주세요.");
    };
    document.head.appendChild(script);

    return () => script.remove();
  }, []);

  useEffect(() => {
    fetch("/api/me")
      .then((response) => response.json() as Promise<{ authenticated: boolean; user: { profile_complete?: boolean; nickname: string | null; experience_points: number; role?: "user" | "admin" } | null }>)
      .then(({ authenticated, user }) => {
        setIsAuthenticated(authenticated);
        setProfileComplete(Boolean(user?.profile_complete));
        setIsAdmin(user?.role === "admin");
        setCurrentProfile(user ? { nickname: user.nickname, experience_points: user.experience_points } : null);
      })
      .catch(() => setIsAuthenticated(false));
  }, []);

  useEffect(() => {
    const handleOwnedMarkers = () => {
      void fetch("/api/me/markers")
        .then((response) => response.json() as Promise<{ markers: OwnedMarker[] }>)
        .then(({ markers: ownedMarkers }) => {
          setMyMarkers(ownedMarkers);
          setMyMarkersOpen(true);
        });
    };
    window.addEventListener("our-map-open-owned-markers", handleOwnedMarkers);
    return () => window.removeEventListener("our-map-open-owned-markers", handleOwnedMarkers);
  }, [isAuthenticated]);

  useEffect(() => {
    fetch("/api/leaderboard")
      .then((response) => response.json() as Promise<{ users: LeaderboardUser[] }>)
      .then(({ users }) => setLeaderboardUsers(users))
      .catch(() => setLeaderboardUsers([]));
  }, []);

  useEffect(() => {
    if (initialLocationConsent !== null) {
      window.localStorage.setItem("our-map-location-consent", initialLocationConsent ? "granted" : "declined");
      return;
    }
    const storedConsent = window.localStorage.getItem("our-map-location-consent");
    if (storedConsent === "granted" || storedConsent === "declined") {
      startTransition(() => setLocationConsent(storedConsent === "granted"));
    }
  }, [initialLocationConsent]);

  useEffect(() => {
    const timer = window.setTimeout(() => setAdOpen(true), 500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (window.localStorage.getItem("our-map-coach-dismissed") === "true") {
      startTransition(() => setCoachVisible(false));
    }
  }, []);

  useEffect(() => {
    fetch("/api/categories")
      .then((response) => {
        if (!response.ok) throw new Error("카테고리를 불러오지 못했습니다.");
        return response.json() as Promise<{ categories: Category[] }>;
      })
      .then(({ categories: loadedCategories }) => {
        setCategories(loadedCategories);
        setSelectedCategories(loadedCategories.map((category) => category.code));
      })
      .catch(() => setError("카테고리를 불러오지 못했습니다."));
  }, []);

  useEffect(() => {
    if (!mapLoaded || !mapContainerRef.current || mapRef.current) return;

    window.kakao.maps.load(() => {
      if (!mapContainerRef.current) return;
      const map = new window.kakao.maps.Map(mapContainerRef.current, {
        center: new window.kakao.maps.LatLng(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng),
        level: 5,
      });
      mapRef.current = map;
      window.kakao.maps.event.addListener(map, "idle", () => setMapVersion((version) => version + 1));
      window.kakao.maps.event.addListener(map, "click", (mouseEvent) => {
        if (!selectingRegisterLocationRef.current || !mouseEvent?.latLng) return;
        setRegisterLocation({ lat: mouseEvent.latLng.getLat(), lng: mouseEvent.latLng.getLng(), accuracy: 0 });
        setSelectingRegisterLocation(false);
        setRegisterOpen(true);
        setRegisterStatus("지도에서 선택한 위치입니다. 등록 시 현재 위치와 거리를 확인합니다.");
      });
      setMapReady(true);
    });
  }, [mapLoaded]);

  useEffect(() => {
    if (locationConsent !== true || !mapReady || !navigator.geolocation || !mapRef.current) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const location = { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy };
        lastLocationRef.current = location;
        lastLocationAtRef.current = Date.now();
        updateCurrentLocationMarker(location);
        mapRef.current?.setCenter(new window.kakao.maps.LatLng(location.lat, location.lng));
        mapRef.current?.setLevel(3);
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, [locationConsent, mapReady]);

  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    if (selectedCategories.length === 0) {
      return;
    }

    const map = mapRef.current;
    const bounds = map.getBounds();
    const southwest = bounds.getSouthWest();
    const northeast = bounds.getNorthEast();
    const bbox = [southwest.getLng(), southwest.getLat(), northeast.getLng(), northeast.getLat()].join(",");
    const query = new URLSearchParams({ bbox, categories: selectedCategories.join(",") });

    startTransition(() => setLoading(true));
    fetch(`/api/markers?${query.toString()}`)
      .then((response) => {
        if (!response.ok) throw new Error("마커를 불러오지 못했습니다.");
        return response.json() as Promise<{ markers: MapMarker[]; counts: Record<string, number> }>;
      })
      .then(({ markers: loadedMarkers, counts }) => {
        setMarkers(loadedMarkers);
        setCategoryCounts(counts);
        setError(null);
      })
      .catch(() => setError("마커를 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }, [mapReady, mapVersion, selectedCategories]);

  useEffect(() => {
    if (!mapRef.current) return;

    markerObjectsRef.current.forEach((marker) => marker.setMap(null));
    markerObjectsRef.current = displayedMarkers.map((marker) => {
      const kakaoMap = window.kakao.maps;
      const object = new kakaoMap.Marker({
        map: mapRef.current ?? undefined,
        position: new kakaoMap.LatLng(marker.lat, marker.lng),
        title: marker.category_name,
        image: new kakaoMap.MarkerImage(
          categoryPinPath(marker.category_code, marker.status === "pending", selectedMarkerId === marker.id),
          selectedMarkerId === marker.id ? new kakaoMap.Size(56, 59) : new kakaoMap.Size(48, 51),
          selectedMarkerId === marker.id ? { offset: new kakaoMap.Point(28, 59) } : { offset: new kakaoMap.Point(24, 51) },
        ),
      });
      kakaoMap.event.addListener(object, "click", () => {
        setFeedbackMessage(null);
        setSelectedMarker(marker);
        setSelectedMarkerId(marker.id);
      });
      return object;
    });
  }, [displayedMarkers, selectedMarkerId]);

  useEffect(() => {
    const stored = window.localStorage.getItem("our-map-prompted-markers");
    if (stored) {
      try {
        promptedMarkersRef.current = new Set(JSON.parse(stored) as string[]);
      } catch {
        promptedMarkersRef.current = new Set();
      }
    }
  }, []);

  useEffect(() => {
    if (locationConsent !== true || !mapReady || !navigator.geolocation) return;
    const timers = proximityTimersRef.current;
    const watchId = navigator.geolocation.watchPosition((position) => {
      const location = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
      };
      lastLocationRef.current = location;
      lastLocationAtRef.current = Date.now();
      updateCurrentLocationMarker(location);
      const nearbyIds = new Set(
        displayedMarkers.filter((marker) => (!marker.is_owner || isAdmin) && distanceInMeters(location.lat, location.lng, marker.lat, marker.lng) <= VISIT_RADIUS_METERS).map((marker) => marker.id),
      );

      timers.forEach((timer, markerId) => {
        if (!nearbyIds.has(markerId)) {
          clearTimeout(timer);
          timers.delete(markerId);
        }
      });

      displayedMarkers.forEach((marker) => {
        if (!nearbyIds.has(marker.id) || promptedMarkersRef.current.has(marker.id) || timers.has(marker.id) || feedbackMarker) return;
        const timer = setTimeout(() => {
          setFeedbackMessage(null);
          setFeedbackMarker(marker);
          proximityTimersRef.current.delete(marker.id);
        }, 20_000);
        timers.set(marker.id, timer);
      });
    }, () => undefined, { enableHighAccuracy: true, maximumAge: 10_000 });

    return () => {
      navigator.geolocation.clearWatch(watchId);
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, [displayedMarkers, feedbackMarker, isAdmin, locationConsent, mapReady]);

  function grantLocationConsent() {
    window.localStorage.setItem("our-map-location-consent", "granted");
    setLocationConsent(true);
    void centerOnCurrentLocation();
  }

  function declineLocationConsent() {
    window.localStorage.setItem("our-map-location-consent", "declined");
    setLocationConsent(false);
  }

  function dismissCoach() {
    window.localStorage.setItem("our-map-coach-dismissed", "true");
    setCoachVisible(false);
  }

  function openRegistration() {
    setRegisterCategory(selectedCategories[0] ?? categories[0]?.code ?? "");
    setRegisterDescription("");
    setRegisterPhoto(null);
    setRegisterLocation(null);
    setRegisterStatus(null);
    setDuplicateConfirmed(false);
    setSelectingRegisterLocation(false);
    setRegisterOpen(true);
  }

  async function centerOnCurrentLocation() {
    try {
      const location = await getCurrentLocation();
      updateCurrentLocationMarker(location);
      mapRef.current?.setCenter(new window.kakao.maps.LatLng(location.lat, location.lng));
      mapRef.current?.setLevel(3);
    } catch (locationError) {
      setError(locationError instanceof Error ? locationError.message : "현재 위치를 확인하지 못했습니다.");
    }
  }

  function changeZoom(delta: number) {
    if (!mapRef.current) return;
    const nextLevel = Math.min(14, Math.max(1, mapRef.current.getLevel() + delta));
    mapRef.current.setLevel(nextLevel);
  }

  async function deleteMyMarker(markerId: string) {
    const response = await fetch(`/api/markers/${markerId}`, { method: "DELETE" });
    if (response.ok) {
      setMyMarkers((markers) => markers.filter((marker) => marker.id !== markerId));
      setMapVersion((version) => version + 1);
    }
  }

  async function submitReport() {
    if (!reportMarker) return;
    const response = await fetch(`/api/markers/${reportMarker.id}/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reportReason }),
    });
    if (response.ok) {
      setReportMarker(null);
      setReportMessage("신고가 접수됐습니다.");
    } else {
      setReportMessage("신고를 접수하지 못했습니다.");
    }
  }

  async function openComments(marker: MapMarker) {
    setCommentError(null);
    setCommentBody("");
    const response = await fetch(`/api/markers/${marker.id}/comments`);
    if (!response.ok) return;
    const data = await response.json() as { comments: MarkerComment[] };
    setComments(data.comments);
    setCommentsOpen(true);
  }

  async function submitComment() {
    if (!selectedMarker || !commentBody.trim()) return;
    const response = await fetch(`/api/markers/${selectedMarker.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: commentBody }),
    });
    if (response.status === 401) {
      setCommentError("댓글을 작성하려면 로그인이 필요합니다.");
      return;
    }
    if (!response.ok) {
      setCommentError("댓글을 저장하지 못했습니다.");
      return;
    }
    const data = await response.json() as { comment: MarkerComment };
    setComments((current) => [...current, data.comment]);
    setSelectedMarker((current) => current ? { ...current, comment_count: current.comment_count + 1 } : current);
    setMarkers((current) => current.map((marker) => marker.id === selectedMarker.id ? { ...marker, comment_count: marker.comment_count + 1 } : marker));
    setCommentBody("");
    setCommentError(null);
  }

  async function openDirections(marker: MapMarker) {
    try {
      const currentLocation = await getCurrentLocation();
      // Kakao map link paths use latitude,longitude order.
      const origin = `${encodeURIComponent("현재 위치")},${currentLocation.lat},${currentLocation.lng}`;
      const destination = `${encodeURIComponent(marker.category_name)},${marker.lat},${marker.lng}`;
      window.open(`https://map.kakao.com/link/from/${origin}/to/${destination}`, "_blank", "noopener,noreferrer");
    } catch (error) {
      setFeedbackMessage(error instanceof Error ? error.message : "현재 위치를 확인하지 못했습니다.");
    }
  }

  function getCurrentLocation() {
    return new Promise<RegistrationLocation>((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("이 브라우저에서는 위치를 사용할 수 없습니다."));
        return;
      }

      if (lastLocationRef.current && lastLocationAtRef.current && Date.now() - lastLocationAtRef.current < 30_000) {
        resolve(lastLocationRef.current);
        return;
      }

      const requestLocation = (highAccuracy: boolean, allowFallback = true) => navigator.geolocation.getCurrentPosition(
        (position) => {
          const location = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy,
          };
          lastLocationRef.current = location;
          lastLocationAtRef.current = Date.now();
          updateCurrentLocationMarker(location);
          resolve(location);
        },
        (error) => {
          if (allowFallback && (error.code === 2 || error.code === 3)) {
            requestLocation(false, false);
            return;
          }
          const message = error.code === 1
            ? "브라우저 주소창의 사이트 설정에서 위치 권한을 허용해 주세요."
            : error.code === 2
              ? "현재 위치를 확인할 수 없습니다. GPS가 켜져 있는지 확인해 주세요."
              : "위치 확인 시간이 초과됐습니다. 잠시 후 다시 시도해 주세요.";
          reject(new Error(message));
        },
        { enableHighAccuracy: highAccuracy, maximumAge: highAccuracy ? 30_000 : 120_000, timeout: highAccuracy ? 10_000 : 15_000 },
      );

      navigator.permissions?.query({ name: "geolocation" })
        .then((permission) => {
          if (permission.state === "denied") {
            reject(new Error("브라우저 주소창의 사이트 설정에서 위치 권한을 허용해 주세요."));
            return;
          }
          requestLocation(true);
        })
        .catch(() => requestLocation(true));
    });
  }

  function updateCurrentLocationMarker(location: RegistrationLocation) {
    if (!mapRef.current) return;
    const kakaoMap = window.kakao.maps;
    const position = new kakaoMap.LatLng(location.lat, location.lng);
    if (!currentLocationOverlayRef.current) {
      const content = document.createElement("div");
      content.className = "current-location-pulse";
      content.innerHTML = '<span class="current-location-pulse__ring current-location-pulse__ring--one"></span><span class="current-location-pulse__ring current-location-pulse__ring--two"></span><span class="current-location-pulse__dot"></span>';
      content.setAttribute("aria-label", "현재 위치");
      currentLocationOverlayRef.current = new kakaoMap.CustomOverlay({
        map: mapRef.current,
        position,
        content,
        xAnchor: 0.5,
        yAnchor: 0.5,
        zIndex: 10,
      });
      return;
    }
    currentLocationOverlayRef.current.setPosition(position);
  }

  async function submitFeedback(marker: MapMarker, exists: boolean) {
    setFeedbackBusy(true);
    setFeedbackMessage(null);
    try {
      const location = lastLocationRef.current ?? await getCurrentLocation();
      const response = await fetch(`/api/markers/${marker.id}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exists, lat: location.lat, lng: location.lng, accuracy: location.accuracy }),
      });
      const responseBody = await response.json().catch(() => null) as { error?: string } | null;
      if (response.status === 409) throw new Error("이 장소에는 30일에 한 번만 답할 수 있어요.");
      if (response.status === 404) throw new Error("이 마커는 이미 삭제되었어요.");
      if (response.status === 422) throw new Error("마커에서 50m 안에 있고 GPS 정확도가 좋아야 해요.");
      if (response.status === 429) throw new Error("피드백 요청이 잠시 제한됐어요. 내일 다시 시도해 주세요.");
      if (response.status === 403) throw new Error("본인이 등록한 마커에는 피드백할 수 없어요.");
      if (!response.ok) throw new Error("피드백을 저장하지 못했습니다.");
      const result = responseBody as { status: "pending" | "confirmed" | "removed"; yesCount: number; noCount: number };
      if (result.status === "removed") {
        setMarkers((current) => current.filter((item) => item.id !== marker.id));
        setSelectedMarker(null);
        setSelectedMarkerId(null);
      } else {
        const updatedMarker = {
          ...marker,
          status: result.status,
          yes_count: result.yesCount,
          no_count: result.noCount,
        };
        setMarkers((current) => current.map((item) => item.id === marker.id ? updatedMarker : item));
        if (selectedMarker?.id === marker.id) setSelectedMarker(updatedMarker);
      }
      promptedMarkersRef.current.add(marker.id);
      window.localStorage.setItem("our-map-prompted-markers", JSON.stringify([...promptedMarkersRef.current]));
      setFeedbackMarker(null);
      setFeedbackMessage(exists ? "'있었어요'로 반영했습니다." : "'없었어요'로 반영했습니다.");
      setMapVersion((version) => version + 1);
    } catch (feedbackError) {
      setFeedbackMessage(feedbackError instanceof Error ? feedbackError.message : "피드백을 저장하지 못했습니다.");
    } finally {
      setFeedbackBusy(false);
    }
  }

  async function submitRegistration() {
    if (!registerCategory) return;
    setRegisterStatus("현재 위치를 확인하는 중이에요.");
    try {
      if (!registerLocation) {
        setRegisterStatus("지도에서 등록할 위치를 먼저 지정해 주세요.");
        return;
      }
      const currentLocation = await getCurrentLocation();
      if (!duplicateConfirmed) {
        const duplicateQuery = new URLSearchParams({
          lat: String(registerLocation.lat),
          lng: String(registerLocation.lng),
          category: registerCategory,
        });
        const duplicateResponse = await fetch(`/api/markers/nearby-duplicates?${duplicateQuery.toString()}`);
        if (duplicateResponse.ok) {
          const duplicateData = await duplicateResponse.json() as { markers: Array<{ category_name: string; status: string }> };
          if (duplicateData.markers.length > 0) {
            setDuplicateConfirmed(true);
            setRegisterStatus("근처에 같은 종류의 시설이 있어요. 그래도 새 시설이면 한 번 더 눌러 등록하세요.");
            return;
          }
        }
      }
      let photoPath: string | null = null;

      if (registerPhoto) {
        setRegisterStatus("사진을 업로드하는 중이에요.");
        const signResponse = await fetch("/api/uploads/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileName: registerPhoto.name, contentType: registerPhoto.type }),
        });
        if (!signResponse.ok) throw new Error(signResponse.status === 401 ? "등록하려면 로그인이 필요합니다." : "사진 업로드를 준비하지 못했습니다.");
        const signed = await signResponse.json() as { path: string; token: string };
        const supabase = createSupabaseBrowserClient();
        const { error: uploadError } = await supabase.storage.from("marker-photos").uploadToSignedUrl(signed.path, signed.token, registerPhoto);
        if (uploadError) throw new Error("사진을 업로드하지 못했습니다.");
        photoPath = signed.path;
      }

      setRegisterStatus("시설을 등록하는 중이에요.");
      const response = await fetch("/api/markers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryCode: registerCategory,
          lat: registerLocation.lat,
          lng: registerLocation.lng,
          userLat: currentLocation.lat,
          userLng: currentLocation.lng,
          accuracy: currentLocation.accuracy,
          description: registerDescription,
          photoPath,
        }),
      });
      if (response.status === 401) throw new Error("등록하려면 카카오 로그인이 필요합니다.");
      if (response.status === 422) throw new Error("현재 위치에서 100m 이내의 시설만 등록할 수 있습니다.");
      if (!response.ok) throw new Error("시설을 등록하지 못했습니다.");

      setRegisterOpen(false);
      setMapVersion((version) => version + 1);
    } catch (registrationError) {
      setRegisterStatus(registrationError instanceof Error ? registrationError.message : "시설을 등록하지 못했습니다.");
    }
  }

  const allCategoriesSelected = categories.length > 0 && selectedCategories.length === categories.length;
  const totalCategoryCount = Object.values(categoryCounts).reduce((total, count) => total + count, 0);
  const rankedUsers = leaderboardUsers.map((leader, index) => ({ ...leader, rank: index + 1 }));
  const myRank = currentProfile?.nickname ? rankedUsers.find((leader) => leader.nickname === currentProfile.nickname) : null;
  const selectedDistance = selectedMarker && lastLocationRef.current
    ? Math.round(distanceInMeters(lastLocationRef.current.lat, lastLocationRef.current.lng, selectedMarker.lat, selectedMarker.lng))
    : null;

  return (
    <main data-build="qa-20260917-3" className="relative min-h-screen overflow-hidden bg-[#e8eee8] text-slate-950">
      <div ref={mapContainerRef} className="absolute inset-0" aria-label="대동여지도" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,transparent_20%,rgba(15,23,42,0.08)_100%)]" />

      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-4 sm:p-6">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <div className="glass flex h-12 shrink-0 items-center gap-2 rounded-full px-4">
            {/* Brand mark supplied for the map capsule. */}
            <Image src="/icons/our-map-logo-v4.png" alt="" width={28} height={28} priority className="h-7 w-7 object-contain" />
            <span className="flex flex-col leading-none"><span className="text-[9px] font-semibold tracking-[0.18em] text-slate-500">大東輿地圖</span><span className="mt-1 text-[15px] font-bold tracking-[-.01em]">대동여지도</span></span>
          </div>
          <div className="glass hide-scrollbar flex h-12 max-w-[calc(100vw-7rem)] gap-1 overflow-x-auto rounded-full p-1.5">
            <button aria-pressed={allCategoriesSelected} onClick={() => setSelectedCategories(categories.map((category) => category.code))} className={`whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-bold ${allCategoriesSelected ? "bg-white text-slate-800 shadow-sm" : "text-slate-500"}`}>전체 {totalCategoryCount}</button>
            {categories.map((category) => {
              const active = !allCategoriesSelected && selectedCategories.includes(category.code);
              return <button key={category.code} aria-pressed={active} onClick={() => setSelectedCategories(allCategoriesSelected || !active ? [category.code] : categories.map((item) => item.code))} className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-semibold ${allCategoriesSelected ? "opacity-45 grayscale" : active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}><span className="h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />{category.name} {categoryCounts[category.code] ?? 0}</button>;
            })}
          </div>
        </div>
        <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-3">
          <AuthButton />
          <div className="glass w-56 rounded-2xl px-3 py-2">
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700"><span>Leaderboard</span><span>Top 5</span></div>
            <div className="space-y-0.5">
              {rankedUsers.slice(0, 5).map((leader) => <div key={leader.nickname} className="flex items-center justify-between text-xs"><span className="flex min-w-0 items-center gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center">{leader.rank <= 3 ? <svg aria-label={`${leader.rank}위`} viewBox="0 0 24 24" className="h-4 w-4" fill={leader.rank === 1 ? "#F5B301" : leader.rank === 2 ? "#94A3B8" : "#B87333"}><path d="m3 7 4 3 5-6 5 6 4-3-2 12H5L3 7Zm4.5 8h9L17 11l-5 2-5-2 .5 4Z" /></svg> : <b className="text-slate-400">{leader.rank}</b>}</span><span className="truncate font-semibold text-slate-700">{leader.nickname}</span></span><span className="font-bold text-slate-500">{leader.experience_points.toLocaleString()}</span></div>)}
              {rankedUsers.length === 0 && <p className="py-1 text-center text-[11px] text-slate-500">아직 기록이 없습니다.</p>}
            </div>
            {myRank && <div className="mt-2 border-t border-white/70 pt-2 text-xs font-bold text-emerald-700">내 순위 {myRank.rank}위 · {myRank.experience_points.toLocaleString()} XP</div>}
          </div>
        </div>
      </header>

      <div className="absolute bottom-5 left-4 right-4 z-10 flex items-end justify-between sm:bottom-7 sm:left-6 sm:right-6">
        <div className="flex flex-col gap-2">
          <div className="glass flex w-fit items-center gap-3 rounded-full px-4 py-3 text-[13px] font-semibold text-slate-700"><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-700" />확인됨</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full border border-dashed border-slate-500" />검증 중</span></div>
          {coachVisible && <div className="glass flex max-w-[19rem] items-center gap-3 rounded-2xl px-4 py-3 text-xs leading-5 text-slate-700"><span><b className="text-slate-900">함께 채우는 지도</b><br />직접 발견한 시설을 등록하고 현장에서 확인해 주세요.</span><button aria-label="안내 닫기" onClick={dismissCoach} className="text-lg text-slate-500">×</button></div>}
        </div>
        <div className="flex flex-col items-end gap-2">
          {isAuthenticated && profileComplete && (
            <button onClick={openRegistration} className="flex items-center gap-2 rounded-full border border-white/40 bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-xl shadow-emerald-900/25 transition hover:bg-emerald-800 active:scale-95">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>
              시설 등록
            </button>
          )}
        </div>
      </div>

      <button aria-label="현재 위치로 이동" onClick={() => void centerOnCurrentLocation()} className="glass absolute left-4 top-24 z-20 grid h-11 w-11 place-items-center rounded-full text-slate-800 shadow-xl active:scale-95 sm:left-6">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="7" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
      </button>

      <div className="glass absolute left-4 top-40 z-20 flex flex-col overflow-hidden rounded-full sm:left-6">
        <button aria-label="지도 확대" onClick={() => changeZoom(-1)} className="grid h-11 w-11 place-items-center border-b border-white/70 text-xl font-light text-slate-700">+</button>
        <button aria-label="지도 축소" onClick={() => changeZoom(1)} className="grid h-11 w-11 place-items-center text-xl font-light text-slate-700">−</button>
      </div>

      {loading && <div className="glass fixed bottom-28 left-1/2 z-20 -translate-x-1/2 rounded-full px-3 py-2 text-xs font-medium text-slate-600">불러오는 중</div>}
      {error && <div className="absolute bottom-24 left-1/2 z-20 -translate-x-1/2 rounded-full bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 shadow-lg">{error}</div>}
      {reportMessage && <button onClick={() => setReportMessage(null)} className="absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800 shadow-lg">{reportMessage}</button>}

      {selectingRegisterLocation && (
        <div className="glass absolute left-1/2 top-24 z-20 -translate-x-1/2 rounded-full px-4 py-3 text-xs font-semibold text-slate-800 shadow-xl">
          지도에서 등록할 위치를 눌러주세요.
        </div>
      )}

      {locationConsent === null && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/30 px-5">
          <section className="glass w-full max-w-sm rounded-[1.5rem] p-6 shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">위치 사용 안내</p>
            <h2 className="mt-2 text-2xl font-semibold">현재 위치로 지도를 맞출까요?</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">위치는 지도 이동과 시설 방문 확인에만 사용합니다. 이동 경로와 원본 위치는 저장하지 않습니다.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Link href="/?location-consent=declined" onClick={declineLocationConsent} className="relative z-10 cursor-pointer touch-manipulation rounded-xl bg-slate-100 px-4 py-3 text-center text-sm font-semibold text-slate-600">나중에</Link>
              <Link href="/?location-consent=granted" onClick={grantLocationConsent} className="relative z-10 cursor-pointer touch-manipulation rounded-xl bg-emerald-700 px-4 py-3 text-center text-sm font-bold text-white">동의하고 사용</Link>
            </div>
            <a href="/privacy" className="mt-4 block text-center text-xs font-semibold text-slate-500 underline">개인정보 처리 및 위치정보 안내</a>
          </section>
        </div>
      )}

      {registerOpen && (
        <div className="absolute inset-0 z-30 flex items-end bg-slate-950/20 sm:items-center sm:justify-center" onClick={() => setRegisterOpen(false)}>
          <section className="glass w-full rounded-t-[2rem] p-6 shadow-2xl sm:max-w-md sm:rounded-[2rem]" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">새로운 제보</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">어떤 시설을 발견했나요?</h2>
              </div>
              <button aria-label="시설 등록 닫기" onClick={() => setRegisterOpen(false)} className="grid h-11 w-11 place-items-center rounded-full bg-[#ff5f57] text-xl leading-none text-white shadow-sm hover:bg-[#e94d45]">×</button>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-2">
              {categories.map((category) => (
                <button
                  key={category.code}
                  onClick={() => setRegisterCategory(category.code)}
                  className={`rounded-xl border px-3 py-3 text-left text-sm font-semibold ${registerCategory === category.code ? "border-emerald-700 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-500"}`}
                >
                  <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />
                  {category.name}
                </button>
              ))}
            </div>
            <button onClick={() => { setRegisterOpen(false); setSelectingRegisterLocation(true); setRegisterStatus(null); }} className="mt-4 flex w-full items-center justify-between rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700">
              <span>지도에서 위치 지정</span>
              <span className="text-xs text-slate-500">{registerLocation ? "위치 선택됨" : "지도 클릭"}</span>
            </button>
            <textarea value={registerDescription} onChange={(event) => setRegisterDescription(event.target.value)} maxLength={100} placeholder="위치를 설명해 주세요 (선택)" className="mt-3 min-h-20 w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-600" />
            <label className="mt-3 block cursor-pointer rounded-xl border border-dashed border-slate-300 px-4 py-3 text-sm font-semibold text-slate-600">
              {registerPhoto ? registerPhoto.name : "사진 추가 (선택)"}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setRegisterPhoto(event.target.files?.[0] ?? null)} className="sr-only" />
            </label>
            {registerStatus && <p className="mt-3 text-xs text-rose-600">{registerStatus}</p>}
            <button onClick={submitRegistration} className="mt-5 w-full rounded-xl bg-emerald-700 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-emerald-800">{duplicateConfirmed ? "그래도 등록하기" : "이 위치에 등록하기"}</button>
          </section>
        </div>
      )}

      {selectedMarker && (
        <div
          className="absolute inset-0 z-20 bg-slate-950/10 text-left"
          onClick={() => { setSelectedMarker(null); setSelectedMarkerId(null); setFeedbackMessage(null); }}
          role="dialog"
          aria-label="시설 상세"
        >
          <span className="glass absolute left-4 right-4 top-28 transform-none rounded-[2rem] p-6 shadow-2xl sm:left-6 sm:right-auto sm:w-[22rem]">
            <span className="flex items-start justify-between">
              <span>
              <span className="flex items-center gap-2">
                <span className={`glass inline-flex h-7 items-center rounded-full border px-3 text-[11px] font-bold ${selectedMarker.status === "pending" ? "border-slate-300/80 text-slate-600" : "border-emerald-300/80 text-emerald-700"}`}>
                  {selectedMarker.status === "pending" ? "검증 중" : "확정"}
                </span>
                <span className="glass inline-flex h-7 items-center rounded-full border border-white/80 px-3 text-[11px] font-semibold text-slate-500">{selectedMarker.yes_count + selectedMarker.no_count}명 참여</span>
              </span>
                <span className="mt-2 block text-2xl font-semibold">{selectedMarker.category_name}</span>
                <span className="mt-1 block text-xs text-slate-500">내 위치에서 {selectedDistance ? `${selectedDistance}m` : "거리 확인 중"}</span>
                <span className="mt-1 block text-xs text-slate-500">최초 등록자 · {selectedMarker.creator_nickname ?? "알 수 없음"}{selectedMarker.creator_title ? ` · ${selectedMarker.creator_title}` : ""}</span>
              </span>
            </span>
            <button aria-label="댓글 보기" onClick={(event) => { event.stopPropagation(); void openComments(selectedMarker); }} className="glass absolute right-6 top-6 flex h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2 text-slate-700">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 5.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H11l-4.5 3v-3H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z" /><path d="M7.5 10h9M7.5 13h6" /></svg>
              {selectedMarker.comment_count > 0 && <span className="text-[11px] font-bold">{selectedMarker.comment_count > 99 ? "99+" : selectedMarker.comment_count}</span>}
            </button>
            <span className="mt-5 block text-sm leading-6 text-slate-600">
              {selectedMarker.is_content_hidden ? "신고가 누적되어 설명과 사진이 숨겨졌습니다." : selectedMarker.description ?? "아직 등록 설명이 없습니다."}
            </span>
            {!selectedMarker.is_content_hidden && (selectedMarker.photo_url ?? markerPhotoUrl(selectedMarker.photo_path)) && (
              // User-uploaded Supabase URLs are rendered directly to avoid an image proxy dependency.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={selectedMarker.photo_url ?? markerPhotoUrl(selectedMarker.photo_path) ?? undefined} alt={`${selectedMarker.category_name} 시설 사진`} className="mt-4 h-40 w-full rounded-xl object-cover" loading="lazy" />
            )}
            <button onClick={(event) => { event.stopPropagation(); void openDirections(selectedMarker); }} className="glass mt-4 flex w-full items-center justify-center rounded-xl px-4 py-3 text-sm font-bold text-slate-800">바로 길찾기</button>
            <span className="mt-5 grid grid-cols-2 gap-2 text-center text-xs">
              <span className="rounded-xl bg-emerald-50 px-3 py-3 text-emerald-800"><b className="block text-lg">{selectedMarker.yes_count}</b>있었다</span>
              <span className="rounded-xl bg-slate-100 px-3 py-3 text-slate-600"><b className="block text-lg">{selectedMarker.no_count}</b>없었다</span>
            </span>
            {(!selectedMarker.is_owner || isAdmin) && <span className="mt-4 grid grid-cols-2 gap-2">
              <button disabled={feedbackBusy} onClick={(event) => { event.stopPropagation(); void submitFeedback(selectedMarker, true); }} className="relative rounded-xl bg-emerald-700 px-3 py-3 text-sm font-bold text-white transition-transform active:scale-95">있었어요</button>
              <button disabled={feedbackBusy} onClick={(event) => { event.stopPropagation(); void submitFeedback(selectedMarker, false); }} className="relative rounded-xl bg-slate-200 px-3 py-3 text-sm font-bold text-slate-700 transition-transform active:scale-95">없었어요</button>
            </span>}
            {feedbackMessage && <span className="mt-3 block text-center text-xs font-semibold text-emerald-700">{feedbackMessage}</span>}
            {isAuthenticated && <button onClick={(event) => { event.stopPropagation(); setReportMarker(selectedMarker); }} className="mt-3 w-full text-xs font-semibold text-slate-500">정보가 잘못됐어요</button>}
          </span>
        </div>
      )}

      {commentsOpen && selectedMarker && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/25 px-4" onClick={() => setCommentsOpen(false)}>
          <section className="glass w-full max-w-md rounded-[2rem] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">현장 이야기</p><h2 className="mt-1 text-xl font-bold">유저 댓글</h2></div>
              <button aria-label="댓글 창 닫기" onClick={() => setCommentsOpen(false)} className="grid h-11 w-11 place-items-center rounded-full bg-[#ff5f57] text-xl leading-none text-white">×</button>
            </div>
            <div className="mt-5 max-h-56 space-y-3 overflow-y-auto">
              {comments.length === 0 && <p className="rounded-xl bg-white/60 px-4 py-5 text-center text-sm text-slate-500">첫 댓글을 남겨보세요.</p>}
              {comments.map((comment) => <div key={comment.id} className="rounded-xl bg-white/60 px-4 py-3"><p className="text-xs font-bold text-slate-700">{comment.nickname ?? "사용자"}{comment.title ? ` · ${comment.title}` : ""}</p><p className="mt-1 text-sm leading-5 text-slate-700">{comment.body}</p></div>)}
            </div>
            <textarea value={commentBody} onChange={(event) => setCommentBody(event.target.value)} maxLength={500} placeholder="현장 정보를 댓글로 남겨주세요" className="mt-4 min-h-20 w-full resize-none rounded-xl border border-white/80 bg-white/70 px-4 py-3 text-sm outline-none focus:border-emerald-600" />
            {commentError && <p className="mt-2 text-xs font-semibold text-rose-600">{commentError}</p>}
            <button onClick={() => void submitComment()} className="mt-3 w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white">댓글 등록</button>
          </section>
        </div>
      )}


      {myMarkersOpen && (
        <div className="absolute inset-0 z-30 flex items-end bg-slate-950/20 sm:items-center sm:justify-center" onClick={() => setMyMarkersOpen(false)}>
          <section className="glass max-h-[75vh] w-full overflow-y-auto rounded-t-[2rem] p-6 shadow-2xl sm:max-w-md sm:rounded-[2rem]" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-semibold">내 제보</h2>
              <button aria-label="내 제보 닫기" onClick={() => setMyMarkersOpen(false)} className="grid h-11 w-11 place-items-center rounded-full bg-[#ff5f57] text-xl leading-none text-white shadow-sm hover:bg-[#e94d45]">×</button>
            </div>
            <div className="mt-5 space-y-3">
              {myMarkers.length === 0 && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">아직 등록한 시설이 없습니다.</p>}
              {myMarkers.map((marker) => (
                <div key={marker.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="font-semibold" style={{ color: marker.category_color }}>{marker.category_name}</p><p className="mt-1 text-xs text-slate-500">{marker.description ?? "설명 없음"}</p></div>
                    <span className="text-xs font-semibold text-slate-500">{marker.status === "pending" ? "검증 중" : marker.status === "confirmed" ? "확정" : "삭제"}</span>
                  </div>
                  {marker.status === "pending" && <button type="button" aria-label={`${marker.category_name} 제보 삭제`} onClick={() => void deleteMyMarker(marker.id)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-sm font-bold text-red-600 hover:bg-red-100">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
                    제보 삭제
                  </button>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {reportMarker && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/30 px-5" onClick={() => setReportMarker(null)}>
          <section className="glass w-full max-w-sm rounded-[1.5rem] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <h2 className="text-xl font-semibold">정보 신고</h2>
            <p className="mt-2 text-sm text-slate-500">어떤 문제가 있나요?</p>
            <select value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="mt-4 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm">
              <option value="not_exist">시설이 없어요</option>
              <option value="duplicate">중복 제보예요</option>
              <option value="inappropriate">부적절한 내용이에요</option>
              <option value="other">기타</option>
            </select>
            <button onClick={() => void submitReport()} className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white">신고 접수</button>
          </section>
        </div>
      )}

      {feedbackMarker && (
        <div className="glass absolute bottom-5 left-4 right-4 z-30 rounded-[1.5rem] p-5 text-slate-900 shadow-2xl sm:bottom-7 sm:left-auto sm:right-6 sm:w-[22rem]">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">현장 확인</p>
          <p className="mt-2 text-lg font-semibold">여기에 {feedbackMarker.category_name}이(가) 있었나요?</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button disabled={feedbackBusy} onClick={() => void submitFeedback(feedbackMarker, true)} className="rounded-xl bg-emerald-700 px-3 py-3 text-sm font-bold text-white">있었어요</button>
            <button disabled={feedbackBusy} onClick={() => void submitFeedback(feedbackMarker, false)} className="rounded-xl bg-white/70 px-3 py-3 text-sm font-bold text-slate-800">없었어요</button>
          </div>
          <button onClick={() => { promptedMarkersRef.current.add(feedbackMarker.id); setFeedbackMarker(null); }} className="mt-3 w-full text-xs text-white/60">모르겠어요 / 닫기</button>
          {feedbackMessage && <p className="mt-2 text-xs text-rose-300">{feedbackMessage}</p>}
        </div>
      )}

      {adOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 px-5" role="dialog" aria-label="광고">
          <div className="flex w-full max-w-md flex-col items-center gap-4">
            <Image src="/icons/prototype-ad-v3.png" alt="광고" width={800} height={1000} priority className="max-h-[72vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl" />
            <button aria-label="광고 닫기" onClick={() => setAdOpen(false)} className="grid h-12 w-12 place-items-center rounded-full bg-white text-2xl font-light text-slate-800 shadow-xl transition hover:bg-slate-100 active:scale-95">×</button>
          </div>
        </div>
      )}
    </main>
  );
}

function distanceInMeters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const earthRadius = 6371000;
  const latDelta = (lat2 - lat1) * Math.PI / 180;
  const lngDelta = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(latDelta / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(lngDelta / 2) ** 2;
  return 2 * earthRadius * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
