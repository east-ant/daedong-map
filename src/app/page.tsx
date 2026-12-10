import MapExplorer from "./map-explorer";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ "location-consent"?: string }> }) {
  const params = await searchParams;
  const consent = params["location-consent"];
  const initialLocationConsent = consent === "granted" ? true : consent === "declined" ? false : null;
  return <MapExplorer initialLocationConsent={initialLocationConsent} />;
}
