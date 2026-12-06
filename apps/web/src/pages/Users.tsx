import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, Plus, Shield, UserRound } from "lucide-react";
import { PERMISSIONS, type Permission } from "@kasa/shared";
import { api } from "../lib/api";
import { Badge, Button, Input, Modal, PageHeader, Segmented, Select, Spinner, Toggle } from "../components/ui";
import { toast } from "../components/toast";

type Role = { id: string; name: string; permissions: string[]; _count: { users: number } };
type User = { id: string; name: string; email: string; isOwner: boolean; active: boolean; roleId: string; role: { name: string } };

export function UsersPage() {
  const [tab, setTab] = useState<"users" | "roles">("users");
  const [editUser, setEditUser] = useState<Partial<User> | null>(null);
  const [editRole, setEditRole] = useState<Partial<Role> | null>(null);
  const users = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users") });
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => api<Role[]>("/roles") });

  return (
    <>
      <PageHeader
        title="Kullanıcılar"
        subtitle="Personel hesapları ve rol bazlı yetkiler"
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => (tab === "users" ? setEditUser({ active: true, roleId: roles.data?.[1]?.id }) : setEditRole({ name: "", permissions: [] }))}>
            {tab === "users" ? "Yeni kullanıcı" : "Yeni rol"}
          </Button>
        }
      />
      <Segmented className="mb-5" value={tab} onChange={setTab} options={[{ value: "users", label: "Kullanıcılar" }, { value: "roles", label: "Roller & yetkiler" }]} />

      {tab === "users" ? (
        users.isLoading ? <Spinner /> : (
          <div className="card divide-y divide-line">
            {users.data?.map((u) => (
              <button key={u.id} onClick={() => setEditUser(u)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-3/50">
                <div className="size-11 rounded-full bg-surface-3 grid place-items-center">
                  {u.isOwner ? <Crown className="size-5 text-brand-500" /> : <UserRound className="size-5 text-ink-mute" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{u.name}</p>
                  <p className="text-xs text-ink-mute truncate">{u.email}</p>
                </div>
                {!u.active && <Badge tone="red">Pasif</Badge>}
                <Badge tone={u.isOwner ? "brand" : "neutral"}>{u.isOwner ? "Firma sahibi" : u.role.name}</Badge>
              </button>
            ))}
          </div>
        )
      ) : roles.isLoading ? <Spinner /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {roles.data?.map((r) => (
            <button key={r.id} onClick={() => setEditRole(r)} className="card p-5 text-left hover:border-ink-mute">
              <div className="flex items-center justify-between mb-3">
                <Shield className="size-5 text-brand-500" />
                <span className="text-xs text-ink-mute">{r._count.users} kullanıcı</span>
              </div>
              <p className="font-bold text-lg">{r.name}</p>
              <p className="text-sm text-ink-mute mt-1">{r.permissions.length} yetki</p>
            </button>
          ))}
        </div>
      )}

      {editUser && <UserModal u={editUser} roles={roles.data ?? []} onClose={() => setEditUser(null)} />}
      {editRole && <RoleModal r={editRole} onClose={() => setEditRole(null)} />}
    </>
  );
}

function UserModal({ u, roles, onClose }: { u: Partial<User>; roles: Role[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ name: u.name ?? "", email: u.email ?? "", roleId: u.roleId ?? roles[0]?.id ?? "", password: "", active: u.active ?? true });
  const m = useMutation({
    mutationFn: () => {
      const body = { ...f, password: f.password || undefined };
      return u.id ? api(`/users/${u.id}`, { method: "PUT", body }) : api("/users", { body });
    },
    onSuccess: () => {
      toast.ok("Kaydedildi");
      qc.invalidateQueries({ queryKey: ["users"] });
      qc.invalidateQueries({ queryKey: ["roles"] });
      onClose();
    },
    onError: toast.err,
  });
  return (
    <Modal open onClose={onClose} size="sm" title={u.id ? u.name : "Yeni kullanıcı"} footer={<Button loading={m.isPending} onClick={() => m.mutate()}>Kaydet</Button>}>
      <div className="space-y-4">
        <Input label="Ad soyad" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Input label="E-posta" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        {!u.isOwner && (
          <Select label="Rol" value={f.roleId} onChange={(e) => setF({ ...f, roleId: e.target.value })}>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        )}
        <Input label={u.id ? "Yeni şifre (boş bırakırsan değişmez)" : "Şifre"} type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        {!u.isOwner && <Toggle checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="Aktif" hint="Pasif kullanıcı giriş yapamaz." />}
      </div>
    </Modal>
  );
}

function RoleModal({ r, onClose }: { r: Partial<Role>; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(r.name ?? "");
  const [perms, setPerms] = useState<string[]>(r.permissions ?? []);
  const inv = () => {
    qc.invalidateQueries({ queryKey: ["roles"] });
    onClose();
  };
  const save = useMutation({
    mutationFn: () => (r.id ? api(`/roles/${r.id}`, { method: "PUT", body: { name, permissions: perms } }) : api("/roles", { body: { name, permissions: perms } })),
    onSuccess: () => { toast.ok("Kaydedildi"); inv(); },
    onError: toast.err,
  });
  const del = useMutation({ mutationFn: () => api(`/roles/${r.id}`, { method: "DELETE" }), onSuccess: inv, onError: toast.err });
  return (
    <Modal
      open onClose={onClose} title={r.id ? r.name : "Yeni rol"}
      footer={<>
        {r.id && <Button variant="danger" className="mr-auto" onClick={() => confirm("Rol silinsin mi?") && del.mutate()}>Sil</Button>}
        <Button loading={save.isPending} disabled={!name} onClick={() => save.mutate()}>Kaydet</Button>
      </>}
    >
      <div className="space-y-4">
        <Input label="Rol adı" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="rounded-2xl bg-surface-2 p-4 space-y-2">
          {(Object.keys(PERMISSIONS) as Permission[]).map((p) => (
            <Toggle key={p} checked={perms.includes(p)} onChange={(v) => setPerms((x) => (v ? [...x, p] : x.filter((y) => y !== p)))} label={PERMISSIONS[p]} />
          ))}
        </div>
        <p className="text-xs text-ink-mute">Yetki değişiklikleri kullanıcının bir sonraki girişinde veya sayfa yenilemesinde geçerli olur.</p>
      </div>
    </Modal>
  );
}
