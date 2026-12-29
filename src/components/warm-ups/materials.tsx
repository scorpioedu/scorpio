import Link from "next/link";
import { ArrowUpRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pdfPath, type WarmUp } from "@/data/warm-ups";
import { Diagram } from "./diagram";
import css from "./materials.module.css";

export function StudentPdf({ item }: { item: WarmUp }) {
  return (
    <Button asChild variant="outline" className="h-11">
      <a href={pdfPath(item, "student")} download>
        <Download aria-hidden />
        Student PDF
      </a>
    </Button>
  );
}

function Results({ item, blank = false }: { item: WarmUp; blank?: boolean }) {
  return (
    <table className={css.results}>
      <thead>
        <tr>
          {item.columns.map((c) => (
            <th key={c} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {item.rows.map(([key, ...cells]) => (
          <tr key={key}>
            <th scope="row">{key}</th>
            {cells.map((c, i) => (
              <td key={item.columns[i + 1]}>{blank ? null : c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Heading({ item, teacher = false }: { item: WarmUp; teacher?: boolean }) {
  return (
    <div className={css.printHeading}>
      <div>
        <span>Scorpio Warm-Ups &nbsp; / &nbsp; AP Physics 1 &nbsp; / &nbsp; {item.topic}</span>
        <span>{teacher ? "Teacher guide" : "Student sheet"}</span>
      </div>
      <h1>{item.title}</h1>
    </div>
  );
}

export function StudentSheet({ item }: { item: WarmUp }) {
  return (
    <div className={css.sheet} data-student-sheet="">
      <Heading item={item} />
      <p>{item.setup}</p>
      <Diagram item={item} />
      <h2>1 &nbsp; Predict before calculating</h2>
      <p>{item.vote} Circle one.</p>
      <div className={css.options}>
        {item.choices.map((choice, i) => (
          <b key={choice}>
            {"ABC"[i]} &nbsp; {choice}
          </b>
        ))}
      </div>
      <p>Explain your choice in one sentence.</p>
      <div className={css.line} />
      <h2>2 &nbsp; Check your prediction</h2>
      <p>{item.work}</p>
      <Results item={item} blank />
      <div className={css.line} />
      <div className={css.line} />
      <h2>3 &nbsp; Exit check</h2>
      <p>{item.exit}</p>
      <div className={css.line} />
    </div>
  );
}

export function Guide({ item }: { item: WarmUp }) {
  return (
    <div className={css.guide} data-teacher-guide="">
      <Heading item={item} teacher />
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h2 className="text-2xl font-medium tracking-tight">Teacher guide</h2>
        <Button variant="outline" asChild className="h-11">
          <a href={pdfPath(item, "teacher")} download>
            <Download aria-hidden />
            Teacher PDF
          </a>
        </Button>
      </div>
      <p className="hidden print:block">
        {item.setup} {item.vote}
      </p>
      <h3>1 min · Take a vote</h3>
      <p>
        Give everyone a quiet moment to predict, then ask for a show of hands. Keep the simulation
        closed until students explain their choices.
      </p>
      <h3>1 min · Choose a follow-up</h3>
      <p>
        Ask what led to the vote. Two students can choose the same answer for different reasons.
      </p>
      <dl className={css.follow}>
        {item.followUps.map((prompt, i) => (
          <div key={prompt}>
            <dt>
              {"ABC"[i]} &nbsp; {item.choices[i]}
            </dt>
            <dd>{prompt}</dd>
          </div>
        ))}
      </dl>
      <h3>2 min · Check the reasoning</h3>
      <p>
        <strong>
          {"ABC"[item.correct]} · {item.choices[item.correct]}.
        </strong>{" "}
        {item.reason}
      </p>
      <Results item={item} />
      {item.solution.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p>
        <Link
          className="inline-flex items-center gap-1 font-semibold underline underline-offset-4"
          target="_blank"
          rel="noopener noreferrer"
          href={item.lesson}
        >
          Open the simulation <ArrowUpRight aria-hidden className="size-4" />
        </Link>{" "}
        {item.simulation}
      </p>
      <h3>1 min · Exit check</h3>
      <p>{item.exit}</p>
      <p>
        <strong>Answer</strong> &nbsp;{item.answer}
      </p>
    </div>
  );
}
