import { createContext, useContext, useState, useEffect, useMemo } from "react";
import { api } from "../lib/api";

const SiteDataContext = createContext(null);

export function SiteDataProvider({ children }) {
  const [vehicles, setVehicles] = useState([]);
  const [places, setPlaces] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchAll = async () => {
    try {
      const [vRes, pRes, sRes] = await Promise.all([
        api.get("/api/vehicles"),
        api.get("/api/places"),
        api.get("/api/services"),
      ]);
      setVehicles(vRes.data.data || []);
      setPlaces(pRes.data.data || []);
      setServices(sRes.data.data || []);
    } catch (err) {
      console.error("Failed to fetch site data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const value = useMemo(
    () => ({
      vehicles,
      places,
      services,
      loading,
      setVehicles,
      setPlaces,
      setServices,
      refresh: fetchAll,
    }),
    [vehicles, places, services, loading]
  );

  return (
    <SiteDataContext.Provider value={value}>
      {children}
    </SiteDataContext.Provider>
  );
}

export function useSiteData() {
  const context = useContext(SiteDataContext);
  if (!context) {
    throw new Error("useSiteData must be used within SiteDataProvider");
  }
  return context;
}
