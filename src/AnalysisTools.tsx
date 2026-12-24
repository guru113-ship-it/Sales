import { useRef, useState, useLayoutEffect, type ReactNode } from "react";
import {
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Download,
  Flag,
  Info,
  X,
} from "lucide-react";
import {
  api,
  date,
  number,
  range,
  signed,
  type Dataset,
  type Week,
} from "./api";

export function useDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  // Close while still attached so the browser can restore the invoking button.
  useLayoutEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}

function Dialog({
  title,
  children,
  close,
  locked = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  locked?: boolean;
}) {
  const ref = useDialog();
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) close();
      }}
      onClick={(e) => {
        if (!locked && e.target === ref.current) close();
      }}
    >
      <div>
        <div className="modalHead">
          <h2>{title}</h2>
          <button disabled={locked} aria-label="Close" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Method({ ds }: { ds: Dataset }) {
  const [open, setOpen] = useState(false);
  const { threshold, validation_weeks, test } = ds.metrics;
  return (
    <>
      <button
        className="about"
        onClick={() => setOpen(true)}
        aria-label="Forecast details"
        title="Forecast details"
      >
        <Info size={16} />
      </button>
      {open && (
        <Dialog title="Forecast details" close={() => setOpen(false)}>
          <p className="context">
            {ds.synthetic ? "Synthetic demo" : "M5 evaluation"} · {ds.store} ·{" "}
            {ds.category} · {ds.version}
          </p>
          <h3>Rolling expectation</h3>
          <p>
            Each day uses earlier sales and the calendar to estimate units one
            day ahead. We add those estimates for the week. The gap is actual
            minus expected on matched product-days.
          </p>
          <h3>Flag threshold</h3>
          <p>
            We flag complete weeks when the gap exceeds{" "}
            <strong>±{number(threshold, 1)} units</strong>. The cutoff uses the
            95th percentile of absolute gaps across {validation_weeks} complete
            validation weeks, with a minimum of 100 units.
          </p>
          <h3>Held-out accuracy</h3>
          <p>
            {date(test.start, true)} – {date(test.end, true)} ·{" "}
            {number(test.candidate.n)} product-days
          </p>
          <table>
            <thead>
              <tr>
                <th>Forecast</th>
                <th>MAE</th>
                <th>WAPE</th>
              </tr>
            </thead>
            <tbody>
              {(["seasonal", "candidate"] as const).map((key) => {
                const score = test[key];
                return (
                  <tr key={key}>
                    <td>
                      {key === "seasonal"
                        ? "Seasonal lag 7"
                        : "Gradient boosting"}
                      {ds.selected === key && (
                        <span className="selected">Selected</span>
                      )}
                    </td>
                    <td>{number(score.mae, 2)}</td>
                    <td>
                      {score.wape === null
                        ? "—"
                        : number(score.wape * 100, 2) + "%"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="note">
            The lower validation error determines the selected forecast. MAE is
            the average absolute error in units. WAPE divides total absolute
            error by total sales.
          </p>
        </Dialog>
      )}
    </>
  );
}

export function ReviewTools({
  ds,
  week,
  choose,
  reviews,
  update,
}: {
  ds: Dataset;
  week: Week;
  choose: (i: number) => void;
  reviews: Dataset["reviews"];
  update: (reviews: Dataset["reviews"]) => void;
}) {
  const [view, show] = useState<"review" | "flags">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const flags = ds.weeks
    .filter((w) => w.status === "low" || w.status === "high")
    .sort((a, b) => Math.abs(b.gap!) - Math.abs(a.gap!));
  const reviewed = flags.filter((w) => reviews[w.week] !== undefined);
  const decision = reviews[week.week];
  const [choice, select] = useState<boolean>();
  const close = () => show(undefined);
  async function save(anomaly: boolean | null) {
    setBusy(true);
    setError("");
    try {
      await api("review", {
        key: ds.id,
        week: week.week,
        run: ds.trained_at,
        anomaly,
      });
      const next = { ...reviews };
      if (anomaly === null) delete next[week.week];
      else next[week.week] = anomaly;
      update(next);
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function download() {
    const id = '"' + ds.id.replaceAll('"', '""') + '"';
    const rows = reviewed.map((w) =>
      [id, w.week, Number(reviews[w.week])].join(","),
    );
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(["dataset,week,anomaly\r\n" + rows.join("\r\n") + "\r\n"], {
        type: "text/csv",
      }),
    );
    link.download = "reviews.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <div className="actions">
      <button className="outline" onClick={() => show("flags")}>
        <Flag size={15} />
        Flagged weeks <span>{flags.length}</span>
      </button>
      {flags.includes(week) && (
        <button
          className="action"
          onClick={() => {
            select(decision);
            setError("");
            show("review");
          }}
        >
          {decision === undefined ? (
            <ClipboardCheck size={16} />
          ) : (
            <CheckCircle2 size={16} />
          )}
          {decision === undefined ? "Review week" : "Edit review"}
        </button>
      )}
      {view === "flags" && (
        <Dialog title="Flagged weeks" close={close}>
          <p className="context">
            {ds.synthetic ? "Synthetic demo" : "M5 evaluation"} · {ds.store} ·{" "}
            {ds.category}
          </p>
          {flags.length ? (
            <>
              <p>
                Choose a week to inspect. Largest absolute gaps appear first.
              </p>
              <div className="flagList">
                {flags.map((w) => (
                  <button
                    key={w.week}
                    aria-current={w === week ? "date" : undefined}
                    onClick={() => {
                      choose(ds.weeks.indexOf(w));
                      close();
                    }}
                  >
                    <span>
                      {range(w)}
                      <small>
                        {reviews[w.week] === undefined
                          ? "Awaiting review"
                          : reviews[w.week]
                            ? "Confirmed anomaly"
                            : "Normal variation"}
                      </small>
                    </span>
                    <strong
                      className={w.status === "low" ? "negative" : "positive"}
                    >
                      {signed(w.gap)} units
                    </strong>
                    {w === week ? (
                      <Check size={17} />
                    ) : (
                      <ChevronRight size={17} />
                    )}
                  </button>
                ))}
              </div>
              <div className="modalFoot">
                <span>
                  {reviewed.length} of {flags.length} reviewed
                </span>
                <button
                  className="outline"
                  disabled={!reviewed.length}
                  onClick={download}
                >
                  <Download size={15} />
                  Export reviews
                </button>
              </div>
            </>
          ) : (
            <p>
              No complete weeks crossed the threshold in this evaluation period.
            </p>
          )}
        </Dialog>
      )}
      {view === "review" && (
        <Dialog title="Review week" close={close} locked={busy}>
          <p className="context">
            {range(week)} · {ds.store} · {ds.category}
          </p>
          <p>
            Based on your review of the sales and source rows, was this week
            unusual?
          </p>
          <div className="decisions">
            {[true, false].map((value) => (
              <label key={String(value)}>
                <input
                  type="radio"
                  name="decision"
                  disabled={busy}
                  checked={choice === value}
                  onChange={() => select(value)}
                />
                {value ? "Confirmed anomaly" : "Normal variation"}
              </label>
            ))}
          </div>
          <p>
            Your decision is private to your account. It counts toward review
            coverage and leaves the forecast unchanged.
          </p>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <div className="modalFoot">
            {decision !== undefined ? (
              <button disabled={busy} onClick={() => save(null)}>
                Clear review
              </button>
            ) : (
              <button onClick={close} disabled={busy}>
                Cancel
              </button>
            )}
            <button
              className="action"
              disabled={busy || choice === undefined || choice === decision}
              onClick={() => save(choice!)}
            >
              {busy ? "Saving…" : "Save review"}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
