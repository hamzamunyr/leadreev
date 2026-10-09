"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { Input, Badge } from "@/components/ui";
import { DataTable, type Column } from "@/components/DataTable";

interface OrgRow {
  id: string;
  name: string;
  created_at: number;
  plan: "free" | "standard";
  status: string;
  lead_count: number;
  website_count: number;
}

export default function AdminOrganizationsPage() {
  const router = useRouter();
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    apiFetch("/admin/organizations")
      .then(setOrgs)
      .finally(() => setLoading(false));
  }, []);

  const filtered = orgs.filter((o) => o.name.toLowerCase().includes(search.toLowerCase()));

  const columns: Column<OrgRow>[] = [
    { key: "name", header: "Organization", cell: (o) => <span className="font-medium">{o.name}</span>, sortValue: (o) => o.name },
    {
      key: "plan",
      header: "Plan",
      cell: (o) => <Badge color={o.plan === "standard" && o.status === "active" ? "green" : "gray"}>{o.plan === "standard" && o.status === "active" ? "Paying" : "Free"}</Badge>,
      sortValue: (o) => o.plan,
    },
    { key: "websites", header: "Websites", cell: (o) => o.website_count, sortValue: (o) => o.website_count, align: "right", width: "110px" },
    { key: "leads", header: "Leads", cell: (o) => o.lead_count, sortValue: (o) => o.lead_count, align: "right", width: "100px" },
    { key: "created", header: "Created", cell: (o) => new Date(o.created_at).toLocaleDateString(), sortValue: (o) => o.created_at, width: "140px" },
  ];

  return (
    <div>
      <div className="h-16 px-8 border-b border-hairline flex items-center justify-between shrink-0">
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Organizations</div>
        <Input placeholder="Search organizations" value={search} onChange={(e) => setSearch(e.target.value)} className="w-60" />
      </div>

      <div className="p-8">
        <DataTable
          columns={columns}
          data={filtered}
          getRowId={(o) => o.id}
          getRowLabel={(o) => o.name}
          onRowClick={(o) => router.push(`/admin/organizations/${o.id}`)}
          loading={loading}
          striped
          emptyMessage="No organizations found"
        />
      </div>
    </div>
  );
}
