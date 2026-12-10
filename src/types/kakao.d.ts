declare global {
  interface KakaoLatLng {
    getLat(): number;
    getLng(): number;
  }

  interface KakaoBounds {
    getSouthWest(): KakaoLatLng;
    getNorthEast(): KakaoLatLng;
  }

  interface KakaoMap {
    getBounds(): KakaoBounds;
    setCenter(position: KakaoLatLng): void;
    setLevel(level: number): void;
    getLevel(): number;
    getCenter(): KakaoLatLng;
  }

  interface KakaoMarker {
    setMap(map: KakaoMap | null): void;
    setPosition(position: KakaoLatLng): void;
  }

  interface KakaoCustomOverlay {
    setMap(map: KakaoMap | null): void;
    setPosition(position: KakaoLatLng): void;
  }

  interface KakaoMarkerOptions {
    map?: KakaoMap;
    position: KakaoLatLng;
    title?: string;
    image?: unknown;
  }

  interface KakaoMapNamespace {
    Map: new (container: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMap;
    Marker: new (options: KakaoMarkerOptions) => KakaoMarker;
    CustomOverlay: new (options: { map?: KakaoMap; position: KakaoLatLng; content: HTMLElement; xAnchor?: number; yAnchor?: number; zIndex?: number }) => KakaoCustomOverlay;
    LatLng: new (lat: number, lng: number) => KakaoLatLng;
    MarkerImage: new (src: string, size: unknown, options?: unknown) => unknown;
    Size: new (width: number, height: number) => unknown;
    Point: new (x: number, y: number) => unknown;
    event: {
      addListener(target: KakaoMap | KakaoMarker, type: string, handler: (event?: { latLng: KakaoLatLng }) => void): void;
    };
    load(callback: () => void): void;
  }

  interface KakaoNamespace {
    maps: KakaoMapNamespace;
  }

  interface Window {
    kakao: KakaoNamespace;
  }
}

export {};
