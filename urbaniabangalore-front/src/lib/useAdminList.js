import { useCallback, useEffect, useState } from "react";
import { api, apiError } from "./api";
import { useSiteData } from "../context/SiteDataContext";

// Loads an admin list (all records, including inactive ones). `reload` refreshes this list
// and the public site data, so edits show up on the website right away.
export function useAdminList(path) {
  const { refresh } = useSiteData();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get(path);
      setItems(res.data.data || []);
      setError("");
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  const reload = useCallback(async () => {
    await load();
    await refresh();
  }, [load, refresh]);

  return { items, loading, error, reload };
}
