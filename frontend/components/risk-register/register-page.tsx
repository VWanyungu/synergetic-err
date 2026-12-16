"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ActiveFilters, MoreMenu, PageHeader, SearchBar, type Chip } from "@/components/risk-register/controls";
import { FilterButton, FilterPanel, MITIGATION, ORDERS } from "@/components/risk-register/filter-panel";
import { currentMonth, monthLabel } from "@/components/risk-register/filter-menus";
import { BulkUpdateDialog } from "@/components/risk-register/bulk-update-dialog";
import { RiskTable } from "@/components/risk-register/risk-table";
import { RisksEmpty } from "@/components/risks/risks-empty";
import { RegisterFooter } from "@/components/risk-register/register-footer";
import { DEFAULT_FILTERS, statusFiltered, toQuery, useRiskRegister, type RegisterFilters } from "@/hooks/queries/use-risk-register";
import { useDivisions, useRegisters } from "@/hooks/queries/use-registers";
import { useRiskFormOptions } from "@/hooks/queries/use-create-risk";
import { usePeriod } from "@/contexts/period-context";
import { useDepartments } from "@/hooks/queries/use-risks";
import { useMe } from "@/hooks/queries/use-me";
import { isDivisionLead } from "@/lib/roles";
import { readSavedRegister, saveRegister } from "@/hooks/use-register-return";

// Switching register (a department, a division) remounts the page, which would drop every filter you had on.
// The filters are parked here just before navigating and picked up by the next page.
let carried: RegisterFilters | null = null;

/**
 * One register page, two ways in. A department register lists the risks a department owns ("all" is the whole
 * enterprise); a division register lists the risks, from any department, that affect that division.
 */
export function RegisterPage({ mode, id }: { mode: "department" | "division"; id: string }) {
  const router = useRouter();
  const [panelOpen, setPanelOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const division = mode === "division";
  const { month, setMonth } = usePeriod();
  // The dashboard links here with filters already chosen (category, review, response) and every status shown.
  const params = useSearchParams();
  const pathname = usePathname();
  // Coming back from a risk's page (restore=1) reopens the register with the filters it had.
  const [state, setState] = useState<RegisterFilters>(() => carried ?? (params.has("restore") ? readSavedRegister(pathname) : null) ?? { ...DEFAULT_FILTERS, categories: params.get("category") ? [params.get("category")!] : [], status: params.get("status") === "all" ? [] : DEFAULT_FILTERS.status, reviewState: params.get("review") === "not_reviewed" ? ["not_reviewed"] : [], responses: params.get("quick") === "noMitigation" ? ["noPlan"] : params.get("response") ? [params.get("response")!] : [] });
  useEffect(() => {
    carried = null;
  }, []);
  useEffect(() => saveRegister(pathname, state), [pathname, state]);
  // Go to another register, keeping the filters that were on.
  const switchTo = (href: string) => {
    carried = { ...state, page: 1 };
    router.push(href);
  };
  // A department register's department comes from the route ("all" means none). On a division register it is an ordinary filter.
  const routeDepartment = division ? "" : id === "all" ? "" : id;
  // Division registers and the all-departments register filter by several departments; one department's register is that department.
  const multiDepartment = division || !routeDepartment;
  const filters = { ...state, departmentId: routeDepartment, departmentIds: multiDepartment ? state.departmentIds : [], divisionId: division ? id : "", month };
  const departments = useDepartments();
  const owners = useRiskFormOptions();
  const me = useMe().data;
  const leadOnly = !!me && isDivisionLead(me.roles.map((r) => r.role));
  const registers = useRegisters();
  const divisions = useDivisions();
  // A Risk Champion has exactly one register and one division: their own. They are fixed, not filters to drop.
  const list = division ? divisions : registers;
  const own = list.data?.length === 1 ? list.data[0]!.id : null;
  const base = division ? "/risks/division" : "/risks/register";
  useEffect(() => {
    if (own && id !== own) router.replace(`${base}/${own}`);
  }, [own, id, base, router]);
  const register = useRiskRegister(filters);
  const data = register.data;
  const nameOf = (unitId: string, isDivision: boolean = division) =>
    (isDivision ? divisions.data : departments.data)?.find((d) => d.id === unitId)?.name ?? "…";
  const registerName = division ? `${nameOf(id, true)} division` : routeDepartment ? `${nameOf(routeDepartment, false)} register` : "All departments";
  const departmentId = routeDepartment;

  // Any filter change goes back to page 1, unless it is the page change itself.
  const change = ({ month: m, departmentId: d, ...patch }: Partial<RegisterFilters>) => {
    if (m !== undefined) setMonth(m);
    // On a department register the department is the register being viewed, so picking another opens that register.
    if (d !== undefined && !multiDepartment) switchTo(`/risks/register/${d || "all"}`);
    setState((f) => ({ ...f, page: 1, ...patch }));
  };

  const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  const chips: Chip[] = [
    ...(division
      ? [{ id: "division", label: `Division: ${nameOf(id, true)}`, onRemove: own ? undefined : () => router.push("/risks") }]
      : departmentId
        ? [{ id: "register", label: `Register: ${registerName.replace(/ register$/, "")}`, onRemove: own ? undefined : () => router.push("/risks/register/all") }]
        : []),
    ...(filters.departmentIds.length ? [{ id: "department", label: `Department: ${filters.departmentIds.map((d) => nameOf(d, false)).join(", ")}`, onRemove: () => change({ departmentIds: [] }) }] : []),
    ...(statusFiltered(filters.status) ? [{ id: "status", label: `Status: ${filters.status.map(cap).join(", ")}`, onRemove: () => change({ status: [] }) }] : []),
    ...(filters.rating.length ? [{ id: "rating", label: `Rating: ${filters.rating.map(cap).join(", ")}`, onRemove: () => change({ rating: [] }) }] : []),
    ...(filters.month ? [{ id: "month", label: `Snapshot: ${monthLabel(filters.month)}`, onRemove: () => change({ month: "" }) }] : []),
    ...(filters.reviewState.length === 1
      ? [{ id: "review", label: `${filters.reviewState[0] === "reviewed" ? "Reviewed" : "Not reviewed"}: ${monthLabel(filters.month || currentMonth())}`, onRemove: () => change({ reviewState: [] }) }]
      : []),
    ...(filters.responses.length ? [{ id: "mitigation", label: `Mitigation: ${filters.responses.map((r) => MITIGATION.find((m) => m.id === r)?.name ?? r).join(", ")}`, onRemove: () => change({ responses: [] }) }] : []),
    ...(filters.ownerIds.length ? [{ id: "owner", label: `Owner: ${filters.ownerIds.map((o) => owners.data?.owners.find((x) => x.id === o)?.name ?? "…").join(", ")}`, onRemove: () => change({ ownerIds: [] }) }] : []),
    ...(filters.categories.length ? [{ id: "category", label: `Category: ${filters.categories.join(", ")}`, onRemove: () => change({ categories: [] }) }] : []),
    ...(filters.sort !== DEFAULT_FILTERS.sort ? [{ id: "order", label: `Order: ${ORDERS.find((o) => o.id === filters.sort)?.name ?? filters.sort}`, onRemove: () => change({ sort: DEFAULT_FILTERS.sort }) }] : []),
    ...(filters.q ? [{ id: "q", label: `Search: ${filters.q}`, onRemove: () => change({ q: "" }) }] : []),
  ];
  const clearAll = () => {
    change({ status: [], quick: [], responses: [], rating: [], month: "", reviewState: [], ownerIds: [], q: "", categories: [], sort: DEFAULT_FILTERS.sort, departmentIds: [] });
    if (!division && departmentId && !own) router.push("/risks/register/all");
  };

  const hasFilters = chips.length > 0;
  // Fixed chips (the register being viewed) and the search text are not what the Filters panel controls.
  const activeCount = chips.filter((c) => c.onRemove && !["register", "division", "q"].includes(c.id)).length;
  const from = data ? (data.page - 1) * data.perPage + 1 : 0;
  const to = data ? Math.min(data.page * data.perPage, data.total) : 0;
  const noun = data?.total === 1 ? "risk" : "risks";
  const summary = `Showing ${from === to ? from : `${from} to ${to}`} of ${data?.total} ${noun}`;

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        kind={mode}
        canCreate={!leadOnly}
        onBulk={leadOnly ? undefined : () => setBulkOpen(true)}
        name={division ? nameOf(id, true) : routeDepartment ? nameOf(routeDepartment, false) : "All departments"}
        switcher={
          division
            ? (divisions.data?.length ?? 0) > 1 ? { items: divisions.data!.map((d) => ({ id: d.id, name: d.name })), selectedId: id, onSelect: (next) => switchTo(`/risks/division/${next}`) } : undefined
            : (registers.data?.length ?? 0) > 1 ? { items: [{ id: "", name: "All departments" }, ...registers.data!.map((d) => ({ id: d.id, name: d.name }))], selectedId: routeDepartment, onSelect: (next) => switchTo(`/risks/register/${next || "all"}`) } : undefined
        }
      />
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <SearchBar value={filters.q} onSearch={(q) => change({ q })} />
        </div>
        <FilterButton open={panelOpen} count={activeCount} onClick={() => setPanelOpen((o) => !o)} />
        <MoreMenu canCreate={!leadOnly} onBulk={leadOnly ? undefined : () => setBulkOpen(true)} />
      </div>
      {panelOpen && (
        <FilterPanel
          filters={filters}
          onChange={change}
          categories={data?.facets.categories ?? []}
          owners={owners.data?.owners ?? []}
          departments={(departments.data ?? []).map((d) => ({ id: d.id, name: d.name }))}
          mitigation={filters.responses}
          onMitigation={(responses) => change({ responses })}
          multiDepartment={multiDepartment}
          onClear={clearAll}
          onClose={() => setPanelOpen(false)}
          canClear={activeCount > 0}
          count={activeCount}
        />
      )}
      <ActiveFilters chips={chips} onClearAll={clearAll} />
      {bulkOpen && <BulkUpdateDialog query={toQuery(filters)} onClose={() => setBulkOpen(false)} />}

      {register.isError ? (
        <p className="text-[14px] text-danger-fg">{register.error.message}</p>
      ) : (
        <>
          <RiskTable
            data={data}
            loading={register.isPending}
            filters={filters}
            onChange={change}
            empty={
              hasFilters ? (
                <p className="border-b border-line py-10 text-center text-[14px] text-ink-muted">
                  No risks match these filters.{" "}
                  <button type="button" className="cursor-pointer font-medium text-brand hover:underline" onClick={clearAll}>
                    Clear filters
                  </button>
                </p>
              ) : (
                <RisksEmpty />
              )
            }
          />
          {data && data.total > 0 && (
            <RegisterFooter summary={summary} page={filters.page} perPage={filters.perPage} total={data.total} onPage={(page) => setState((f) => ({ ...f, page }))} onPerPage={(perPage) => setState((f) => ({ ...f, perPage, page: 1 }))} />
          )}
        </>
      )}
    </div>
  );
}
