import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { Layout, useNav } from "./components/Layout";
import { Spinner } from "./components/ui";
import { LoginPage, RegisterPage } from "./pages/Auth";
import { PosPage } from "./pages/Pos";
import { TablesPage } from "./pages/Tables";
import { KitchenPage } from "./pages/Kitchen";
import { OrdersPage } from "./pages/Orders";
import { ProductsPage } from "./pages/Products";
import { StockPage } from "./pages/Stock";
import { FinancePage } from "./pages/Finance";
import { UsersPage } from "./pages/Users";
import { SettingsPage } from "./pages/Settings";
import { MenuPage } from "./pages/Menu";

function Home() {
  const nav = useNav();
  return <Navigate to={nav[0]?.to ?? "/ayarlar"} replace />;
}

export function App() {
  const { me, loading } = useAuth();
  if (loading) return <Spinner />;
  return (
    <Routes>
      <Route path="/m/:slug" element={<MenuPage />} />
      {!me ? (
        <>
          <Route path="/kayit" element={<RegisterPage />} />
          <Route path="*" element={<LoginPage />} />
        </>
      ) : (
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="/kasa" element={<PosPage />} />
          <Route path="/kasa/:orderId" element={<PosPage />} />
          <Route path="/masalar" element={<TablesPage />} />
          <Route path="/mutfak" element={<KitchenPage />} />
          <Route path="/siparisler" element={<OrdersPage />} />
          <Route path="/urunler" element={<ProductsPage />} />
          <Route path="/stok" element={<StockPage />} />
          <Route path="/finans" element={<FinancePage />} />
          <Route path="/kullanicilar" element={<UsersPage />} />
          <Route path="/ayarlar" element={<SettingsPage />} />
          <Route path="*" element={<Home />} />
        </Route>
      )}
    </Routes>
  );
}
