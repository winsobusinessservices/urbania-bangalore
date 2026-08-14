import { BrowserRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookingProvider } from "./context/BookingContext";
import { ThemeProvider } from "./context/ThemeContext";
import { VehicleProvider } from "./context/VehicleContext";
import { UserProvider } from "./context/UserContext";
import { SiteDataProvider } from "./context/SiteDataContext";
import { Layout } from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import { AdminLayout } from "./pages/AdminLayout";
import { Home } from "./pages/Home";
import { Fleet } from "./pages/Fleet";
import { VehicleDetail } from "./pages/VehicleDetail";
import { Services } from "./pages/Services";
import { Contact } from "./pages/Contact";
import { Places } from "./pages/Places";
import { Login } from "./pages/Login";
import { NotFound } from "./pages/NotFound";
import { AdminDashboard } from "./components/AdminDashboard";
import { AdminPlaces } from "./components/AdminPlaces";
import { AdminVehicles } from "./components/AdminVehicles";
import { AdminRides } from "./components/AdminRides";
import AdminServices from "./components/AdminServices";
import { AdminListing } from "./components/AdminListing";

const client = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <UserProvider>
          <VehicleProvider>
            <SiteDataProvider>
              <BookingProvider>
                <BrowserRouter>
                  <Suspense
                    fallback={
                      <main className="success wrap">
                        <p>Preparing your Vantage experience…</p>
                      </main>
                    }
                  >
                    <Routes>
                      <Route element={<Layout />}>
                        <Route path="/" element={<Home />} />
                        <Route path="/fleet" element={<Fleet />} />
                        <Route path="/fleet/:id" element={<VehicleDetail />} />
                        <Route path="/services" element={<Services />} />
                        <Route path="/contact" element={<Contact />} />
                        <Route path="/places" element={<Places />} />
                        <Route path="/login" element={<Login />} />
                        <Route path="*" element={<NotFound />} />
                      </Route>
                      <Route
                        path="/admin"
                        element={
                          <ProtectedRoute>
                            <AdminLayout />
                          </ProtectedRoute>
                        }
                      >
                        <Route index element={<AdminDashboard />} />
                        {/* <Route path="bookings" element={<AdminRides />} /> */}
                        <Route path="vehicles" element={<AdminVehicles />} />
                        <Route path="destinations" element={<AdminPlaces />} />
                        <Route path="services" element={<AdminServices />} />
                        <Route path=":section" element={<AdminListing />} />
                      </Route>
                    </Routes>
                  </Suspense>
                </BrowserRouter>
              </BookingProvider>
            </SiteDataProvider>
          </VehicleProvider>
        </UserProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
