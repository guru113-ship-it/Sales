import { useState } from "react";
import { Method, ReviewTools, useDialog } from "./AnalysisTools";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Box,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Database,
  Store,
  Tag,
  ChartNoAxesColumn,
  Target,
  TrendingDown,
  TrendingUp,
  ArrowRight,
  X,
  Info,
  Flag,
  Milk,
  Egg,
  Banana,
  Wheat,
  Coffee,
  Citrus,
  Package,
  ShoppingBasket,
  Layers,
  Search,
  Minus,
} from "lucide-react";
import {
  useData,
  signed,
  range,
  date,
  money,
  number,
  type Week,
  type Dataset,
  type Breakdown,
  type Evidence,
  type Product,
} from "./api";

function State({ error, retry }: { error?: string; retry: () => void }) {
  return (
    <div className="state" role="status">
      {error ? (
        <>
          {error}
          {error.startsWith("Analysis changed") ? (
            <button onClick={() => location.reload()}>Refresh</button>
          ) : (
            <button onClick={retry}>Retry</button>
          )}
        </>
      ) : (
        "Loading sales data…"
      )}
    </div>
  );
}

export default function Dashboard() {
  const { data, error, retry } = useData<Dataset[]>("datasets");
  const [id, setId] = useState(
    () => new URLSearchParams(location.search).get("dataset") || "",
  );
  const [decisions, save] = useState<Record<string, Dataset["reviews"]>>({});
  if (!data) return <State error={error} retry={retry} />;
  const ds = data.find((d) => d.id === id) ?? data[0];
  if (!ds)
    return (
      <div className="state">
        No datasets yet. Import sales or run demo setup to begin.
      </div>
    );
  return (
    <main className="wrap dashboard">
      <div className="title">
        <h1>Sales overview</h1>
        <div className="scope">
          {data.length > 1 ? (
            <div className="select">
              <Database />
              <select
                aria-label="Dataset"
                value={ds.id}
                onChange={(e) => {
                  history.replaceState(
                    null,
                    "",
                    "/?" + new URLSearchParams({ dataset: e.target.value }),
                  );
                  setId(e.target.value);
                }}
              >
                {data.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.synthetic
                      ? "Synthetic demo"
                      : data.length === 2 && data[0].synthetic
                        ? "M5 evaluation"
                        : d.id}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          ) : (
            <span className="dataset">
              <Database />
              {ds.synthetic ? "Synthetic demo" : "M5 evaluation"}
            </span>
          )}
          <span>
            <Store />
            {ds.store}
          </span>
          <span>
            <Tag />
            {ds.category}
          </span>
        </div>
      </div>
      {ds.weeks.length ? (
        <Analysis
          key={ds.id}
          ds={ds}
          reviews={decisions[ds.id] ?? ds.reviews}
          update={(values) => save({ ...decisions, [ds.id]: values })}
        />
      ) : (
        <div className="card state">
          {ds.status === "insufficient_history"
            ? "Insufficient history. Import at least 15 weeks of sales."
            : ds.status === "insufficient_coverage"
              ? "Insufficient coverage. Check for missing sales in training and validation weeks."
              : "No forecasts available. Train this dataset to see results."}
        </div>
      )}
    </main>
  );
}

const flagged = (w: Week) => w.status === "high" || w.status === "low";
const labels = {
  low: "Below expected",
  high: "Above expected",
  normal: "Within range",
  incomplete: "Incomplete week",
};
function Analysis({
  ds,
  reviews,
  update,
}: {
  ds: Dataset;
  reviews: Dataset["reviews"];
  update: (values: Dataset["reviews"]) => void;
}) {
  const weeks = ds.weeks;
  const [index, select] = useState(() => {
    const params = new URLSearchParams(location.search);
    const saved = weeks.findIndex((w) => String(w.week) === params.get("week"));
    if (params.get("dataset") === ds.id && saved >= 0) return saved;
    return weeks.reduce(
      (best, w, i) =>
        flagged(w) &&
        (!flagged(weeks[best]) || Math.abs(w.gap!) > Math.abs(weeks[best].gap!))
          ? i
          : best,
      weeks.reduce(
        (best, w, i) => (w.status === "incomplete" ? best : i),
        weeks.length - 1,
      ),
    );
  });
  const week = weeks[index];
  const [product, inspect] = useState<Product>();
  function choose(i: number) {
    if (!weeks[i]) return;
    history.replaceState(
      null,
      "",
      "/?" +
        new URLSearchParams({ dataset: ds.id, week: String(weeks[i].week) }),
    );
    select(i);
    inspect(undefined);
  }
  const query = new URLSearchParams({
    key: ds.id,
    week: String(week.week),
    run: ds.trained_at,
  }).toString();
  return (
    <>
      <div className="period">
        <div className="navigator">
          <button
            disabled={!index}
            aria-label="Previous week"
            onClick={() => choose(index - 1)}
          >
            <ChevronLeft />
          </button>
          <div className="select">
            <CalendarDays />
            <select
              aria-label="Select week"
              value={index}
              onChange={(e) => choose(Number(e.target.value))}
            >
              {weeks.map((w, i) => (
                <option key={w.week} value={i}>
                  {range(w)}
                  {flagged(w)
                    ? "  • " + w.status
                    : w.status === "incomplete"
                      ? "  • incomplete"
                      : ""}
                </option>
              ))}
            </select>
            <span>{range(week)}</span>
            <ChevronDown />
          </div>
          <button
            disabled={index === weeks.length - 1}
            aria-label="Next week"
            onClick={() => choose(index + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        <span className={"badge " + week.status}>
          {flagged(week) ? <Flag size={14} /> : <Info size={14} />}
          {labels[week.status]}
        </span>
        <ReviewTools
          ds={ds}
          week={week}
          choose={choose}
          reviews={reviews}
          update={update}
        />
      </div>
      {week.status === "incomplete" && (
        <p className="notice">
          Insufficient coverage for flagging. Totals include {week.matched} of{" "}
          {week.possible} product-days with both sales and forecasts.
        </p>
      )}
      <div className="card metrics" aria-live="polite">
        <div>
          <i className="tile">
            <ChartNoAxesColumn />
          </i>
          <section>
            <h3>Actual units</h3>
            <strong>{number(week.actual)}</strong>
          </section>
        </div>
        <div>
          <i className="tile violet">
            <Target />
          </i>
          <section>
            <h3>Expected units</h3>
            <strong>{number(week.expected)}</strong>
          </section>
        </div>
        <div
          className={!week.gap ? "" : week.gap < 0 ? "negative" : "positive"}
        >
          <i className="tile">
            {!week.gap ? (
              <Minus />
            ) : week.gap < 0 ? (
              <TrendingDown />
            ) : (
              <TrendingUp />
            )}
          </i>
          <section>
            <h3>Unit gap</h3>
            <strong>{signed(week.gap)}</strong>
            {week.percent !== null && <small>{signed(week.percent, 1)}%</small>}
          </section>
        </div>
      </div>
      <Trend ds={ds} selected={week} choose={choose} />
      <Contributors key={query} query={query} inspect={inspect} />
      {product && (
        <Panel
          week={week}
          product={product}
          query={query}
          close={() => inspect(undefined)}
          ds={ds}
        />
      )}
    </>
  );
}

function Trend({
  ds,
  selected,
  choose,
}: {
  ds: Dataset;
  selected: Week;
  choose: (i: number) => void;
}) {
  const weeks = ds.weeks;
  const [windowSize, setSize] = useState(16);
  const begin = Math.max(
    0,
    Math.min(
      weeks.length - windowSize,
      weeks.indexOf(selected) - Math.floor(windowSize * 0.65),
    ),
  );
  // Incomplete totals are available in the summary, but would distort the scale
  // and imply a sales drop if plotted next to full weeks.
  const visible = weeks
    .slice(begin, begin + windowSize)
    .map((w) =>
      w.status === "incomplete" ? { ...w, actual: null, expected: null } : w,
    );
  const ceiling = Math.max(
    ...visible.flatMap((w) => [w.actual || 0, w.expected || 0]),
  );
  const floor = Math.min(
    ...visible.flatMap((w) => [w.actual ?? Infinity, w.expected ?? Infinity]),
  );
  const pad = Math.max((ceiling - floor) * 0.18, ceiling * 0.04, 1);
  const low = Number.isFinite(floor) ? Math.max(0, floor - pad) : 0;
  const stepSize = (ceiling + pad - low) / 4;
  const factor = 10 ** Math.floor(Math.log10(stepSize));
  const step = Math.max(1, Math.ceil(stepSize / factor) * factor);
  const lower = Math.floor(low / step) * step;
  const ticks = Array.from(
    { length: Math.ceil((ceiling + pad - lower) / step) + 1 },
    (_, i) => lower + i * step,
  );
  return (
    <section className="card trend">
      <div className="sectionHead">
        <div>
          <h2>
            Weekly sales trend <Method ds={ds} />
          </h2>
          <p>Units sold vs. rolling one-day-ahead expectations</p>
        </div>
        <div className="trendControls">
          <div className="legend">
            <span>Actual</span>
            <span>Expected</span>
            <span>Flagged week</span>
            {visible.some((w) => w.status === "incomplete") && (
              <span>Incomplete</span>
            )}
          </div>
          {weeks.length > 8 && (
            <div className="select interval">
              <select
                aria-label="Chart range"
                value={windowSize}
                onChange={(e) => setSize(Number(e.target.value))}
              >
                <option value={8}>8 weeks</option>
                <option value={16}>{Math.min(16, weeks.length)} weeks</option>
                {weeks.length > 16 && (
                  <option value={weeks.length}>All {weeks.length} weeks</option>
                )}
              </select>
              <ChevronDown size={15} />
            </div>
          )}
        </div>
      </div>
      <div className="chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            accessibilityLayer={false}
            data={visible}
            margin={{ left: 0, right: 20, top: 14, bottom: 0 }}
            onClick={(s) => {
              if (s.activeTooltipIndex != null)
                choose(begin + Number(s.activeTooltipIndex));
            }}
          >
            <defs>
              <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#386bff" stopOpacity=".17" />
                <stop offset="1" stopColor="#386bff" stopOpacity=".005" />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="#e8edf6"
              strokeDasharray="4 4"
            />
            <XAxis
              dataKey="start"
              axisLine={false}
              tickLine={false}
              tickMargin={11}
              minTickGap={20}
              tickFormatter={(v) => date(v)}
              height={35}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={55}
              tickMargin={9}
              ticks={ticks}
              domain={[lower, ticks[ticks.length - 1]]}
              tickFormatter={(v) => number(v)}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ stroke: "#91a8de" }}
              content={({ payload }) => {
                const w = payload?.[0]?.payload as Week | undefined;
                return w ? (
                  <div className="tooltip">
                    <b>{range(w)}</b>
                    <div>
                      Actual <strong>{number(w.actual)}</strong>
                    </div>
                    <div>
                      Expected <strong>{number(w.expected, 1)}</strong>
                    </div>
                    <div>
                      Gap <strong>{signed(w.gap, 1)}</strong>
                    </div>
                    {w.status !== "normal" && <em>{labels[w.status]}</em>}
                  </div>
                ) : null;
              }}
            />
            {visible
              .filter((w) => w.status === "incomplete")
              .map((w) => (
                <ReferenceLine
                  key={w.week}
                  x={w.start}
                  stroke="#b3bed2"
                  strokeDasharray="2 4"
                  strokeWidth={2}
                  label={{
                    value: "○",
                    position: "insideTop",
                    fill: "#315ff5",
                    fontSize: 18,
                  }}
                />
              ))}
            <ReferenceLine
              x={selected.start}
              stroke="#758dd1"
              strokeDasharray="4 4"
            />
            <Area
              type="monotone"
              dataKey="actual"
              fill="url(#fade)"
              stroke="none"
              activeDot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="expected"
              stroke="#8b96ac"
              strokeDasharray="6 5"
              strokeWidth={2.5}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="actual"
              stroke="#315ff5"
              strokeWidth={3}
              isAnimationActive={false}
              activeDot={false}
              dot={({ cx, cy, payload, index }) => {
                const active = selected.week === payload.week;
                const flag = flagged(payload);
                const fill = flag ? "#ee822c" : "#315ff5";
                if (cy == null) return <g key={index} />;
                function pick() {
                  choose(begin + index);
                }
                return (
                  <g
                    key={index}
                    role="button"
                    aria-label={
                      "Select " + range(payload) + (flag ? " flagged" : "")
                    }
                    aria-pressed={active}
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      pick();
                    }}
                    onKeyDown={(e) => {
                      if (["Enter", " "].includes(e.key)) {
                        e.preventDefault();
                        pick();
                      }
                    }}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={Math.min(12, 360 / visible.length)}
                      fill={fill}
                      opacity={active ? 0.23 : 0}
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={flag || active ? 6 : visible.length > 20 ? 2 : 3.6}
                      fill={fill}
                      stroke="white"
                      strokeWidth={2}
                    />
                  </g>
                );
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
const icons: Record<string, typeof Box> = {
  "Whole milk": Milk,
  "Sourdough bread": Wheat,
  "Free-range eggs": Egg,
  "Greek yogurt": ShoppingBasket,
  Bananas: Banana,
  "Orange juice": Citrus,
  "Ground coffee": Coffee,
};
function Contributors({
  query,
  inspect,
}: {
  query: string;
  inspect: (p: Product) => void;
}) {
  const [all, toggle] = useState(false);
  const [filter, search] = useState("");
  const [page, move] = useState(0);
  function expand(value: boolean) {
    toggle(value);
    search("");
    move(0);
  }
  const { data, error, retry } = useData<Breakdown>(
    "breakdown?" + query + (all ? "&limit=10000" : ""),
  );
  const max = Math.max(...(data?.rows.map((p) => Math.abs(p.gap)) || []), 1);
  const needle = filter.trim().toLowerCase();
  const results =
    data?.rows.filter(
      (r) =>
        !needle ||
        [r.item, r.title].some((s) => s?.toLowerCase().includes(needle)),
    ) ?? [];
  const size = 25;
  const start = page * size;
  const rows = results.slice(start, start + size);
  return (
    <section className="card contributors">
      <div className="sectionHead">
        <div>
          <h2>Product contributions</h2>
          <p>Ranked by absolute unit gap</p>
        </div>
        {data && data.count > 6 && (
          <button className="link" onClick={() => expand(!all)}>
            {all ? "Show top 6" : "View all " + data.count}
          </button>
        )}
      </div>
      {all && (
        <div className="find">
          <div className="input">
            <Search />
            <input
              aria-label="Find a product"
              placeholder="Find a product or item ID"
              value={filter}
              type="search"
              onChange={(e) => {
                search(e.target.value);
                move(0);
              }}
            />
          </div>
          {data && (
            <div className="pages">
              <span>
                {results.length ? start + 1 : 0}–
                {Math.min(start + size, results.length)} of{" "}
                {number(results.length)}
              </span>
              {results.length > size && (
                <>
                  <button
                    aria-label="Previous products"
                    disabled={!page}
                    onClick={() => move(page - 1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    aria-label="Next products"
                    disabled={start + size >= results.length}
                    onClick={() => move(page + 1)}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {!data ? (
        <State error={error} retry={retry} />
      ) : !data.rows.length ? (
        <div className="state">No matched product-days this week.</div>
      ) : !rows.length ? (
        <div className="state">
          No matching products.
          <button onClick={() => search("")}>Clear search</button>
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Unit contribution</th>
              <th>Evidence</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => {
              const Icon = p.item ? icons[p.title] || Package : Layers;
              return (
                <tr key={p.item ?? "other"}>
                  <td>
                    <div className="product">
                      <i className={"tile t" + (i % 5)}>
                        <Icon />
                      </i>
                      {p.title}
                    </div>
                  </td>
                  <td>
                    <div
                      className={
                        "contribution " + (p.gap < 0 ? "negative" : "positive")
                      }
                    >
                      <div className="track">
                        <i
                          style={{ width: (Math.abs(p.gap) * 50) / max + "%" }}
                        />
                      </div>
                      {signed(p.gap, 1)}
                    </div>
                  </td>
                  <td>
                    {p.item ? (
                      <button
                        className="link"
                        aria-label={"Inspect " + p.title}
                        onClick={() => inspect(p)}
                      >
                        <span>Inspect</span>
                        <ArrowRight size={16} />
                      </button>
                    ) : (
                      <button className="link" onClick={() => expand(true)}>
                        Expand
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
function Panel({
  product,
  week,
  query,
  close,
  ds,
}: {
  product: Product;
  week: Week;
  query: string;
  close: () => void;
  ds: Dataset;
}) {
  const ref = useDialog();
  const { data, error, retry } = useData<Evidence>(
    "evidence?" + query + "&item=" + encodeURIComponent(product.item!),
  );
  const row = data?.rows[0];
  const events = data?.rows.filter((d) => d.events.length);
  return (
    <dialog
      aria-labelledby="product-name"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="panel">
        <div className="panelTop">
          <span>
            <Box size={18} /> Product evidence
          </span>
          <button aria-label="Close evidence" onClick={close}>
            <X />
          </button>
        </div>
        <h2 id="product-name">{product.title}</h2>
        <p>
          {range(week)} · {ds.store} · {ds.category}
        </p>
        {data && row ? (
          <>
            <h3>Recorded price</h3>
            <div className="fact">
              <div>
                <small>This week</small>
                <b>{money(row.price)}</b>
              </div>
              <div>
                <small>Previous week</small>
                <b>{money(row.previous_price)}</b>
              </div>
              <div>
                <small>Change</small>
                <b>
                  {data.price_change === null
                    ? "Unavailable"
                    : (data.price_change < 0
                        ? "−"
                        : data.price_change > 0
                          ? "+"
                          : "") + money(Math.abs(data.price_change))}
                </b>
              </div>
            </div>
            <h3>Calendar events</h3>
            {events?.length ? (
              events.map((d) => (
                <div className="event" key={d.d}>
                  <CalendarDays size={16} />
                  {date(d.day)} · {d.events.join(", ")}
                </div>
              ))
            ) : (
              <p>No events recorded this week.</p>
            )}
            <p className="note">
              <Info size={16} />
              Prices and events are observations. They don’t establish why sales
              changed.
            </p>
            <h3>Daily evidence</h3>
            <div className="scroll" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Actual</th>
                    <th>Expected</th>
                    <th>Gap</th>
                    <th>Price</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((d) => (
                    <tr key={d.day}>
                      <td>
                        {date(d.day)}
                        <small>{d.d}</small>
                      </td>
                      <td>{number(d.units)}</td>
                      <td>{number(d.expected, 1)}</td>
                      <td className={(d.gap ?? 0) < 0 ? "negative" : ""}>
                        {signed(d.gap, 1)}
                      </td>
                      <td>{money(d.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Source identifiers</h3>
            <div className="source">
              <span>Dataset</span>
              {ds.id}
              <span>
                {row.source_id === product.item + "@" + ds.store
                  ? "Item @ store"
                  : "Sales ID"}
              </span>
              {row.source_id}
              <span>Item ID</span>
              {product.item}
              <span>Week ID</span>
              {row.week}
              <span>Prior week ID</span>
              {row.previous_week ?? "Missing"}
            </div>
          </>
        ) : (
          <State error={error} retry={retry} />
        )}
      </div>
    </dialog>
  );
}
