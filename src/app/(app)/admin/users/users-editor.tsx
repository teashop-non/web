"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setUserRole } from "@/lib/actions/users";
import { actionErrorText } from "@/lib/form-error";
import { useToast } from "@/components/toast";
import { ROLE_LABEL, ROLE_HINT } from "@/lib/labels";

type User = { id: string; email: string; display_name: string | null; role: keyof typeof ROLE_LABEL; created_at: string };

export function UsersEditor({ users, meId }: { users: User[]; meId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function change(u: User, role: string) {
    setError(null);
    start(async () => {
      const r = await setUserRole({ user_id: u.id, role });
      if (!r.ok) return setError(actionErrorText(r));
      toast.show(`✓ ${u.display_name || u.email} 改成${ROLE_LABEL[role as User["role"]]}`);
      router.refresh();
    });
  }

  return (
    <div className="form-section">
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr><th>名稱 / Email</th><th>角色</th><th>可以做什麼</th><th>加入日期</th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <b>{u.display_name || u.email.split("@")[0]}</b>
                  {u.id === meId && <span className="m-tag" style={{ marginLeft: 6 }}>你</span>}
                  <div className="muted" style={{ fontSize: "0.8462rem" }}>{u.email}</div>
                </td>
                <td>
                  <select
                    className="form-select"
                    style={{ width: "auto" }}
                    value={u.role}
                    disabled={pending || u.id === meId}
                    title={u.id === meId ? "不能改自己的角色" : undefined}
                    onChange={(e) => change(u, e.target.value)}
                    aria-label={`${u.email} 的角色`}
                  >
                    {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </td>
                <td className="muted">{ROLE_HINT[u.role]}</td>
                <td className="muted">{u.created_at.slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p className="form-error" style={{ marginTop: 8 }}>{error}</p>}
      {toast.node}
    </div>
  );
}
