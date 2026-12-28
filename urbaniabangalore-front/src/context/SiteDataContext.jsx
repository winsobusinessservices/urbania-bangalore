import { createContext, useContext, useState, useEffect, useMemo } from "react";
import { api } from "../lib/api";
import { reviews as staticReviews, contactFaqs as staticFaqs } from "../data";

const SiteDataContext = createContext(null);

export function SiteDataProvider({ children }) {
  const [vehicles, setVehicles] = useState([]);
  const [places, setPlaces] = useState([]);
  const [services, setServices] = useState([]);
  // FAQs/reviews come from the API; the static copies in ../data are only a fallback if the API is unreachable.
  const [reviews, setReviews] = useState(staticReviews);
  const [faqs, setFaqs] = useState(staticFaqs);
  const [loading, setLoading] = useState(true);

  const fetchAll = async (attempt = 0) => {
    try {
      const [vRes, pRes, sRes] = await Promise.all([
        api.get("/api/vehicles"),
        api.get("/api/places"),
        api.get("/api/services"),
      ]);
      setVehicles(vRes.data.data || []);
      setPlaces(pRes.data.data || []);
      setServices(sRes.data.data || []);
      setLoading(false);
    } catch (err) {
      console.error("Failed to fetch site data:", err);
      // API may be starting up or briefly down: retry a few times so menus fill in without a manual reload
      if (attempt < 5) setTimeout(() => fetchAll(attempt + 1), 2000 * (attempt + 1));
      else setLoading(false);
    }
  };

  const fetchContent = async () => {
    const [rv, fq] = await Promise.allSettled([api.get("/api/reviews"), api.get("/api/faqs")]);
    if (rv.status === "fulfilled" && rv.value.data?.data?.length)
      setReviews(rv.value.data.data.map((r) => [r.initials, r.name, r.trip, r.text]));
    if (fq.status === "fulfilled" && fq.value.data?.data?.length)
      setFaqs(fq.value.data.data.map((f) => [f.question, f.answer]));
  };

  useEffect(() => {
    fetchAll();
    fetchContent();
  }, []);

  const value = useMemo(
    () => ({
      vehicles,
      places,
      services,
      reviews,
      faqs,
      loading,
      setVehicles,
      setPlaces,
      setServices,
      refresh: () => fetchAll(),
    }),
    [vehicles, places, services, reviews, faqs, loading]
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
