import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Verse } from "../engine";
import { buildReport } from "../engine/report";
import type { Filters, Item } from "../engine/report-types";
import type { State } from "../lib/state";
import ErrorNotebook from "./ErrorNotebook";
import ErrorReport from "./ErrorReport";
import WeakDrill from "./WeakDrill";

type Props = {
  book: Verse[];
  state: State;
  errors: State["errors"];
  save: (state: State) => void;
  retry: (id: string) => void;
};

export default function Review({ book, state, errors, save, retry }: Props) {
  const [analyze, setAnalyze] = useState(false);
  const [filters, setFilters] = useState<Filters>({
    days: 30,
    chapter: 0,
    mode: "test",
  });
  const [openKey, setOpenKey] = useState("");
  const [drill, setDrill] = useState<Item | null>(null);
  const returnY = useRef<number | null>(null);
  const data = useMemo(
    () =>
      analyze && book.length && !drill
        ? buildReport(state, book, filters)
        : null,
    [analyze, book, drill, filters, state],
  );

  useLayoutEffect(() => {
    if (drill) {
      window.scrollTo(0, 0);
      document
        .querySelector<HTMLElement>(".weak-drill h2")
        ?.focus({ preventScroll: true });
    } else if (returnY.current !== null) {
      window.scrollTo(0, returnY.current);
      returnY.current = null;
    }
  }, [drill]);

  if (drill) {
    return (
      <WeakDrill
        verse={drill.verse}
        target={drill}
        state={state}
        save={save}
        onBack={() => setDrill(null)}
      />
    );
  }

  return (
    <>
      <div role="group" aria-label="오답 보기" className="review-toggle">
        <button aria-pressed={!analyze} onClick={() => setAnalyze(false)}>
          절별 오답
        </button>
        <button
          disabled={!book.length}
          aria-pressed={analyze}
          onClick={() => setAnalyze(true)}
        >
          분석 보고서
        </button>
      </div>
      {data ? (
        <ErrorReport
          data={data}
          filters={filters}
          onFilter={setFilters}
          openKey={openKey}
          onOpen={setOpenKey}
          onTrain={(item) => {
            returnY.current = window.scrollY;
            setDrill(item);
          }}
        />
      ) : (
        <ErrorNotebook book={book} errors={errors} retry={retry} />
      )}
    </>
  );
}
