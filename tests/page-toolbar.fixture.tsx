import { CalendarDays, CircleAlert, Clock, ListFilter } from "lucide-react";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { FloatingHeader, HeaderBrand } from "../src/components/ui/header";
import {
  PageToolbar,
  PageToolbarButton,
  PageToolbarCount,
  PageToolbarSearch,
  PageToolbarSelect,
} from "../src/components/ui/page-toolbar";
import { ProfilePill } from "../src/components/ui/profile-pill";

const RANGES = [
  { value: "day", label: "Today", icon: <CalendarDays /> },
  { value: "hour", label: "Last hour", icon: <Clock /> },
  { value: "quarter", label: "Last three months" },
];

const REQUESTS = Array.from({ length: 60 }, (_, row) => `Request ${row + 1}`);

function Fixture() {
  const [range, setRange] = useState<(typeof RANGES)[number]["value"]>("day");
  const [errors, setErrors] = useState(false);
  const [filters, setFilters] = useState(0);
  return (
    <>
      <FloatingHeader
        brand={<HeaderBrand label="Fleet" />}
        end={<ProfilePill username="fern" status="online" self />}
      />
      <main className="px-4">
        <PageToolbar label="Find requests">
          <PageToolbarSearch aria-label="Search requests" />
          <PageToolbarSelect
            label="Time range"
            options={RANGES}
            value={range}
            onValueChange={setRange}
          />
          <PageToolbarButton
            aria-label="Errors only"
            aria-pressed={errors}
            onClick={() => setErrors(!errors)}
          >
            <CircleAlert aria-hidden="true" />
          </PageToolbarButton>
          <PageToolbarButton onClick={() => setFilters(filters + 6)}>
            <ListFilter aria-hidden="true" />
            <span className="sr-only">Filters</span>
            <PageToolbarCount count={filters} label={`${filters} set`} />
          </PageToolbarButton>
        </PageToolbar>
        {/* Errors only leaves one row, so the page stops scrolling. */}
        {REQUESTS.slice(0, errors ? 1 : undefined).map((request) => (
          <p key={request} className="py-2">
            {request}
          </p>
        ))}
      </main>
    </>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
