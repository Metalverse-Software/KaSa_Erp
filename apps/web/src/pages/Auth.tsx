import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Coffee, Moon, Shirt, Sun } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import type { Me } from "../lib/types";
import { Button, Input, Toggle, cx } from "../components/ui";
import { Logo } from "../components/Layout";
import { toast } from "../components/toast";

function Shell({ children }: { children: ReactNode }) {
  const { dark, toggle } = useTheme();
  return (
    <div className="min-h-full grid lg:grid-cols-2">
      <div className="hidden lg:flex relative overflow-hidden bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 text-white p-12 flex-col justify-between">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-white/10" />
        <div className="absolute -left-16 bottom-10 size-72 rounded-full bg-black/10" />
        <div className="relative flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-white text-brand-600 grid place-items-center font-black text-xl">K</div>
          <span className="text-2xl font-extrabold">KaSa</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight">Masadan mutfağa, kasadan rapora tek ekran.</h2>
          <p className="mt-4 text-white/80 text-lg">Dokunmatik kasada hızlı satış, reçeteyle otomatik stok düşümü ve gün sonu raporu. Tablette, telefonda ve dokunmatik ekranda çalışır.</p>
        </div>
        <p className="relative text-white/60 text-sm">Cafe · Restoran · Mağaza</p>
      </div>
      <div className="flex flex-col p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <Logo className="lg:invisible" />
          <button onClick={toggle} className="size-11 grid place-items-center rounded-xl hover:bg-surface-3" aria-label="Tema">
            {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </button>
        </div>
        <div className="flex-1 grid place-items-center py-10">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { setSession } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ email: "", password: "" });
  const [tenants, setTenants] = useState<{ slug: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent | null, tenant?: string) {
    e?.preventDefault();
    setBusy(true);
    try {
      const r = await api<Me & { chooseTenant?: { slug: string; name: string }[] }>("/auth/login", { body: { ...f, tenant } });
      if (r.chooseTenant) return setTenants(r.chooseTenant);
      setSession(r);
      nav("/");
    } catch (err) {
      toast.err(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <h1 className="text-3xl font-extrabold tracking-tight">Tekrar hoş geldin</h1>
      <p className="text-ink-mute mt-1 mb-8">Hesabına giriş yap.</p>
      {tenants ? (
        <div className="space-y-2">
          <p className="text-sm text-ink-soft mb-2">Bu e-posta birden fazla işletmede kayıtlı. Hangisine gireceksin?</p>
          {tenants.map((t) => (
            <Button key={t.slug} variant="secondary" size="lg" className="w-full justify-start" onClick={() => submit(null, t.slug)}>{t.name}</Button>
          ))}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Input label="E-posta" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <Input label="Şifre" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <Button size="lg" className="w-full" loading={busy}>Giriş yap</Button>
        </form>
      )}
      <p className="text-sm text-ink-mute mt-8 text-center">
        İşletmen henüz kayıtlı değil mi? <Link to="/kayit" className="text-brand-600 dark:text-brand-400 font-semibold">Ücretsiz hesap aç</Link>
      </p>
    </Shell>
  );
}

export function RegisterPage() {
  const { setSession } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ businessName: "", businessType: "RESTAURANT" as "RESTAURANT" | "RETAIL", name: "", email: "", password: "", starterData: true });
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      setSession(await api<Me>("/auth/register", { body: f }));
      toast.ok("İşletmen hazır, hoş geldin!");
      nav("/");
    } catch (err) {
      toast.err(err);
    } finally {
      setBusy(false);
    }
  }

  const types = [
    { v: "RESTAURANT" as const, label: "Cafe / Restoran", icon: Coffee },
    { v: "RETAIL" as const, label: "Mağaza / Giyim", icon: Shirt },
  ];
  return (
    <Shell>
      <h1 className="text-3xl font-extrabold tracking-tight">İşletmeni oluştur</h1>
      <p className="text-ink-mute mt-1 mb-6">Bir dakikada satışa başla.</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {types.map(({ v, label, icon: Icon }) => (
            <button
              type="button" key={v} onClick={() => setF({ ...f, businessType: v })}
              className={cx("rounded-xl border-2 p-3 text-left transition", f.businessType === v ? "border-brand-500 bg-brand-500/5" : "border-line hover:border-ink-mute")}
            >
              <Icon className={cx("size-6 mb-2", f.businessType === v ? "text-brand-500" : "text-ink-mute")} />
              <span className="text-sm font-semibold">{label}</span>
            </button>
          ))}
        </div>
        <Input label="İşletme adı" required value={f.businessName} onChange={(e) => setF({ ...f, businessName: e.target.value })} />
        <Input label="Adın soyadın" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Input label="E-posta" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Input label="Şifre" type="password" minLength={6} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} hint="En az 6 karakter" />
        <Toggle checked={f.starterData} onChange={(v) => setF({ ...f, starterData: v })} label="Örnek ürün ve masalarla başla" hint="Sonradan düzenleyebilir veya silebilirsin." />
        <Button size="lg" className="w-full" loading={busy}>Hesabı oluştur</Button>
      </form>
      <p className="text-sm text-ink-mute mt-6 text-center">
        Zaten hesabın var mı? <Link to="/giris" className="text-brand-600 dark:text-brand-400 font-semibold">Giriş yap</Link>
      </p>
    </Shell>
  );
}
